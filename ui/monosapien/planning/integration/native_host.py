"""Loopback launcher for Johannsen's real FastAPI server on Windows.

Use the isolated Monosapiens-Full virtual environment with -I -B -X utf8.
Run with --open to sign in locally without putting the long-lived code in
the browser or in a command line. Remote access belongs to the separate
owner-only relay. This process never listens on the LAN.
"""
from __future__ import annotations

import argparse
import hmac
import json
import msvcrt
import os
from pathlib import Path
import secrets
import subprocess
import sys
import time
import types
import webbrowser

import uvicorn
import yaml
from starlette.requests import HTTPConnection
from starlette.responses import FileResponse, HTMLResponse, JSONResponse

HERE = Path(__file__).resolve().parent
BASE = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full"
HOME = BASE / "home"
PROFILE = HOME / ".hermes" / "profiles" / "monosapiens"
VAULT = BASE / "Vault"
APP = BASE / "app"
SERVER = APP / "server"
SHIPPED = HERE.parents[3] / "server" / "hud" / "cockpit"
COCKPIT = HERE.parent / "Monosapiens-Connected.html"
if not COCKPIT.exists():
    COCKPIT = SHIPPED / "index.html"
MEMORY_LANE = SHIPPED / "memory-lane.html"
HOST = "127.0.0.1"
PORT = 18765
AUTHORITY = f"{HOST}:{PORT}"
ORIGIN = "http://" + AUTHORITY
GATEWAY = "http://127.0.0.1:18642/p/monosapiens"
MARKER = "# Managed by the Windows Monosapiens launcher.\n"
COOKIE = "monosapiens_local_18765"


def load_keys():
    data = json.loads((BASE / "private.json").read_text(encoding="utf-8-sig"))
    hud, api = data["hud"], data["api"]
    if any(not isinstance(k, str) or len(k) < 32 or not k.isascii() or
           not k.isprintable() or ";" in k for k in (hud, api)) or hud == api:
        raise RuntimeError("Provision two separate random local keys before starting.")
    return hud, api


def configure(hud, api):
    if not (VAULT / ".system" / "vault.yaml").is_file() or not COCKPIT.is_file():
        raise RuntimeError("Initialize the isolated vault and build the connected cockpit first.")
    PROFILE.mkdir(parents=True, exist_ok=True)
    # Isolate the upstream ~/.hermes and ~/.monosapiens paths on Windows.
    os.environ.update(USERPROFILE=str(HOME), HOME=str(HOME), HERMES_HOME=str(PROFILE),
                      MONOSAPIENS_HOME=str(HOME / ".monosapiens"), MONOSAPIENS_VAULT=str(VAULT),
                      MS_THREAD_FILE=str(HOME / ".monosapiens" / "chat" / "thread.jsonl"),
                      JARVIS_HUD_TOKEN=hud, API_SERVER_KEY=api, NO_PROXY="127.0.0.1,localhost")
    for name in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "ANTHROPIC_API_KEY", "ELEVENLABS_API_KEY",
                 "ELEVEN_API_KEY", "XI_API_KEY", "SONIOX_API_KEY"):
        os.environ.pop(name, None)
    if Path.home() != HOME:
        raise RuntimeError("Home isolation unavailable.")
    config = SERVER / "config" / "server.yaml"
    source = config if config.exists() else config.with_name("server.example.yaml")
    original = source.read_text(encoding="utf-8")
    if source == config and not original.startswith(MARKER):
        raise RuntimeError("Existing server.yaml was not created by this launcher. Preserved.")
    cfg = yaml.safe_load(original)
    saved_voice = cfg.get("voice", {}) if source == config else {}
    saved_stt = cfg.get("stt", {}) if source == config else {}
    cfg.update(server={"host": HOST, "port": PORT}, machines=[],
               security={"hud_token_env": "JARVIS_HUD_TOKEN", "extra_origin_hosts": []},
               monosapiens={"vault": str(VAULT)}, voice={"provider": "windows", "model": "System.Speech"},
               stt={"provider": "local", "model": "base.en", "device": "cpu", "sample_rate": 16000,
                    "compute_type": "int8", "partials": False})
    for field in ("provider", "languages", "partials", "soniox_model", "partial_interval"):
        if field in saved_stt:
            cfg["stt"][field] = saved_stt[field]
    for field in ("provider", "voice_id", "voice_name", "elevenlabs_model"):
        if field in saved_voice:
            cfg["voice"][field] = saved_voice[field]
    if cfg["voice"]["provider"] == "elevenlabs":
        cfg["voice"]["model"] = cfg["voice"].get("elevenlabs_model", "eleven_flash_v2_5")
    cfg["llm"]["provider"] = "hermes"
    # Johannsen's session key includes the model name. Match typed and spoken turns.
    model = yaml.safe_load((PROFILE / "config.yaml").read_text(encoding="utf-8"))["model"]
    cfg["hermes"].update(base_url=GATEWAY, api_key_env="API_SERVER_KEY", voice_provider=model["provider"],
                         voice_model=model["default"], fallback_provider="", conversation="monosapiens-main")
    cfg["chat"]["mirror_to_telegram"] = False
    cfg["backup"]["push"] = False
    content = MARKER + yaml.safe_dump(cfg, allow_unicode=True, sort_keys=False)
    if original != content or not config.exists():
        staging = config.with_name("server.yaml.windows-new")
        staging.write_text(content, encoding="utf-8", newline="\n")
        staging.replace(config)


