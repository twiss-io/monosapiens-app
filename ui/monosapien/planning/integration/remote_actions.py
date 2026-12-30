"""Dispatch a single *already authenticated* cockpit action to the PC trial.

This module never listens for connections. The caller handles authenticated
encryption and replay protection. Only the fixed trial API and voice protocol
are supported. No remote host, headers, credentials or URLs are accepted.
"""
from __future__ import annotations

import base64
from http.client import HTTPConnection, HTTPException
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import unquote, parse_qsl

from websockets.exceptions import WebSocketException
from websockets.sync.client import connect

_HOST = "127.0.0.1"
_TRIAL = {5198: "trial", 5208: "qa"}
_NATIVE_PORT = 18765
_NATIVE_HEALTH = "/api/native/health"
_CHAT_MODELS = "/api/chat/models"
_NATIVE_MARKER = "X-Monosapiens-Native"
# Native sessions may have a Hermes prefix and a timestamp. Never accept a
# slash, a percent escape, a relative path component or another route here.
_TOPIC = r"/api/chats/[a-zA-Z0-9_-][a-zA-Z0-9_+.-]{0,119}"
_NATIVE_LOCAL_ONLY = frozenset({
    "/api/system", "/api/usage", "/api/connections", "/api/machines",
    "/api/plugins", "/api/settings/app", "/api/chat/approvals",
})
_MAX_AUDIO = 90 * 16000 * 2
_MAX_RESULT = 4 * 1024 * 1024
_FOLDER = (r"(?:inbox|01-faith|02-identity|03-health|04-time|05-people|06-learning"
           r"|07-career|08-brand|09-work|10-finance|11-lifestyle|12-legacy)")
_SLUG = r"[a-z0-9-]{1,80}"
_PERSON = rf"/api/vault/people/{_SLUG}"
_NOTE = rf"/api/vault/notes/{_FOLDER}/(?!(?:readme|onboarding)$)(?:{_SLUG}|_overview)"
_JOURNAL = r"/api/vault/journal/[0-9]{4}-[0-9]{2}-[0-9]{2}"
_UID = r"[0-9a-f]{32}"
_PILLAR = r"(?:0[1-9]|1[0-2])"
_DOCUMENT = r"/api/vault/doc/(?:profile|north-star|current-season)"
_AREA = rf"/api/vault/pillars/(?!inbox){_FOLDER}"
_GET = re.compile(
    rf"/api/(?:life|thread|chat/approvals|entities|pillars/(?:measures|{_PILLAR}(?:/entities)?)|onboarding/questions"
    rf"|vault/(?:people|tasks|notes|projects|business|journal|pillars)|system|usage|sources|connections|machines"
    rf"|settings/app|plugins|chats|chats/{_UID}/messages|memory|automations)"
    rf"|{_PERSON}|{_NOTE}|{_JOURNAL}|{_DOCUMENT}|{_AREA}"
)
_ENTITY = re.compile(r"/api/entities/((?:[a-zA-Z0-9_.!~*'()-]|%[a-fA-F0-9]{2})+)\?type=[a-z_]{1,30}")
# Accepted and required JSON fields match the actual cockpit forms.
_CONTACT_FIELDS = "name role circle last_met notes orgs connection"
_WRITES = (
    ("POST", "/api/chat", "input conversation", "input"),
    ("POST", "/api/vault/people", _CONTACT_FIELDS, "name"),
    ("PUT", _PERSON, _CONTACT_FIELDS + " version", "name version"),
    ("POST", "/api/vault/notes", "title body folder", "title"),
    ("PUT", _NOTE, "title body version", "body version"),
    ("POST", "/api/vault/tasks", "title project star tags version", "title version"),
    ("PATCH", r"/api/vault/tasks/[0-9]{1,9}", "title tags project star done expect version", "expect version"),
    ("POST", _NOTE + "/move", "to version", "to version"),
    ("POST", "/api/vault/projects", "name status notes version", "name version"),
    ("PATCH", r"/api/vault/projects/[0-9]{1,9}", "name status notes expect version", "expect version"),
    ("PUT", "/api/vault/business", "ventures version", "ventures version"),
    ("PUT", _DOCUMENT, "meta body version", "body version"),
    ("PUT", _AREA, "goals current_state why answers version onboarding_version", "version"),
    ("POST", "/api/calendar", "title start end all_day date tz location description", "title"),
    ("PUT", rf"/api/calendar/{_UID}", "title start end all_day date tz location description original", "title"),
    ("POST", "/api/chats", "title", "title"),
    ("PATCH", rf"/api/chats/{_UID}", "title", "title"),
    ("POST", rf"/api/chats/{_UID}/send", "input", "input"),
    ("POST", "/api/automations", "name prompt preset deliver", "name prompt preset"),
    ("PATCH", rf"/api/automations/{_UID}", "name prompt preset deliver", "name prompt preset"),
    ("POST", "/api/memory", "target content", "target content"),
    ("PUT", "/api/memory", "target old content", "target old content"),
    ("DELETE", "/api/memory", "target old", "target old"),
    ("PUT", "/api/settings/app", "key value", "key value"),
    ("PUT", _JOURNAL, "body version", "body version"),
)


