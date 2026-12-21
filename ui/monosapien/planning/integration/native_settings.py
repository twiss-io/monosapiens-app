"""Local settings for the Windows HUD and cockpit.

The main host authenticates the local browser *before* allowing these routes.
Never proxy arbitrary settings, shell commands, .env files or the Hermes API.
The gateway imports only load_agent_keys and does not need the HTTP dependencies.
"""

import asyncio
import json
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time


_AGENT_KEYS = {"EXA_API_KEY", "FIRECRAWL_API_KEY", "BROWSERBASE_API_KEY", "FAL_KEY", "XAI_API_KEY"}
_SPEECH_KEYS = {"ELEVENLABS_API_KEY", "SONIOX_API_KEY"}
_SECRET_FILE = "windows-service-keys.json"
_DEFAULT_VOICE_MODEL = "eleven_flash_v2_5"
_SETTINGS = {"/api/settings/app", "/api/settings/approvals", "/api/settings/keys"}
_REPORTS = {"/api/system", "/api/update", "/api/update/notice", "/api/machines",
            "/api/mcp", "/api/connectors", "/api/skills/hub", "/api/backup", "/api/vault/export"}
_ACTIONS = {"/api/plugins/toggle", "/api/connections/elevenlabs", "/api/backup"}


def managed(path, method):
    return ((method == "GET" and path in _REPORTS) or
            (method in ("GET", "PUT") and path in _SETTINGS) or
            (method == "POST" and path in _ACTIONS))


def _atomic(path, text):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n",
                                     dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        try:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.replace(temp, path)
        finally:
            f.close()
            temp.unlink(missing_ok=True)


