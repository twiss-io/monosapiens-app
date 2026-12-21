"""One persisted model selection for both Windows dashboards and the inference worker.

The model runtime only needs the standard library. API credentials are protected
by Windows DPAPI for this user. Interactive authorization stays entirely in Hermes.
"""
from __future__ import annotations

import base64
import ctypes
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import tempfile
import threading

BASE = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full"
FILE = BASE / "model-settings.json"
BIG = "qwen3.5-4b-instruct"
SMALL = "qwen2.5-1.5b-instruct"
LOCAL = {BIG: BASE / "models/Qwen3.5-4B-Q4_K_M.gguf",
         SMALL: BASE.parent / "Monosapiens-Cockpit-Trial/models/qwen2.5-1.5b-instruct-q4_k_m.gguf"}
PROVIDERS = {
    "openai": ("OpenAI API", "OPENAI_API_KEY", "api.openai.com", "/v1/models"),
    "anthropic": ("Claude · Anthropic API", "ANTHROPIC_API_KEY", "api.anthropic.com", "/v1/models?limit=100"),
    "google": ("Google Gemini", "GEMINI_API_KEY", "generativelanguage.googleapis.com", "/v1beta/models?pageSize=1000"),
    "openrouter": ("OpenRouter", "OPENROUTER_API_KEY", "openrouter.ai", "/api/v1/models"),
    "deepseek": ("DeepSeek", "DEEPSEEK_API_KEY", "api.deepseek.com", "/models"),
}
ROLES = ("typing", "voice", "extract")
CHATGPT = "openai-codex"
CLAUDE = "hermes-anthropic"
# A model chosen through Hermes must never be sent to the API-key adapter.
MANAGED = {CHATGPT: CHATGPT, CLAUDE: "anthropic"}
CHAT_PROVIDERS = ("local", CHATGPT, CLAUDE)
LOCK = threading.RLock()
SAFE_ID = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,159}")


class _Blob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_uint32), ("data", ctypes.c_void_p)]


def _dpapi(value: bytes, decrypt: bool):
    source = ctypes.create_string_buffer(value)
    incoming = _Blob(len(value), ctypes.addressof(source))
    result = _Blob()
    fn = ctypes.windll.crypt32.CryptUnprotectData if decrypt else ctypes.windll.crypt32.CryptProtectData
    if not fn(ctypes.byref(incoming), None, None, None, None, 1, ctypes.byref(result)):
        raise RuntimeError("Windows could not unlock this account.")
    try:
        return ctypes.string_at(result.data, result.size)
    finally:
        ctypes.memset(result.data, 0, result.size)
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(result.data))


def protect(value: str) -> str:
    return base64.b64encode(_dpapi(value.encode(), False)).decode("ascii")


def unprotect(value: str) -> str:
    return _dpapi(base64.b64decode(value, validate=True), True).decode()