def _json(status: int, **data) -> dict:
    return {"status": status, "body": json.dumps(data, ensure_ascii=False)}


def _fail(status: int, message: str) -> dict:
    return _json(status, ok=False, message=message)


def _native_identity(http):
    """Check the expected host and that it requires authentication before sending data."""
    http.request("GET", _NATIVE_HEALTH)
    response = http.getresponse()
    return (response.status == 401
            and response.getheader(_NATIVE_MARKER) == "windows"
            and len(response.read(1025)) <= 1024 and http.sock is not None)


def native_key():
    """Only the PC process reads the local HUD token. It never goes into client HTML."""
    path = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full" / "private.json"
    try:
        key = json.loads(path.read_text(encoding="utf-8-sig"))["hud"]
        if isinstance(key, str) and re.fullmatch(r"[a-zA-Z0-9_=-]{24,256}", key):
            probe = handle({"path": _NATIVE_HEALTH, "method": "GET", "body": ""},
                           port=_NATIVE_PORT, native=key)
            if probe["status"] == 200 and json.loads(probe["body"]).get("native") is True:
                return key
    except (ValueError, OSError, TypeError, KeyError):
        pass
    raise RuntimeError("Native authentication check failed. Check the local Windows server.")


def _chat_model_response(data):
    """Do not forward account metadata if the PC model-settings API changes."""
    from native_preferences import CHAT_PROVIDERS, LOCAL, SAFE_ID

    def valid(name):
        return isinstance(name, str) and SAFE_ID.fullmatch(name) and ".." not in name

    invalid = _fail(502, "Unexpected model information from the PC.")
    if not isinstance(data, dict) or data.get("ok") is not True:
        return invalid
    names = data.get("chatModels")
    if (not isinstance(names, dict) or set(names) - {"typing", "voice"}
            or not all(valid(m) for m in names.values())):
        return invalid
    if set(data) == {"ok", "chatModels"}:
        return _json(200, ok=True, chatModels=names)
    if (set(data) - {"codexOffline"} != {"ok", "chatModels", "options", "current"}
            or type(data.get("codexOffline", False)) is not bool
            or not isinstance(data["options"], list)):
        return invalid
    allowed = []
    for row in data["options"]:
        if (not isinstance(row, dict) or set(row) != {"provider", "models"}
                or row["provider"] not in CHAT_PROVIDERS or not isinstance(row["models"], list)
                or not all(valid(m) and (row["provider"] != "local" or m in LOCAL) for m in row["models"])):
            return invalid
        allowed.extend({"provider": row["provider"], "model": m} for m in row["models"])
    if data["current"] is not None and data["current"] not in allowed:
        return invalid
    return _json(200, **data)