def windows_lock():
    # vault_api._locked opens a key-specific file, then locks its first byte.
    shim = types.ModuleType("fcntl")
    shim.LOCK_EX, shim.LOCK_UN = 2, 8

    def flock(file, flag):
        fd = file.fileno()
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_LOCK if flag == shim.LOCK_EX else msvcrt.LK_UNLCK, 1)

    shim.flock = flock
    sys.modules["fcntl"] = shim


def hermes_admin(server):
    """Run the upstream helper via Hermes Python directly, bypassing its bash launcher."""
    def invoke(command, stdin=""):
        exe = BASE / "agent314" / "Scripts" / "python.exe"
        if not exe.is_file():
            raise server.pages_api.HermesDown()
        env = {k: v for k, v in os.environ.items() if k not in ("JARVIS_HUD_TOKEN", "API_SERVER_KEY")}
        # The original helper points to ~/.local/bin/hermes. Substitute only
        # that binary's location and keep its original profile and CLI logic.
        bootstrap = ("import sys; sys.path.insert(0,sys.argv.pop(1)); "
                     "import hermes_admin as admin; admin.HERMES=sys.argv.pop(1); admin.main()")
        try:
            proc = subprocess.run(
                [exe, "-I", "-B", "-X", "utf8", "-c", bootstrap, APP / "install",
                 exe.with_name("hermes.exe"), BASE / "hermes-agent", command],
                input=stdin, encoding="utf-8", capture_output=True, env=env, timeout=75,
                creationflags=subprocess.CREATE_NO_WINDOW, cwd=HOME)
            return json.loads(proc.stdout.strip().splitlines()[-1])
        except (OSError, IndexError, ValueError, subprocess.SubprocessError):
            raise server.pages_api.HermesDown() from None

    def memory(self, req):
        data = invoke("memory", json.dumps(req))
        if data.get("stale"):
            raise server.pages_api.va.Conflict("memory entry changed")
        if not data.get("ok"):
            raise server.pages_api.HermesDown()
        return data

    def disconnected(self, *args, **kwargs):
        raise server.pages_api.NotConnected()

    def inventory():
        try:
            data = invoke("list")
            if all(isinstance(data.get(k), list) for k in ("skills", "tools", "plugins", "schedules")):
                return data
        except server.pages_api.HermesDown:
            pass
        return {"ok": False, "message": "Hermes inventory unavailable."}

    server.HermesMemory._op = memory
    server.GoogleCalendar._run = disconnected
    server._PLUGINS.fetch = inventory

# The remote relay and bearer-only scripts have no management rights.
# Allow only specific local settings methods, never the generic upstream proxy.
MANAGEMENT = ("/api/settings", "/api/providers", "/api/connections", "/api/connectors",
              "/api/update", "/api/system", "/api/plugins/toggle", "/api/hermes/",
              "/api/mcp", "/api/skills/hub", "/api/dash-ticket", "/api/machines",
              "/api/backup", "/api/vault/export", "/_hermes")
HEADER = {"X-Monosapiens-Native": "windows", "Cache-Control": "no-store"}


def open_ticket(hud):
    payload = f"{int(time.time())}.{secrets.token_urlsafe(24)}"
    return payload + "." + hmac.digest(hud.encode(), payload.encode(), "sha256").hex()