def load():
    if not FILE.exists():
        return {"typing": {"provider": "local", "model": BIG}, "voice": {"provider": "", "model": ""},
                "extract": {"provider": "local", "model": BIG}, "accounts": {}, "fallbacks": []}
    data = json.loads(FILE.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not all(isinstance(data.get(k), dict) for k in (*ROLES, "accounts")):
        raise RuntimeError("Invalid saved model settings.")
    return data


def _save(data):
    handle, name = tempfile.mkstemp(dir=FILE.parent, prefix=".settings-")
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as out:
            json.dump(data, out, ensure_ascii=False, indent=2)
            out.flush()
            os.fsync(out.fileno())
        os.replace(name, FILE)
    finally:
        Path(name).unlink(missing_ok=True)


def _catalog(provider, key):
    _, _, host, path = PROVIDERS[provider]
    headers = {"Authorization": "Bearer " + key, "Accept": "application/json"}
    if provider == "anthropic":
        headers = {"x-api-key": key, "anthropic-version": "2023-06-01"}
    elif provider == "google":
        headers = {"x-goog-api-key": key}
    conn = http.client.HTTPSConnection(host, timeout=12)
    def get(url):
        conn.request("GET", url, headers=headers)
        reply = conn.getresponse()
        if reply.status != 200:
            raise ValueError("The provider could not verify this key. Check the key and its permissions.")
        return json.loads(reply.read(8 * 1024 * 1024))
    try:
        if provider == "openrouter":
            get("/api/v1/key")  # its public catalog alone does not authenticate a key
        response = get(path)
        choices = []
        for row in response.get("data", response.get("models", [])):
            name = row.get("id", "")
            if provider == "google":
                name = row.get("name", "").removeprefix("models/")
                if "generateContent" not in row.get("supportedGenerationMethods", []) or not name.startswith("gemini-"):
                    continue
            if provider == "openai" and not name.startswith(("gpt-", "o1", "o3", "o4", "chatgpt-")):
                continue
            if (not SAFE_ID.fullmatch(name) or ".." in name or
                    re.search(r"image|realtime|audio|transcrib|tts|embedding|search-preview|deep-research|codex|computer-use|robotics", name)):
                continue
            if provider == "openrouter" and "tools" not in row.get("supported_parameters", []):
                continue
            choices.append(name)
    except (OSError, http.client.HTTPException, AttributeError, TypeError, json.JSONDecodeError):
        raise ValueError("Could not load models from this provider. Check the connection and try again.") from None
    finally:
        conn.close()
    if not choices:
        raise ValueError("This key did not return any compatible chat models.")
    return list(dict.fromkeys(choices))


def provider_keys():
    saved = load()["accounts"]
    return {info[1]: p in saved for p, info in PROVIDERS.items()}


def provider_save(name, value):
    pid = next((p for p, info in PROVIDERS.items() if name == info[1]), None)
    if not pid:
        return {"ok": False, "message": "Choose a supported provider."}
    try:
        change_key(pid, value, "") if value else remove_key(pid, "primary")
        return {"ok": True, "message": "Account connected." if value else "Account removed."}
    except ValueError as e:
        return {"ok": False, "message": str(e)}


def change_key(pid, key, label):
    if (pid not in PROVIDERS or not isinstance(key, str) or not re.fullmatch(r"[!-~]{8,500}", key)
            or not isinstance(label, str) or len(label) > 40 or key in label or not (label or " ").isprintable()):
        raise ValueError("Enter a valid API key and a short label.")
    models = _catalog(pid, key)
    with LOCK:
        data = load()
        for pick in [*(data[k] for k in ROLES), *data["fallbacks"]]:
            if pick["provider"] == pid and pick["model"] not in models:
                raise ValueError("Switch away from this account’s selected models before replacing the key.")
        data["accounts"][pid] = dict(key=protect(key), label=label.strip() or PROVIDERS[pid][0], models=models)
        _save(data)


def remove_key(pid, account):
    with LOCK:
        data = load()
        if pid not in PROVIDERS or account != "primary" or pid not in data["accounts"]:
            raise ValueError("This account is not connected.")
        if any(data[k]["provider"] == pid for k in ROLES) or any(row["provider"] == pid for row in data["fallbacks"]):
            raise ValueError("Choose another model and remove this provider from fallbacks before disconnecting.")
        del data["accounts"][pid]
        _save(data)


def _chat_catalog(accounts=None):
    from native_dashboard import codex_models, claude_models
    items = [{"provider": "local", "label": "On this PC", "models": [k for k, f in LOCAL.items() if f.is_file()]}]
    gpt_ids = codex_models() if accounts is None else accounts.get(CHATGPT, ())
    chatgpt = [m for m in gpt_ids if SAFE_ID.fullmatch(m) and ".." not in m]
    if chatgpt:
        items.append({"provider": CHATGPT, "label": "ChatGPT subscription", "models": chatgpt})
    claude_ids = claude_models() if accounts is None else accounts.get(CLAUDE, ())
    claude = [m for m in claude_ids if SAFE_ID.fullmatch(m) and ".." not in m]
    if claude:
        items.append({"provider": CLAUDE, "label": "Claude via Hermes", "models": claude})
    return items


def catalog(data):
    items = _chat_catalog()
    for p, row in data["accounts"].items():
        items.append({"provider": p, "label": PROVIDERS[p][0], "models": row["models"]})
    return items


def connections():
    d = load()
    return dict(subscriptions=catalog(d), **{k: d[k] for k in ROLES})


def providers():
    d = load()
    connected = {c["provider"] for c in catalog(d)}
    rows = [{"id": "local", "name": "On this PC", "local": True}]
    rows.extend({"id": pid, "name": value[0], "key_env": value[1]} for pid, value in PROVIDERS.items())
    accounts = {pid: [dict(id="primary", label=a["label"], type="API key",
                           active=any(d[k]["provider"] == pid for k in ROLES))]
                for pid, a in d["accounts"].items()}
    return dict(ok=True, providers=rows, accounts=accounts, typing=d["typing"],
                fallbacks=d["fallbacks"], supports_fallbacks=True,
                chatgpt_connected=CHATGPT in connected, hermes_anthropic_connected=CLAUDE in connected)


def update(body):
    if not isinstance(body, dict) or not body or set(body) - set(ROLES) - {"fallbacks"}:
        raise ValueError("Choose which model to change.")
    with LOCK:
        data = load()
        allowed = {s["provider"]: s["models"] for s in catalog(data)}
        def validate(role, item):
            if not isinstance(item, dict):
                raise ValueError("Choose an available model.")
            p, name = item.get("provider"), item.get("model", "")
            if role == "voice" and p == "" and name == "":
                return {"provider": "", "model": ""}
            if not isinstance(p, str) or name not in allowed.get(p, ()):
                raise ValueError("This model is unavailable. Refresh the list or reconnect the provider.")
            if p in MANAGED and role not in ("typing", "voice"):
                raise ValueError("Choose a local or API model for background work and fallbacks.")
            return {"provider": p, "model": name}
        for role, item in body.items():
            if role == "fallbacks":
                if not isinstance(item, list) or len(item) > 6:
                    raise ValueError("Choose up to six fallback models.")
                chain = [validate(role, x) for x in item]
                if any(x in chain[:i] for i, x in enumerate(chain)):
                    raise ValueError("Each fallback should be unique.")
                data[role] = chain
            else:
                data[role] = validate(role, item)
        _save(data)


def _id(pick):
    if pick["provider"] == "local" or pick["provider"] in MANAGED:
        return pick["model"]
    return "ms-" + hashlib.sha256((pick["provider"] + "/" + pick["model"]).encode()).hexdigest()[:24]


def _selected_role(data, role):
    return data[role] if data[role]["provider"] else data["typing"]


def chat_models(data=None):
    """Only public display IDs for the two conversation modes, never settings or API keys."""
    try:
        if data is None:
            data = load()
        names = {}
        for role in ("typing", "voice"):
            pick = _selected_role(data, role)
            provider, model = pick["provider"], pick["model"]
            if not isinstance(model, str) or not SAFE_ID.fullmatch(model):
                continue
            if (provider == "local" and model in LOCAL or provider in MANAGED or
                    provider in PROVIDERS and model in data["accounts"][provider]["models"]):
                names[role] = model
        return names
    except (RuntimeError, OSError, ValueError, TypeError, KeyError):
        # An invalid preferences file must not take the overview offline.
        return {}


def chat_choices():
    """Only models available without changing a connection or using an API account."""
    from native_dashboard import account_models
    data = load()
    accounts = account_models()
    options = []
    current = None
    # The same local-file checks and signed-in Hermes catalog as update(), without
    # adding API provider catalogs or account labels to the picker.
    for row in _chat_catalog(accounts):
        provider = row["provider"]
        models = list(dict.fromkeys(row["models"]))
        if provider not in CHAT_PROVIDERS or not models:
            continue
        options.append({"provider": provider, "models": models})
        pick = data["typing"]
        if pick.get("provider") == provider and pick.get("model") in models:
            current = {"provider": provider, "model": pick["model"]}
    result = {"options": options, "current": current, "chatModels": chat_models(data)}
    if accounts.get("codexOffline") is True:
        result["codexOffline"] = True
    return result


def decode_chat_choice(raw):
    """The private client may explicitly choose one model for both chat modes."""
    def unique(fields):
        result = dict(fields)
        if len(result) != len(fields):
            raise ValueError("Duplicate model field.")
        return result

    if len(raw) > 1024:
        raise ValueError("Invalid model selection.")
    try:
        data = json.loads(raw, object_pairs_hook=unique)
    except (ValueError, RecursionError):
        raise ValueError("Invalid model selection.") from None
    if (not isinstance(data, dict) or set(data) != {"provider", "model", "confirm"}
            or data["confirm"] is not True or data["provider"] not in CHAT_PROVIDERS
            or not isinstance(data["model"], str) or not SAFE_ID.fullmatch(data["model"])
            or ".." in data["model"] or data["provider"] == "local" and data["model"] not in LOCAL):
        raise ValueError("Choose an available chat model and confirm the change.")
    return data


def pin(role):
    pick = _selected_role(load(), role)
    # Use native Hermes runtime locks for subscriptions. API keys never enter the session.
    return {"provider": MANAGED.get(pick["provider"], "custom"), "model": _id(pick)}


def _resolved(pick, data):
    pid = pick["provider"]
    if pid == "local" and pick["model"] in LOCAL:
        return pid, pick["model"], ""
    account = data["accounts"].get(pid)
    if not account or pid not in PROVIDERS or pick["model"] not in account["models"]:
        raise ValueError("Provider unavailable")
    return pid, pick["model"], unprotect(account["key"])


def _selected(name, data):
    if name == "monosapien-extract":
        return data["extract"]
    for role in ("typing", "voice"):
        pick = data[role]
        if pick["provider"] in PROVIDERS and _id(pick) == name:
            return pick
    raise ValueError("Unknown selection")


def resolve_model(name):
    if name in LOCAL:
        return "local", name, ""
    data = load()
    return _resolved(_selected(name, data), data)


def fallback_models(name):
    if name in LOCAL:
        return []
    data = load()
    primary = _selected(name, data)
    if primary["provider"] not in PROVIDERS:
        return []
    return [_resolved(pick, data) for pick in data["fallbacks"] if pick != primary]