def _native_response(status, path, text, native):
    """Keep secrets, paths and diagnostic details on the PC."""
    if native in text:
        return _fail(502, "The local server returned a private response.")
    if status != 200:
        if status == 409:
            return _fail(409, "This record changed. Reopen it before editing.")
        return _fail(status, "Check your input or the service on the PC.")
    data = json.loads(text)
    if path == _CHAT_MODELS:
        return _chat_model_response(data)
    if path == _NATIVE_HEALTH:
        if (not isinstance(data, dict) or data.get("ok") is not True
                or data.get("platform") != "windows" or data.get("native") is not True):
            return _fail(502, "Native server verification failed.")
        return _json(200, ok=True, native=True, platform="windows")
    if path == "/api/sources":
        return _json(200, **{k: data.get(k) is True for k in ("vault","calendar","hermes","voice")})
    if path == "/api/life":
        data.pop("vault", None)
        return _json(200, **data)
    if path == "/api/automations":
        fields = ("id", "name", "prompt", "schedule", "schedule_words", "enabled",
                  "state", "next_run_at", "last_run_at", "last_status", "deliver")
        if not data.get("ok"):
            return _fail(503, "Schedules are unavailable.")
        return _json(200, ok=True, automations=[
            {k: row[k] for k in fields if k in row} for row in data["automations"]])
    return {"status": status, "body": text}


def _query(path):
    fields = parse_qsl(path.partition("?")[2], keep_blank_values=True, strict_parsing=True, max_num_fields=3, errors="strict")
    if len(dict(fields)) != len(fields) or any(v and not v.isprintable() for k,v in fields):
        raise ValueError
    return dict(fields)


def _readable(path: str) -> bool:
    if path.startswith("/api/calendar?"):
        q = _query(path)
        return set(q)=={"start","end"} and all(re.fullmatch(r"[0-9TZ: .+-]{10,40}", v) for v in q.values())
    if path.partition("?")[0] == "/api/vault/files":
        q = _query(path)
        folder = q.get("dir","").replace("\\","/")
        return q.keys() <= {"dir"} and (not folder or all(p and not p.startswith(".") and ":" not in p for p in folder.split("/")))

    if _GET.fullmatch(path):
        return True
    match = _ENTITY.fullmatch(path)
    if not match:
        return False
    name = unquote(match[1], errors="strict")
    return (name not in (".", "..") and name.isprintable()
            and not re.search(r"[/\\]|%[0-9a-fA-F]{2}", name))


def _no_body(method, path):
    if method == "POST":
        return re.fullmatch(r"/api/entities/[a-z_]{2,20}/[a-z0-9-]{1,100}/(?:confirm|forget)", path)
    if method != "DELETE":
        return False
    if re.fullmatch(rf"/api/(?:calendar|chats|automations)/{_UID}", path):
        return True
    route = path.partition("?")[0]
    indexed = re.fullmatch(r"/api/vault/(?:tasks|projects)/[0-9]{1,9}", route)
    if not indexed and not re.fullmatch(rf"{_PERSON}|{_NOTE}", route):
        return False
    q = _query(path)
    return q.keys() == ({"version","expect"} if indexed else {"version"}) and re.fullmatch("[0-9-]{1,50}", q["version"])


def _payload(body: str, fields: str, required: str) -> bytes:
    if len(body) > 131072:
        raise ValueError
    data = json.loads(body)
    if not isinstance(data, dict) or not set(required.split()) <= data.keys() <= set(fields.split()):
        raise ValueError
    for k, v in data.items():
        if k in ("star", "done", "all_day"):
            if not isinstance(v, bool):
                raise ValueError
        elif k in ("tags","orgs","answers") or (k=="notes" and isinstance(v,list)):
            if not isinstance(v, list) or not all(isinstance(org, str) for org in v):
                raise ValueError
        elif k == "ventures":
            if not isinstance(v, list) or not all(isinstance(x,dict) and isinstance(x.get("name"), str)
                and isinstance(x.get("items"), list) and all(isinstance(y,str) for y in x["items"]) for x in v):
                raise ValueError
        elif k in ("preset","meta","original"):
            if not isinstance(v, dict):
                raise ValueError
            if k=="meta" and (not v.keys() <= {"alias","timezone","initials","focus","onboarded","achievements"}
                              or not all(isinstance(x,str) for x in v.values())):
                raise ValueError
        elif k == "value" and isinstance(v,bool):
            continue
        elif not isinstance(v, str):
            raise ValueError
    if not re.fullmatch(_FOLDER, data.get("folder", data.get("to", "inbox"))):
        raise ValueError
    if data.get("conversation", "monosapiens-main") != "monosapiens-main":
        raise ValueError
    if "input" in data and not 1 <= len(data["input"].strip()) <= 6000:
        raise ValueError
    return json.dumps(data, ensure_ascii=False).encode()