class LocalAccess:
    """Additional origin, loopback and single-use PC sign-in checks around the upstream app."""
    def __init__(self, app, hud):
        from focus_activity import FocusActivity
        self.focus_activity = FocusActivity(BASE)
        self.app, self.hud = app, hud
        self.used = {}
        self.sessions = {}
        # This single-vault process has one public continuity marker. It is
        # deliberately unrelated to credentials and is never accepted as one.
        self.workspace = secrets.token_hex(12)

    async def redeem(self, scope, receive, send):
        from starlette.requests import Request
        request = Request(scope, receive)
        ticket = request.headers.get("x-local-ticket", "")
        now = time.time()
        self.used = {k: v for k, v in self.used.items() if v > now}
        self.sessions = {k: v for k, v in self.sessions.items() if v > now}
        text, _, signature = ticket.rpartition(".")
        try:
            stamp = int(text.split(".")[0])
        except ValueError:
            stamp = 0
        if (request.method != "POST" or request.headers.get("origin") != ORIGIN or
                not ticket.isascii() or len(ticket) > 200 or ticket in self.used or
                not 0 <= now - stamp < 60 or not hmac.compare_digest(
                    hmac.digest(self.hud.encode(), text.encode(), "sha256").hex(), signature)):
            response = JSONResponse({"ok": False}, status_code=403, headers=HEADER)
        else:
            self.used[ticket] = stamp + 60
            sid = secrets.token_urlsafe(32)
            self.sessions[sid] = now + 8 * 3600
            response = JSONResponse({"ok": True}, headers=HEADER)
            response.set_cookie(COOKIE, sid, httponly=True, samesite="strict", max_age=8 * 3600)
        await response(scope, receive, send)

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)
        req = HTTPConnection(scope)
        path = scope["path"]
        socket = scope["type"] == "websocket"
        if (not req.client or req.client.host != HOST or req.headers.getlist("host") != [AUTHORITY] or
                req.headers.get("origin", ORIGIN) != ORIGIN or
                (socket and (path != "/ws" or req.headers.get("origin") != ORIGIN))):
            if socket:
                return await send({"type": "websocket.close", "code": 1008})
            return await JSONResponse({"ok": False}, 403)(scope, receive, send)

        if path == "/_redeem":
            return await self.redeem(scope, receive, send)
        if path == "/_signout":
            if scope["method"] != "POST" or req.headers.get("origin") != ORIGIN:
                return await JSONResponse({"ok": False}, 403, headers=HEADER)(scope, receive, send)
            self.sessions.pop(req.cookies.get(COOKIE, ""), None)
            if self.focus_activity.current and not self.focus_activity.authorized():
                self.focus_activity.cancel()
            response = JSONResponse({"ok": True}, headers=HEADER)
            response.delete_cookie(COOKIE, httponly=True, samesite="strict")
            return await response(scope, receive, send)
        if path == "/_open":
            nonce = secrets.token_urlsafe()
            page = """<!doctype html><meta charset=utf-8><title>Monosapien</title>
<body style="background:#0a0a0b;color:#f7efda;padding:12vh 8vw;font:20px system-ui">
<p>Opening Monosapien…</p><script nonce="NONCE">
const ticket = location.hash.slice(1);
const devices = new URLSearchParams(location.search).get('devices') === '1';
history.replaceState(null,'','/_open');
fetch('/_redeem',{method:'POST',headers:{'X-Local-Ticket':ticket}})
.then(r=>{if(r.ok)location.replace('/hud/cockpit/'+(devices?'?open=devices':''));
else document.querySelector('p').textContent='This link expired. Open Monosapien from your PC again.'})
.catch(()=>{document.querySelector('p').textContent='Couldn’t reach the server. Open the launcher again.'});
</script>""".replace("NONCE", nonce)
            return await HTMLResponse(page, headers={**HEADER, "Referrer-Policy": "no-referrer",
                "Content-Security-Policy": f"default-src 'none'; connect-src 'self'; script-src 'nonce-{nonce}'; style-src 'unsafe-inline'; frame-ancestors 'none'"})(scope, receive, send)
        if path in ("/hud/cockpit", "/hud/cockpit/", "/hud/cockpit/index.html") and scope["method"] in ("GET", "HEAD"):
            return await FileResponse(COCKPIT, media_type="text/html", headers={**HEADER,
                "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY"})(scope, receive, send)

        sid = req.cookies.get(COOKIE, "")
        expires = self.sessions.get(sid, 0)
        local_session = expires > time.time()
        if path == "/hud/cockpit/memory-lane.html":
            # A local desktop session may embed this static room. The relay,
            # an expired launcher ticket and cross-site frames have no access.
            if (not local_session or scope["method"] not in ("GET", "HEAD") or
                    req.headers.get("sec-fetch-site") not in (None, "same-origin")):
                return await JSONResponse({"ok": False}, 403, headers=HEADER)(scope, receive, send)
            if MEMORY_LANE.is_symlink() or not MEMORY_LANE.is_file():
                return await JSONResponse({"ok": False}, 404, headers=HEADER)(scope, receive, send)
            return await FileResponse(MEMORY_LANE, media_type="text/html", headers={**HEADER,
                "Referrer-Policy": "no-referrer", "X-Frame-Options": "SAMEORIGIN",
                "Content-Security-Policy": "frame-ancestors 'self'"})(scope, receive, send)
        if path == "/api/native/focus-activity":
            # Never accept the remote relay's HUD code for local screen use.
            response = await self.focus_activity.handle(
                scope, receive, ORIGIN, lambda: self.sessions.get(sid, 0) > time.time())
            return await response(scope, receive, send)
        if path == "/api/calendar" or path.startswith("/api/calendar/"):
            scope = dict(scope)
            scope["monosapien.local_browser"] = local_session
        if local_session:
            # Never put the actual HUD code in browser storage.
            scope = dict(scope)
            scope["headers"] = [(k, v) for k, v in scope["headers"] if k not in (b"cookie", b"x-jarvis-token")]
            scope["headers"].append((b"cookie", b"jarvis_token=" + self.hud.encode()))

        if socket:
            count = 0
            # This server predates guided plans. Pass only the signed-in
            # browser's turn flags to our speech adapter, never to Hermes.
            strategy = scope["monosapien.strategy"] = {}
            async def bounded():
                nonlocal count
                event = await receive()
                if event.get("text"):
                    try:
                        packet = json.loads(event["text"])
                        if packet.get("type") == "start":
                            count = 0
                            strategy.clear()
                            if (local_session and packet.get("strategy_planning") is True
                                    and not packet.get("dictation")):
                                strategy["enabled"] = True
                        elif packet.get("type") == "stop" and strategy.get("enabled"):
                            strategy["stream"] = packet.get("speak") is not False and packet.get("output") != "device"
                    except (ValueError, AttributeError):
                        return {"type": "websocket.disconnect", "code": 1003}
                count += len(event.get("bytes") or b"")
                if count > 90 * 32000:
                    await send({"type": "websocket.close", "code": 1009})
                    return {"type": "websocket.disconnect", "code": 1009}
                return event
            return await self.app(scope, bounded, send)
        if path.startswith(MANAGEMENT):
            if (not local_session or (req.headers.get("sec-fetch-site") not in (None, "none", "same-origin"))
                    or (scope["method"] != "GET" and req.headers.getlist("origin") != [ORIGIN])):
                return await JSONResponse({"ok": False, "message": "Open Monosapien from the launcher on this PC to manage settings."},
                                          403, headers=HEADER)(scope, receive, send)
            import native_endpoints
            if not native_endpoints.managed(path, scope["method"]):
                return await JSONResponse({"ok": False, "message": "Open the local Hermes dashboard to manage this service."},
                                          403, headers=HEADER)(scope, receive, send)

        async def mark(message):
            if message["type"] == "http.response.start" and path.startswith("/api/"):
                headers = list(message.get("headers", []))
                headers.extend([(b"x-monosapiens-native", b"windows"), (b"cache-control", b"no-store")])
                if local_session and path == "/api/life" and message["status"] == 200:
                    headers.extend([(b"x-monosapien-session", b"local"), (b"x-monosapien-settings", b"local"),
                                    (b"x-monosapien-workspace", self.workspace.encode()),
                                    (b"x-monosapien-expires", str(int(expires * 1000)).encode())])
                message["headers"] = headers
            await send(message)
        return await self.app(scope, receive, mark)