def _secrets(base):
    store = base / _SECRET_FILE
    if not store.is_file():
        return {}
    data = json.loads(store.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or set(data) - (_AGENT_KEYS | _SPEECH_KEYS):
        raise ValueError("Service keys file needs repair.")
    return data


def _load(base, names):
    try:
        values = _secrets(base)
    except (OSError, ValueError):
        return {}
    out = {}
    for k in names & values.keys():
        from native_preferences import unprotect
        try:
            out[k] = unprotect(values[k])
        except (OSError, ValueError, RuntimeError, TypeError):
            continue
    return out


def load_agent_keys(base):
    """Only optional tool credentials belong in this process. Never replace its local API key."""
    os.environ.update(_load(base, _AGENT_KEYS))


def _save_key(base, name, value):
    from native_preferences import protect
    if name not in (_AGENT_KEYS | _SPEECH_KEYS):
        raise ValueError("Unknown service.")
    values = _secrets(base)
    if value:
        values[name] = protect(value)
    else:
        values.pop(name, None)
    _atomic(base / _SECRET_FILE, json.dumps(values) + "\n")


_FIXED = {
    "hermes.voice_provider": "Use Models & connections to change the AI for voice replies.",
    "hermes.voice_model": "Use Models & connections to change the AI for voice replies.",
    "stt.model": "Windows uses the Whisper model installed on this PC.",
    "security.extra_origin_hosts": "This server accepts only the local Windows browser.",
    "monosapiens.vault": "The app and Hermes share the same Windows vault.",
    "chat.mirror_to_telegram": "Telegram delivery requires a bot and is off in this local profile.",
    "backup.push": "Backups stay on this PC. You can also download a private copy below.",
    "llm.model": "Manage the fallback order under AI providers.",
    "llm.max_tokens": "The active model controls its reply limit.",
}
_HELP = {
    "stt.provider": "Local uses Whisper. Selecting Soniox sends microphone audio to Soniox and requires a key.",
    "notify.desktop": "Show browser alerts while the original dashboard is open.",
    "backup.auto": "Allow the Hermes nightly backup job to save local history. Requires that job in Automations.",
    "voice.model": "The ElevenLabs model used when you select ElevenLabs for spoken replies.",
}
_EXTRA = {
    "voice.provider": ("enum", "Spoken replies", ["windows", "elevenlabs"],
                       "Windows speaks locally. ElevenLabs receives the text of spoken replies and requires a key and voice ID."),
    "voice.voice_id": ("text", "ElevenLabs voice ID", None, "Paste a voice ID from your ElevenLabs account."),
}


def _rows(server, cfg):
    import yaml
    rows = []
    for row in server.app_settings.read(yaml.safe_dump(cfg)):
        k = row["key"]
        if k == "voice.model":
            voice = cfg["voice"]
            for key, (typ, label, options, help_) in _EXTRA.items():
                rows.append(dict(key=key, type=typ, label=label, options=options, help=help_,
                                 value=voice.get(key.split(".")[1], ""), group=row["group"], restart=False))
            row["value"] = voice.get("elevenlabs_model", _DEFAULT_VOICE_MODEL)
        # The dispatcher names used inside Hermes are not choices in the app.
        if k in ("hermes.voice_provider", "hermes.voice_model"):
            continue
        row["readonly"] = k in _FIXED
        row["help"] = _FIXED.get(k) or _HELP.get(k) or row["help"].replace("Monosapiens", "Monosapien")
        row["restart"] = False
        rows.append(row)
    return rows


def _validated(server, cfg, key, value, speech):
    if not isinstance(key, str) or key in _FIXED:
        raise ValueError("This setting is managed by the Windows launcher.")
    if key in _EXTRA:
        if key == "voice.provider" and value not in _EXTRA[key][2]:
            raise ValueError("Choose Windows or ElevenLabs.")
        if key == "voice.voice_id" and (not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{0,150}", value)):
            raise ValueError("Enter a valid voice ID.")
    else:
        if key not in server.app_settings.KEYS:
            raise ValueError("Unknown setting.")
        kind = server.app_settings.KEYS[key][0]
        if kind == "bool" and type(value) is not bool and value not in ("true", "false"):
            raise ValueError("Choose On or Off.")
        if kind in ("float", "int"):
            try:
                n = float(value)
                if not math.isfinite(n) or (kind == "int" and not n.is_integer()) or type(value) is bool:
                    raise ValueError
            except (OverflowError, TypeError, ValueError):
                raise ValueError("Enter a valid number.") from None
        value = server.app_settings.coerce(key, value)
    if key == "hermes.timeout" and value < 1:
        raise ValueError("Allow at least one second for a reply.")
    if key == "stt.partial_interval" and value < 0.25:
        raise ValueError("Allow at least a quarter of a second between captions.")
    if key == "stt.provider" and value == "soniox" and not speech.get("SONIOX_API_KEY"):
        raise ValueError("Save a Soniox key under API keys before switching.")
    if key == "voice.provider" and value == "elevenlabs":
        if not (speech.get("ELEVENLABS_API_KEY") and cfg["voice"].get("voice_id")):
            raise ValueError("Save the ElevenLabs API key and voice ID before switching.")
    if key == "voice.voice_id" and not value and cfg["voice"]["provider"] == "elevenlabs":
        raise ValueError("Switch to Windows speech before removing your voice ID.")
    if key in {"voice.model", "stt.soniox_model"} and not re.fullmatch(r"[A-Za-z0-9_.-]{1,120}", value):
        raise ValueError("Enter a valid speech model.")
    return value


def _change(server, key, value, speech):
    import yaml
    path = server.CONFIG_PATH
    text = path.read_text(encoding="utf-8")
    marker = text.partition("\n")[0]
    if not marker.startswith("# Managed by the Windows Monosapiens launcher."):
        raise ValueError("This configuration was changed outside the launcher. Check it before editing.")
    cfg = yaml.safe_load(text)
    value = _validated(server, cfg, key, value, speech)
    section, field = key.split(".", 1)
    if key == "voice.model":
        field = "elevenlabs_model"
    cfg.setdefault(section, {})[field] = value
    if section == "voice":
        v = cfg["voice"]
        v["model"] = v.get("elevenlabs_model", _DEFAULT_VOICE_MODEL) if v["provider"] == "elevenlabs" else "System.Speech"
    _atomic(path, marker + "\n" + yaml.safe_dump(cfg, allow_unicode=True, sort_keys=False))
    # The live Hermes section also has the selected voice pin which can differ from server.yaml.
    target = server.CFG.setdefault(section, {})
    target[field] = value
    if section == "voice":
        target["model"] = cfg["voice"]["model"]
    if section in ("notify", "backup"):
        server._write_agent_prefs()


def _speech(server, speech):
    """Keep credentials out of the process environment and all helper subprocesses."""
    server._soniox_key = lambda: speech.get("SONIOX_API_KEY", "")
    # Cloud recognition does not need a list of all the people and goals in the vault.
    server._stt_terms = lambda: []
    local = server.PIPELINE.tts_chunks_sync

    def speak(text, timing):
        cfg = server.CFG["voice"].copy()
        if cfg.get("provider") != "elevenlabs":
            yield from local(text, timing)
            return
        import requests
        key = speech.get("ELEVENLABS_API_KEY")
        vid = cfg.get("voice_id", "")
        if not key or not re.fullmatch(r"[A-Za-z0-9_-]{1,150}", vid):
            raise RuntimeError("ElevenLabs needs a key and voice ID.")
        timing.tts_model, timing.voice_id = cfg["model"], vid
        timing.tts_request_start_monotonic = timing.tts_request_start_monotonic or time.perf_counter()
        url = "https://api.elevenlabs.io/v1/text-to-speech/" + vid + "/stream"
        with requests.Session() as client:
            client.trust_env = False
            with client.post(url, headers={"xi-api-key": key}, params={"output_format": "pcm_16000"},
                             json={"text": text, "model_id": cfg["model"]}, stream=True,
                             allow_redirects=False, timeout=(8, 45)) as response:
                if response.status_code != 200:
                    raise RuntimeError("ElevenLabs declined this voice request.")
                server.record_usage(tts_chars=len(text))
                for chunk in response.iter_content(chunk_size=4096):
                    if chunk:
                        timing.first_tts_audio_byte_monotonic = timing.first_tts_audio_byte_monotonic or time.perf_counter()
                        yield chunk

    server.PIPELINE.tts_chunks_sync = speak


def _health(server):
    import start_native
    pid = None
    try:
        if start_native.status("gateway", 3):
            pid = start_native.owners(start_native.SERVICES["gateway"])[0].pid
    except (IndexError, OSError, RuntimeError, start_native.psutil.Error):
        pass
    vault = Path(server._vault())
    ok = (vault / ".system/vault.yaml").is_file()
    errors = []
    if not ok:
        errors.append("The Windows vault is missing.")
    if not pid:
        errors.append("The Monosapien profile did not answer the Hermes health check.")
    return dict(ok=True, windows=True, hermes=dict(running=bool(pid), pid=pid),
                voice=dict(running=True, uptime_s=int(time.time() - server._STARTED)),
                telegram=dict(connected=False, optional=True), vault=dict(ok=ok, path=str(vault)), errors=errors,
                message="Open the Monosapien launcher on this PC to start stopped services.")


def _version(base):
    def git_id(repo):
        try:
            head = (repo / ".git/HEAD").read_text(encoding="ascii").strip()
            if re.fullmatch(r"ref: refs/heads/[\w.-]+", head):
                head = (repo / ".git" / head[5:]).read_text(encoding="ascii").strip()
            return head[:7] if re.fullmatch("[0-9a-f]{40,64}", head) else ""
        except (OSError, UnicodeError):
            return ""
    return dict(ok=True, windows=True, monosapiens=dict(commit=git_id(base / "app")),
                hermes=dict(installed=git_id(base / "hermes-agent")),
                message="Installed revisions on this PC. The Mac updater cannot install Windows releases.")


def _toggle(base, kind, id_, on):
    """Call the existing profile helper only for skills and jobs already in its inventory."""
    py = base / "agent314/Scripts/python.exe"
    bootstrap = ("import sys; sys.path.insert(0,sys.argv.pop(1)); "
                 "import hermes_admin as admin; admin.main()")
    env = {k: v for k, v in os.environ.items() if k not in ("JARVIS_HUD_TOKEN", "API_SERVER_KEY")}
    try:
        result = subprocess.run([py, "-I", "-B", "-X", "utf8", "-c", bootstrap, base / "app/install",
                                 base / "hermes-agent", "set", kind, id_, "on" if on else "off"],
                                cwd=base / "home", env=env, stdin=subprocess.DEVNULL, capture_output=True,
                                encoding="utf-8", timeout=45, creationflags=subprocess.CREATE_NO_WINDOW)
        return result.returncode == 0 and json.loads(result.stdout.splitlines()[-1]).get("ok") is True
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        return False


def _connectors(base):
    """Read only established Nous connections. The CLI's normal list command creates a guest."""
    result = dict(ok=True, connectors=[], readonly=True, nous=False,
                  message="Sign in to Nous through the Hermes dashboard to manage connectors.")
    profile = base / "home/.hermes/profiles/monosapiens"
    if not (profile / "auth.json").is_file():
        return result
    import native_dashboard
    code = """import hermes_bootstrap, json
from hermes_cli.auth import get_nous_auth_status_local
signed = bool(get_nous_auth_status_local().get('logged_in'))
rows = []
if signed:
    from tools.connectors.managed import managed_client
    client = managed_client(creates_guest=False, initiator='desktop_page')
    for r in client.list_connectors(timeout=5):
        rows.append({'id': r['connector'], 'connected': bool(r.get('connected'))})
print(json.dumps([signed, rows]))
"""
    try:
        proc = subprocess.run([native_dashboard.EXE, "-I", "-B", "-X", "utf8", "-c", code],
                              capture_output=True, stdin=subprocess.DEVNULL, cwd=profile,
                              env=native_dashboard.environment(), timeout=18, check=True,
                              creationflags=subprocess.CREATE_NO_WINDOW)
        signed, rows = json.loads(proc.stdout.splitlines()[-1])
        if signed:
            result.update(connectors=rows, nous=True, message="Manage your Nous connections in Hermes.")
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        result.update(message="Could not check Nous. Open Hermes to review your sign-in.")
    return result


def install(server, base, *, provider_keys, provider_save):
    """Replace affected FastAPI routes only. Preserve upstream auth and valid Windows handlers."""
    from fastapi import APIRouter, Request
    from starlette.responses import JSONResponse
    import yaml

    router = APIRouter()
    speech = _load(base, _SPEECH_KEYS)
    _speech(server, speech)

    def error(message, code=400):
        return JSONResponse({"ok": False, "message": message}, status_code=code)

    async def body(request):
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return {}
        data = bytearray()
        async for block in request.stream():
            if len(data) + len(block) > 24000:
                return {}
            data.extend(block)
        try:
            result = json.loads(data)
            return result if isinstance(result, dict) else {}
        except (ValueError, RecursionError):
            return {}

    @router.get("/api/settings/app")
    async def settings():
        return {"ok": True, "windows": True, "settings": _rows(server, server.CFG)}

    @router.put("/api/settings/app")
    async def save_settings(request: Request):
        b = await body(request)
        if "value" not in b:
            return error("Enter a value first.")
        try:
            _change(server, b.get("key"), b["value"], speech)
        except (OSError, yaml.YAMLError):
            return error("The Windows configuration could not be saved.", 503)
        except ValueError as exc:
            return error(str(exc))
        return {"ok": True, "message": "Saved.", "restart": ""}

    @router.get("/api/settings/keys")
    async def keys():
        # Never use connections.PROFILE_ENV here. The OPENAI_API_KEY in that file belongs to loopback.
        states = dict.fromkeys(_AGENT_KEYS | _SPEECH_KEYS, False)
        states.update({k: True for k in _load(base, states.keys())})
        states.update(provider_keys())
        return {"ok": True, "keys": [{"name": k, "set": bool(states[k])} for k in sorted(states)]}

    async def save(name, value):
        if not isinstance(name, str) or not isinstance(value, str):
            return error("Select a service and enter a key.")
        value = value.strip()
        if value and not re.fullmatch(r"[!-~]{1,4096}", value):
            return error("Paste the key without spaces or line breaks.")
        if name in provider_keys():
            try:
                result = await asyncio.to_thread(provider_save, name, value)
            except (OSError, RuntimeError, ValueError):
                return error("Windows could not update the provider key.", 503)
            return JSONResponse(result, status_code=200 if result.get("ok") else 400)
        if name not in _SPEECH_KEYS | _AGENT_KEYS:
            return error("Unknown service.")
        if not value:
            if ((name == "SONIOX_API_KEY" and server.CFG["stt"].get("provider") == "soniox") or
                    (name == "ELEVENLABS_API_KEY" and server.CFG["voice"].get("provider") == "elevenlabs")):
                return error("Choose local speech before removing this service key.")
        try:
            _save_key(base, name, value)
        except (OSError, ValueError, RuntimeError):
            return error("Windows could not save this key.", 503)
        message = "Saved." if value else "Removed."
        if name in _SPEECH_KEYS:
            speech[name] = value
        else:
            message += " Restart Hermes to apply this change to any enabled tools that use this service."
        return {"ok": True, "message": message}

    @router.put("/api/settings/keys")
    async def set_key(request: Request):
        b = await body(request)
        return await save(b.get("name"), b.get("value"))

    @router.post("/api/connections/elevenlabs")
    async def setup_speech(request: Request):
        b = await body(request)
        vid, key = b.get("voice_id", ""), b.get("key", "")
        if not isinstance(vid, str) or not isinstance(key, str) or not (vid.strip() or key.strip()):
            return error("Enter a voice ID or key.")
        if vid and not re.fullmatch(r"[A-Za-z0-9_-]{1,150}", vid.strip()):
            return error("Enter a valid voice ID.")
        if key.strip():
            result = await save("ELEVENLABS_API_KEY", key)
            if isinstance(result, JSONResponse):
                return result
        if vid:
            try:
                _change(server, "voice.voice_id", vid.strip(), speech)
            except (ValueError, OSError, yaml.YAMLError):
                return error("Could not save this voice ID.", 503)
        return {"ok": True, "voice_id": bool(server.CFG["voice"].get("voice_id")),
                "message": "Saved. Choose ElevenLabs in Spoken replies to send reply text for speech."}

    @router.get("/api/system")
    async def system_status():
        return await asyncio.to_thread(_health, server)

    @router.get("/api/machines")
    async def machines():
        import psutil
        return {"machines": [dict(name="Windows PC", online=True, cpu=psutil.cpu_percent(),
                                  mem=psutil.virtual_memory().percent, disk=psutil.disk_usage(str(base)).percent)]}

    @router.get("/api/update")
    async def versions():
        return _version(base)

    @router.get("/api/update/notice")
    async def update_notice():
        return {"ok": True, "available": False, "windows": True, "checked": None}

    @router.get("/api/mcp")
    async def mcp():
        cfg = yaml.safe_load(server.PROFILE_CONFIG.read_text(encoding="utf-8"))
        # URL query strings and CLI arguments may contain tokens. Keep them out of the browser.
        rows = []
        for name, params in (cfg.get("mcp_servers") or {}).items():
            if not isinstance(params, dict):
                continue
            kind = "url" if params.get("url") else "command"
            rows.append(dict(name=str(name), kind=kind, target="Web server" if kind == "url" else "Local command",
                             enabled=params.get("enabled") is not False))
        return {"ok": True, "servers": rows, "readonly": True}

    @router.get("/api/connectors")
    async def connectors():
        return await asyncio.to_thread(_connectors, base)

    @router.get("/api/skills/hub")
    async def skills(q: str = ""):
        term = q[:80].strip().casefold()
        rows = []
        if len(term) >= 2:
            data = await server._PLUGINS.get()
            for s in (data or {}).get("skills", []):
                if term in (s["name"] + " " + s["description"]).casefold():
                    rows.append(dict(id=s["id"], name=s["name"], description=s["description"], source="Installed"))
        return {"ok": True, "readonly": True, "results": rows, "message": "Installed skills on this PC."}

    @router.post("/api/plugins/toggle")
    async def toggle(request: Request):
        b = await body(request)
        kind, ident, enabled = b.get("kind"), b.get("id"), b.get("enabled")
        if kind not in ("skill", "schedule") or not isinstance(ident, str) or type(enabled) is not bool:
            return error("Manage tool access and plugins in the Hermes dashboard.")
        data = await server._PLUGINS.get()
        if (not re.fullmatch(r"[A-Za-z0-9._/@:-]{1,120}", ident) or
                not any(item["id"] == ident for item in (data or {}).get(kind + "s", []))):
            return error("Select an installed skill or schedule.")
        if not await asyncio.to_thread(_toggle, base, kind, ident, enabled):
            return error("Hermes could not change this item.", 503)
        server._PLUGINS.invalidate()
        return {"ok": True}

    _classic(router, server.HUD_DIR)
    # Register ahead of the /hud static mount, preserving all other upstream routes.
    replacements = {route.path for route in router.routes}
    server.app.router.routes[:] = list(router.routes) + [
        route for route in server.app.router.routes if getattr(route, "path", None) not in replacements
    ]
    # No macOS bash/launchd probes in the Windows warm-up. The app reads live data above.
    for attr in ("_MODELS", "_GOOGLE", "_APPS", "_REMOTE", "_CLOUDFLARE", "_UPDATES", "_HSTATUS"):
        cache = getattr(server, attr, None)
        if cache:
            cache.fetch = lambda: {}


# The installed HUD stays untouched. Adapt just the Windows settings components in memory.
_CONNECT = r"""
const cxInteractiveOnly = provider => ["openai-codex","hermes-anthropic"].includes(provider);
function cxClaudeCard(connected) {
  return `<div class="cxCard" data-claude-card>
    <div class="cxTop"><div><b>Claude via Hermes</b><br><small style="color:var(--dim)">For typing and voice. Hermes handles sign-in on this PC. Account limits apply and usage may cost extra.</small></div>
      <span class="cxState ${connected?"on":""}">${connected?"Connected":"Not connected"}</span></div>
    <div class="cxBtns"><button class="btn gold" data-claude-setup>Manage in Hermes</button>
      <button class="btn" data-claude-refresh>Refresh</button></div>
    <p class="ckNote" role="status" aria-live="polite" data-claude-status></p></div>`;
}
function cxWireClaude(root,refresh) {
  const card=root.querySelector("[data-claude-card]"), button=card.querySelector("[data-claude-setup]");
  const status=card.querySelector("[data-claude-status]");
  card.querySelector("[data-claude-refresh]").onclick=refresh;
  button.onclick=async()=>{
    button.disabled=true;
    try{
      if(!await MS.confirm("Open a separate Hermes terminal on this PC to manage Claude? Sign in there. Account limits apply and usage may cost extra."))return;
      status.textContent="Opening Hermes…";
      const result=await MS.api("POST","/api/connections/open-setup",{screen:"hermes-anthropic"});
      status.textContent=result.ok?"Complete sign-in in the Hermes terminal on this PC, then return here and select Refresh.":
        result.data?.message||result.message||"Could not open Hermes. Try again from this PC.";
    } finally {button.disabled=false;}
  };
}
function cxRender() {
  const root=$("cx");
  if (!root || root.dataset.dirty || root.querySelector("[data-claude-setup]:disabled")) return;
  const models=CX.models||{}, subs=cxSubs();
  if (!subs.length) {
    root.innerHTML=`<div class="cxCard"><p class="ckNote">${esc(CX.message||"Could not load models. Open the Windows launcher to sign in, then refresh.")}</p></div>`;
    return;
  }
  const options = (kind,sel) => cxOpts(subs.filter(s=>kind!=="extract"||!cxInteractiveOnly(s.provider))
    .map(s=>[s.provider,s.label]),sel,kind==="voice"?`<option value="" ${sel?"":"selected"}>Same as typing</option>`:"");
  const rows=[["typing","T","Typing"],["voice","V","Voice"],["extract","X","Background filing"]];
  root.innerHTML=`<div class="cxCard"><div class="cxTop"><div><b>AI models</b><small>Available on this PC · ${subs.map(s=>esc(s.label)).join(" · ")}</small></div></div>
    ${rows.map(([kind,k,title])=>{
      const pick=models[kind]||{};
      const p=pick.provider||"";
      return `<div class="cxRow"><label for="cx${k}P">${title}</label>
        <select id="cx${k}P" aria-label="${title} provider">${options(kind,p)}</select>
        <select id="cx${k}M" aria-label="${title} model" ${p?"":"disabled"}>${p?cxModelOpts(p,pick.model):"<option>—</option>"}</select></div>`;
    }).join("")}
    <p class="ckNote">Local models run on this computer. Cloud models receive your prompts and relevant context. For background filing, that can include private notes. ChatGPT subscriptions and Claude via Hermes are for typing and voice only.</p>
    <div class="cxBtns"><button class="btn gold" id="cxSaveM">Save models</button>
      <a class="btn" href="#/settings/providers">Manage providers</a><button class="btn" id="cxReload">Reload</button>
      <span class="cxMsg" role="status" id="cxMsgM"></span></div></div>
    <div class="cxCard"><div class="cxTop"><div><b>ChatGPT subscription</b><small>Choose ChatGPT or Codex Subscription in Hermes. Return and refresh to see eligible models.</small></div></div>
      <div class="cxBtns"><a class="btn gold" href="/_hermes?path=/env#section-oauth" target="_blank" rel="noopener">${subs.some(s=>s.provider==="openai-codex")?"Manage ChatGPT":"Sign in with ChatGPT"} ↗</a></div></div>
    ${cxClaudeCard(subs.some(s=>s.provider==="hermes-anthropic"))}
    <div class="cxCard"><div class="cxTop"><div><b>Spoken replies and recognition</b>
      <small>Windows speech and Whisper work locally. You can also set up ElevenLabs or Soniox.</small></div></div>
      <div class="cxBtns"><a class="btn" href="#/settings/app">Speech settings</a><a class="btn" href="#/settings/keys">API keys</a></div></div>
    <div class="cxCard"><div class="cxTop"><div><b>Accounts and channels</b>
      <small>Use the local calendar on this PC. Manage channels and external services in Hermes.</small></div></div>
      <div class="cxBtns"><a class="btn" href="#/calendar">Calendar</a><a class="btn" href="/_hermes?path=/channels" target="_blank" rel="noopener">Channels ↗</a></div></div>`;
  const msg=$("cxMsgM"), save=$("cxSaveM");
  const dirty=()=>{root.dataset.dirty="1";msg.className="cxMsg";msg.textContent="Unsaved changes";};
  for(const [,k] of rows){
    const p=$("cx"+k+"P"),m=$("cx"+k+"M");
    p.onchange=()=>{dirty();m.disabled=!p.value;m.innerHTML=p.value?cxModelOpts(p.value,""):"<option>—</option>";};
    m.onchange=dirty;
  }
  $("cxReload").onclick=async()=>{
    if(root.dataset.dirty&&!await MS.confirm("Discard your unsaved selections?"))return;
    delete root.dataset.dirty; cxLoad(true); loadModes(true);
  };
  cxWireClaude(root,$("cxReload").onclick);
  save.onclick=async()=>{
    const selections={};
    for(const [kind,k] of rows) {
      const provider=$("cx"+k+"P").value;
      const model=provider?$("cx"+k+"M").value:"";
      const old=models[kind]||{};
      if(provider!==(old.provider||"") || model!==(old.model||""))selections[kind]={provider,model};
    }
    const cloud=Object.values(selections).some(s=>s.provider&&s.provider!=="local");
    if(cloud&&!await MS.confirm("Use cloud models for these selections? Their providers will receive your messages and related context. Account limits and fees may apply."))return;
    if(!Object.keys(selections).length){msg.textContent="Already saved."; delete root.dataset.dirty;return;}
    save.disabled=true;msg.textContent="Saving…";
    const result=await cxPost("/api/connections/models",selections);
    save.disabled=false;msg.className="cxMsg "+(result.ok?"ok":"bad");msg.textContent=result.ok?"Saved. Your next request will use these models.":(result.message||"Could not save.");
    if(result.ok){ Object.assign(models,selections);delete root.dataset.dirty;loadModes(true); }
  };
}
"""


_HERMES_TAB = r"""
      async function hermesTab(){
        pg.body.innerHTML=`<div class="cx"><div class="cxCard"><div class="cxTop"><div><b>Hermes on this PC</b>
          <small>Manage the Monosapien profile, advanced tools, accounts and channels.</small></div></div>
          <div class="cxBtns"><a class="btn gold" href="/_hermes" target="_blank" rel="noopener">Open Hermes dashboard ↗</a></div></div>
          <div class="cxCard"><div class="cxTop"><div><b>AI and connections</b><small>Use the same settings in this HUD and the cockpit.</small></div></div>
          <div class="cxBtns"><a class="btn" href="#/settings/connections">Models</a><a class="btn" href="#/settings/providers">Providers</a>
          <a class="btn" href="#/settings/keys">API keys</a><a class="btn" href="#/settings/app">App settings</a></div></div>
          <div class="cxCard" id="winApprovals"><p class="ckNote">Checking approval preferences…</p></div>
          <div class="cxCard"><div class="cxTop"><div><b>Activity and tools</b></div></div>
          <div class="cxBtns"><a class="btn" href="#/chat/main">Conversations</a><a class="btn" href="#/automations">Schedules</a>
          <a class="btn" href="#/plugins/skills">Skills</a><a class="btn" href="#/plugins/mcp">MCP servers</a>
          <a class="btn" href="#/settings/usage">Usage</a><a class="btn" href="#/settings/system">System</a></div></div></div>`;
        const box=pg.body.querySelector("#winApprovals"), result=await MS.api("GET","/api/settings/approvals");
        if(!result.ok){box.textContent=result.message;return;}
        const labels={manual:"Ask me before risky commands",smart:"Ask a reviewer first",off:"Run without asking me"};
        box.innerHTML=`<div class="cxTop"><div><b>Command approvals</b><small>This applies across the Hermes profile.</small></div></div>
          <div class="knBar"><select class="pgSearch" aria-label="Command approvals">${result.data.modes.map(m=>`<option value="${esc(m)}" ${m===result.data.mode?"selected":""}>${esc(labels[m])}</option>`).join("")}</select>
          <button class="btn gold">Save</button></div>`;
        box.querySelector("button").onclick=async()=>{
          const mode=box.querySelector("select").value;
          if(mode===result.data.mode)return;
          if(!await MS.confirm(mode==="off"?"Allow Hermes to run risky commands without asking for permission?":"Change how Hermes approves risky commands?"))return;
          const res=await MS.api("PUT","/api/settings/approvals",{mode});
          if(res.ok)result.data.mode=res.data.mode;
          MS.toast(res.ok?"Approval preference saved.":res.message,!res.ok);
        };
      }
"""


_ACCOUNTS = r"""
          <div class="cxCard"><div class="cxTop"><div><b>ChatGPT subscription</b><br><small style="color:var(--dim)">Choose ChatGPT or Codex Subscription in Hermes. Return and refresh to see eligible models.</small></div>
            <span class="cxState ${d.chatgpt_connected?"on":""}">${d.chatgpt_connected?"Connected":"Not connected"}</span></div>
            <div class="cxBtns"><a class="btn gold" href="/_hermes?path=/env#section-oauth" target="_blank" rel="noopener">${d.chatgpt_connected?"Manage ChatGPT":"Sign in with ChatGPT"} ↗</a>
            <button class="btn" id="refreshOAuth">Refresh</button></div></div>
          ${cxClaudeCard(!!d.hermes_anthropic_connected)}
          <p class="ckNote">Cloud providers receive your requests and relevant context. Fallbacks run only when a cloud API request fails.</p>
          <div class="ppGroup" style="margin-top:14px">API keys</div>
          <p class="ckNote">Anthropic API keys use Claude Console billing. Eligible Max, Ultra and Team accounts can <a href="https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans" target="_blank" rel="noopener noreferrer">claim API credits for a linked Console organization</a>.</p>
"""


def _between(text, start, end, replacement):
    a = text.index(start)
    b = text.index(end, a + len(start))
    return text[:a] + replacement + text[b:]


def _classic_index(text):
    text = _between(text, "function cxRemoteCard(){", "window.openConnections=openConnections;", _CONNECT)
    text = text.replace("Typing · HUD and Telegram", "Typing")
    text = text.replace('closeModeMenu(); openPlugins("connections");', 'closeModeMenu(); MS.go("/settings/connections");')
    text = text.replace('More models and subscriptions…', 'Models and providers…')
    text = text.replace("</head>", """<style>
      #cx .cxRow{grid-template-columns:minmax(105px,1fr) minmax(120px,1.7fr) minmax(120px,2.5fr)}
      #cx .cxRow select{min-width:0;width:100%;text-overflow:ellipsis}
      #cx a.btn,.cx a.btn{display:inline-flex;align-items:center;text-decoration:none;justify-content:center}
      .cx .cxBtns{flex-wrap:wrap}.cx .ckNote{line-height:1.5}.cx .cxTop>div{min-width:0;overflow-wrap:anywhere}
      @media(max-width:640px){#cx .cxRow{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}
      #cx .cxRow label{grid-column:1/-1}#modeMenu{max-width:calc(100vw - 16px)}}
    </style></head>""", 1)
    text = text.replace('$("modeLabel").textContent="Switching…";',
                        'if(pick.provider&&pick.provider!=="local"&&!await MS.confirm("Use this cloud model? Your messages and relevant context will be sent to its provider. Account limits and fees may apply."))return; $("modeLabel").textContent="Switching…";')
    text = text.replace('data-id="${esc(r.id)}" title=', 'data-id="${esc(r.id)}" ${PP.tab==="skills"?"":"disabled"} title=')
    text = text.replace('${esc(PP_HELP[PP.tab])}', '${esc(PP_HELP[PP.tab])} ${PP.tab==="skills"?"":`<a href="/_hermes" target="_blank" rel="noopener">Manage in Hermes ↗</a>`}')
    return text


def _classic_settings(text):
    text = _between(text, "function hermesTab()", "/* Monosapiens's own settings", _HERMES_TAB)
    text = text.replace('const input = s.type === "bool"', '''if(s.readonly)return `<div class="cxCard"><b>${esc(s.label)}</b><p class="ckNote">${esc(s.help)}</p><small>${esc(s.value??"")}</small></div>`;
          const input = s.type === "bool"''')
    text = text.replace('if (key === "notify.desktop"', '''if(((key==="voice.provider"&&value==="elevenlabs")||(key==="stt.provider"&&value==="soniox"))&&!await MS.confirm(key==="stt.provider"?"Send microphone audio to Soniox for recognition?":"Send the text of spoken replies to ElevenLabs?"))return;
          if (key === "notify.desktop"''')
    text = text.replace('const card = p => {', '''const card = p => {
          if (p.local || p.id==="local") return `<div class="cxCard"><b>${esc(p.name)}</b><p class="ckNote">Runs on this PC. No API key needed.</p></div>`;
          if(cxInteractiveOnly(p.id)) return "";''')
    text = text.replace("Your accounts</div>", "Your accounts</div>" + _ACCOUNTS)
    text = text.replace("No accounts yet. Add one below.", "No API keys connected yet. Choose a provider below.")
    text = text.replace('const signed = Object.keys(acc)', '''const cx=await MS.api("GET","/api/connections");
        const fallbackOptions=(cx.data?.models?.subscriptions||[]).filter(x=>!cxInteractiveOnly(x.provider));
        const signed = Object.keys(acc).filter(id=>!cxInteractiveOnly(id))''')
    text = _between(text, '<div class="knBar" style="margin-top:8px"><select class="pgSearch" style="margin:0;flex:1" id="fbP"',
                    '<div class="ppGroup" style="margin-top:14px">Add a provider', '''
          <div class="knBar" style="margin-top:8px"><select class="pgSearch" style="margin:0;flex:1" id="fbP" aria-label="Fallback provider">
            ${fallbackOptions.map(s=>`<option value="${esc(s.provider)}">${esc(s.label)}</option>`).join("")}</select>
            <select class="pgSearch" style="margin:0;flex:2" id="fbM" aria-label="Fallback model"></select>
            <button class="btn" id="fbAdd" ${fallbackOptions.length?"":"disabled"}>Add fallback</button></div></div>
          ''')
    text = text.replace('const add = pg.body.querySelector("#fbAdd");', '''const provider=pg.body.querySelector("#fbP"), model=pg.body.querySelector("#fbM");
        provider.onchange=()=>{const group=fallbackOptions.find(s=>s.provider===provider.value);
          model.innerHTML=(group?.models||[]).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");};
        provider.onchange();
        const add = pg.body.querySelector("#fbAdd");''')
    text = text.replace('const save = async chain => {', '''pg.body.querySelector("#refreshOAuth").onclick=()=>{loadModes(true);providersTab(filter);};
        cxWireClaude(pg.body,pg.body.querySelector("#refreshOAuth").onclick);
        const save = async chain => { if(chain.length&&!await MS.confirm("Save this fallback order? A cloud fallback can receive your request and context if another cloud model fails."))return;''')
    text = text.replace('<button class="mPill" data-rm="${esc(pid)}/${esc(a.id)}">Remove</button>',
                        '''${a.id && pid!=="local" && !cxInteractiveOnly(pid)?`<button class="mPill" data-rm="${esc(pid)}/${esc(a.id)}">Remove</button>`:""}''')
    text = text.replace("Keys for extra services. They're saved on this Mac only and never shown again. Your Claude and ChatGPT sign-ins don't need keys.",
                        "Service keys are protected by Windows and never displayed. Manage subscriptions under AI providers.")
    text = text.replace('data-save="${esc(k.name)}">Save</button>', '''data-save="${esc(k.name)}">Save</button>${k.set?`<button class="btn" data-clear="${esc(k.name)}">Remove</button>`:""}''')
    text = text.replace('pg.body.querySelectorAll("[data-save]").forEach', '''pg.body.querySelectorAll("[data-clear]").forEach(b=>b.onclick=async()=>{
          if(!await MS.confirm("Remove this service key from this PC?"))return;
          const res=await MS.api("PUT","/api/settings/keys",{name:b.dataset.clear,value:""});
          MS.toast(res.ok?res.data.message:res.message,!res.ok);if(res.ok)keysTab();
        });
        pg.body.querySelectorAll("[data-save]").forEach''')
    text = text.replace('["Telegram", S.telegram.connected, S.telegram.connected ? "Bot connected" : "Not connected"], ', '')
    text = _between(text, '["mic", "Voice",', '["mic", "Speech",',
                    '''["mic","Voice", c.voice?.provider==="elevenlabs"?"ElevenLabs":"Windows","Spoken replies","app",true],
      ''')
    text = _between(text, '["mail", "Google"', '["tool", "API keys"',
                    '''["send","Channels","Hermes","External accounts","hermes",false],
      ''')
    text = _between(text, '<div class="stBtns">', '<div class="mRow" data-go="/settings/system"', '')
    text = _between(text, '<div class="loSave" style="justify-content:flex-start">', '<div class="ppGroup" style="margin-top:16px">Updates',
                    '''<p class="ckNote">${esc(s.message)}</p>''')
    text = _between(text, 'const m = u.data.monosapiens', 'async function restart(what)', '''
        box.innerHTML=`<b>Monosapien ${esc(u.data.monosapiens.commit)}</b> · Hermes ${esc(u.data.hermes.installed)}
          <p class="ckNote">${esc(u.data.message)}</p>`;
      }

      ''')
    return text.replace("this Mac", "this PC").replace("Monosapiens", "Monosapien")


def _classic_plugins(text):
    text = _between(text, "const { nous, connectors }", "PP_EXTRA.hub = body", '''
    body.innerHTML=`<div class="cxCard"><p class="ckNote">${esc(r.data.message)}</p>
      <a class="btn gold" href="/_hermes?path=/env" target="_blank" rel="noopener">Manage in Hermes ↗</a></div>
      ${r.data.connectors.filter(c=>nice(c.id).toLowerCase().includes((PP.q||"").toLowerCase())).map(c=>`<div class="cxCard"><b>${esc(nice(c.id))}</b> · ${c.connected?"Connected":"Not connected"}</div>`).join("")}`;
  };
  ''')
    text = _between(text, 'Skills teach Monosapiens', '</p></div>`;', 'Search installed skills on this PC. <a href="/_hermes?path=/skills" target="_blank" rel="noopener">Browse the catalogue in Hermes ↗</a>')
    text = _between(text, '<button class="btn gold" data-id="${esc(x.id)}"', '};\n    body.querySelector("#hubGo")',
                    '''</div>`).join("")}</div>` : `<p class="ckNote">No skills found.</p>`;
    ''')
    text = _between(text, 'MCP servers plug', '/* Overview, laid out', '''
      Manage tool connections in <a href="/_hermes?path=/mcp" target="_blank" rel="noopener">Hermes ↗</a>.</p>
      ${rows.map(x=>`<div class="cxCard"><b>${esc(x.name)}</b><p class="ckNote">${esc(x.target)} · ${x.enabled?"On":"Off"}</p></div>`).join("") || "No MCP servers yet."}`;
  };
  ''')
    return text


def _classic(router, hud):
    from starlette.responses import HTMLResponse, Response

    index = _classic_index((hud / "index.html").read_text(encoding="utf-8"))
    scripts = {name: adapt((hud / "pages" / name).read_text(encoding="utf-8"))
               for name, adapt in (("settings.js", _classic_settings), ("plugins.js", _classic_plugins))}
    headers = {"Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer"}

    @router.get("/hud/")
    @router.get("/hud/index.html")
    async def classic():
        return HTMLResponse(index, headers=headers)

    @router.get("/hud/pages/settings.js")
    async def settings_page():
        return Response(scripts["settings.js"], media_type="text/javascript", headers=headers)

    @router.get("/hud/pages/plugins.js")
    async def plugins_page():
        return Response(scripts["plugins.js"], media_type="text/javascript", headers=headers)