def _local(port: int, method: str, path: str, payload: bytes | None = None, *, native=None) -> dict:
    # http.client uses a direct connection and never follows redirects.
    http = HTTPConnection(_HOST, port, timeout=160 if path in ("/api/chat", "/api/trial/transcribe", "/api/native/narrate") or path.endswith("/send") else 16)
    headers = {"Origin": f"http://{_HOST}:{port}", "Accept": "application/json"}
    if payload is not None:
        binary = path.startswith("/api/vault/upload?") or path == "/api/trial/transcribe"
        headers["Content-Type"] = "application/octet-stream" if binary else "application/json"
    try:
        if native:
            if not _native_identity(http):
                return _fail(503, "The protected PC service is unavailable.")
            headers["X-Jarvis-Token"] = native
        http.request(method, path, payload, headers)
        response = http.getresponse()
        marker, expected = (_NATIVE_MARKER, "windows") if native else ("X-Monosapiens-Windows", _TRIAL[port])
        if (response.getheader(marker) != expected
                or not response.getheader("Content-Type", "").startswith("application/json")
                or not (response.status == 200 or 400 <= response.status < 500)):
            return _fail(502, "The Windows server could not complete that request.")
        raw = response.read(_MAX_RESULT + 1)
        if len(raw) > _MAX_RESULT:
            return _fail(502, "The local response was too large.")
        text = raw.decode()
        if native:
            return _native_response(response.status, path, text, native)
        if path == "/api/life":
            # Keep the PC's absolute vault directory private.
            profile = json.loads(text)
            profile.pop("vault", None)
            return _json(response.status, **profile)
        return {"status": response.status, "body": text}
    finally:
        http.close()


def _voice(port: int, pcm: bytes, *, native=None) -> dict:
    address = f"{_HOST}:{port}"
    with connect(f"ws://{address}/ws", origin="http://" + address, proxy=None,
                 additional_headers={"Cookie": "jarvis_token=" + native} if native else None,
                 open_timeout=6, close_timeout=2, max_size=131072, compression=None) as ws:
        ws.send(json.dumps(dict(type="start", sample_rate=16000, channels=1, format="pcm_s16le",
                                conversation="monosapiens-main")))
        for offset in range(0, len(pcm), 32000):
            ws.send(pcm[offset:offset + 32000])
        ws.send('{"type":"stop"}')
        transcript, audio = "", bytearray()
        run, pillars = "", []
        end = time.monotonic() + 160
        while time.monotonic() < end:
            frame = ws.recv(timeout=max(0.1, end - time.monotonic()))
            if isinstance(frame, bytes):
                if len(audio) + len(frame) > _MAX_RESULT:
                    return _fail(502, "The voice reply was too long.")
                audio.extend(frame)
                continue
            event = json.loads(frame)
            if event.get("source") == "chat":
                continue
            if event.get("type") == "run_started":
                run = event.get("run_id") or ""
            elif event.get("type") == "open_view":
                # Mirror liveVoice's read-only allowlist. Nothing sent by
                # Hermes is used as a URL, executable action or approval.
                number = str(event.get("id", ""))
                if (event.get("view") == "pillar" and
                        event.get("conversation") in (None, "", "monosapiens-main") and
                        (not event.get("run_id") or run == event["run_id"]) and
                        re.fullmatch(r"0?[1-9]|1[0-2]", number) and
                        number.zfill(2) not in pillars):
                    pillars.append(number.zfill(2))
            elif event.get("type") == "transcript":
                transcript = event.get("text", "")
            elif native and event.get("type") == "approval_request" and event.get("source") != "chat":
                return _fail(403, "That action needs review on the signed-in PC dashboard.")
            elif event.get("type") == "done":
                text = event.get("timing", {}).get("response_text", "")
                if native and (native in text or native in transcript):
                    return _fail(502, "The local server returned a private response.")
                return _json(200, transcript=transcript, text=text, pillars=pillars,
                             sound=base64.b64encode(audio).decode())
            elif event.get("type") == "error":
                if event.get("message") == "No transcript detected.":
                    return _fail(422, "No transcript detected.")
                return _fail(502, "The PC could not finish the voice turn. Check the conversation.")
        raise TimeoutError