def make_server(hud, api):
    configure(hud, api)
    sys.path.insert(0, str(HERE))
    import native_voice
    native_voice.prepare()
    windows_lock()
    sys.path.insert(0, str(SERVER))
    import server
    if (Path(server.__file__).resolve() != SERVER / "server.py" or server.hud_token() != hud or
            server.HERMES.base != GATEWAY or Path(server._vault()) != VAULT):
        raise RuntimeError("Server configuration or isolation failed.")
    server.pages_api.va.LOCK_DIR = BASE / "locks"
    # Profile writers on Windows use CRLF. Front matter parsing expects LF.
    # Keep the exact filesystem version for conflict checks and avoid rewriting
    # the vault on read.
    read_versioned = server.pages_api.va.read_versioned
    def read_markdown(path):
        text, version = read_versioned(path)
        return (text.replace("\r\n", "\n") if Path(path).suffix == ".md" else text), version
    server.pages_api.va.read_versioned = read_markdown
    native_voice.install(server)
    hermes_admin(server)
    import local_calendar
    local_calendar.install(server.app, VAULT)
    import native_endpoints
    native_endpoints.install(server, BASE)

    @server.app.get("/api/native/health")
    async def health():
        return {"ok": True, "native": True, "platform": "windows",
                "vault": (VAULT / ".system" / "vault.yaml").is_file()}

    return LocalAccess(server.app, hud)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--devices", action="store_true")
    args = parser.parse_args()
    token, key = load_keys()
    if args.open:
        webbrowser.open(ORIGIN + ("/_open?devices=1#" if args.devices else "/_open#") + open_ticket(token))
    else:
        uvicorn.run(make_server(token, key), host=HOST, port=PORT, proxy_headers=False, access_log=False,
                    ws="websockets", ws_max_size=147456, ws_per_message_deflate=False)