def handle(request: dict, port: int = 5198, *, native=None) -> dict:
    """Return {status: int, body: raw JSON string}. Audio is mono PCM16LE at 16 kHz both ways."""
    if (type(port) is not int or not isinstance(request, dict)
            or (port != _NATIVE_PORT if native else port not in _TRIAL)):
        return _fail(403, "This connection is unavailable.")
    path, method, body = (request.get(k) for k in ("path", "method", "body"))
    if not all(isinstance(s, str) for s in (path, method, body)) or len(path) > 8192 or not path.isascii() or not path.isprintable() or " " in path or "#" in path:
        return _fail(400, "Invalid cockpit request.")
    try:
        if native:
            if path == _CHAT_MODELS:
                if method == "GET" and not body:
                    return _local(port, method, path, native=native)
                if method == "POST":
                    from native_preferences import decode_chat_choice
                    payload = json.dumps(decode_chat_choice(body)).encode()
                    return _local(port, method, path, payload, native=native)
                return _fail(403, "Unavailable chat model action.")
            # Native settings, account setup, approvals and the scheduler can
            # affect the whole device. Keep these controls inside the local HUD.
            if (path in _NATIVE_LOCAL_ONLY or
                    (method != "GET" and path.startswith(("/api/automations", "/api/calendar")))):
                return _fail(403, "This control is available only on the PC.")
            if method == "GET" and not body and (path == _NATIVE_HEALTH or re.fullmatch(_TOPIC+"/messages", path)
                                                or re.fullmatch(rf"/api/vault/study-image\?name=study-{_UID}\.jpg", path)):
                return _local(port, method, path, native=native)
        if method == "GET" and not body and _readable(path):
            return _local(port, method, path, native=native)
        voice = method == "POST" and path == "/voice"
        if voice or (method=="POST" and path=="/api/trial/transcribe"):
            if len(body) > (_MAX_AUDIO + 2) // 3 * 4:
                return _fail(413, "Keep the recording under 90 seconds.")
            payload = base64.b64decode(body, validate=True)
            if not payload:
                return _fail(422, "No transcript detected.")
            if len(payload) % 2:
                raise ValueError
        elif method=="POST" and path.startswith("/api/vault/upload?name="):
            q = _query(path)
            if q.keys() != {"name"} or not re.fullmatch(r"[^/\\:]{1,230}\.(?:pdf|txt|md|csv|docx|pptx|xlsx|png|jpe?g|heic|webp|gif|webm|mp3|mp4|m4a|wav|ogg)", q["name"], re.I):
                return _fail(415, "Choose a document, photo or audio recording.")
            if len(body)>2796204:
                return _fail(413, "Remote files are limited to 2 MB.")
            payload = base64.b64decode(body, validate=True)
            if not 0 < len(payload) <= 2097152:
                raise ValueError
        elif native and method == "POST" and path == "/api/native/narrate":
            payload = _payload(body, "text", "text")
            line = json.loads(payload)["text"]
            if not 1 <= len(line.strip()) <= 180 or not line.isprintable():
                raise ValueError
        elif native and method == "POST" and re.fullmatch(_TOPIC+"/send", path):
            payload = _payload(body, "input", "input")
        elif native and method == "PATCH" and re.fullmatch(_TOPIC, path):
            payload = _payload(body, "title", "title")
        elif native and method == "DELETE" and not body and re.fullmatch(_TOPIC, path):
            payload = None
        elif not body and _no_body(method, path):
            payload = None
        else:
            for verb, route, fields, required in _WRITES:
                if verb == method and re.fullmatch(route, path):
                    payload = _payload(body, fields, required)
                    break
            else:
                return _fail(403, "Unavailable cockpit action.")
        # Avoid submitting user text or audio to a different service on a reused port.
        if native and not voice:
            return _local(port, method, path, payload, native=native)
        if _local(port, "GET", _NATIVE_HEALTH if native else "/api/chat/approvals", native=native)["status"] != 200:
            return _fail(503, "The PC is unavailable.")
        return _voice(port, payload, native=native) if voice else _local(port, method, path, payload)
    except (ValueError, RecursionError):
        return _fail(400, "Invalid cockpit data.")
    except TimeoutError:
        return _fail(504, "The PC took too long to respond. Check the conversation before retrying.")
    except (HTTPException, WebSocketException, OSError):
        return _fail(503, "Unable to reach the Windows server.")
