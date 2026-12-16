"""The HUD's Connections page: AI models, ElevenLabs voice, Google and Telegram.

Everything still goes through Hermes and the install/ helpers; this module only reads status and
makes small file edits. Secret values (API keys, bot tokens) are written but never returned.
Sign-ins that need a browser or a QR code (a new AI subscription, Google, Telegram) open the
Monosapiens Setup app on the matching screen.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path

SCREENS = ("models", "google", "telegram")


# ---- pure helpers (tested) ----

_SAFE = re.compile(r"[A-Za-z0-9._:/\-]{1,200}")


def safe_value(v: str) -> bool:
    """Keys, voice IDs, provider and model names: one token, no spaces, quotes or line breaks."""
    return bool(v) and bool(_SAFE.fullmatch(v))


def _no_breaks(*values: str) -> None:
    if any("\n" in v or "\r" in v for v in values):
        raise ValueError("line breaks are not allowed in settings values")


def env_get(text: str, key: str) -> str:
    m = re.search(rf"(?m)^{re.escape(key)}=(.*)$", text)
    return m.group(1).strip() if m else ""


def env_set(text: str, key: str, value: str) -> str:
    _no_breaks(key, value)
    line = f"{key}={value}"
    if re.search(rf"(?m)^{re.escape(key)}=", text):
        return re.sub(rf"(?m)^{re.escape(key)}=.*$", lambda _: line, text)
    return (text if not text or text.endswith("\n") else text + "\n") + line + "\n"


def voice_id(yaml_text: str) -> str:
    m = re.search(r"(?m)^  voice_id:\s*\"?([^\"\n]*)\"?\s*$", yaml_text)
    vid = m.group(1).strip() if m else ""
    return "" if vid.startswith("YOUR_") else vid


def set_voice_id(yaml_text: str, vid: str, name: str = "") -> str:
    _no_breaks(vid, name)
    name = name.replace('"', "'")
    yaml_text = re.sub(r"(?m)^  voice_id:.*$", lambda _: f"  voice_id: {vid}", yaml_text, count=1)
    if name:
        yaml_text = re.sub(r"(?m)^  voice_name:.*$", lambda _: f'  voice_name: "{name}"', yaml_text, count=1)
    return yaml_text


def mirror_on(yaml_text: str) -> bool:
    """chat.mirror_to_telegram: copy HUD/voice exchanges into Telegram. Off unless set."""
    m = re.search(r"(?m)^  mirror_to_telegram:\s*(\S+)", yaml_text)
    return bool(m) and m.group(1).lower() == "true"


def set_mirror(yaml_text: str, on: bool) -> str:
    line = f"  mirror_to_telegram: {'true' if on else 'false'}"
    if re.search(r"(?m)^  mirror_to_telegram:", yaml_text):
        return re.sub(r"(?m)^  mirror_to_telegram:.*$", line, yaml_text, count=1)
    if re.search(r"(?m)^chat:\s*$", yaml_text):
        return re.sub(r"(?m)^chat:\s*$", "chat:\n" + line, yaml_text, count=1)
    return (yaml_text if yaml_text.endswith("\n") else yaml_text + "\n") + "chat:\n" + line + "\n"


def main_title(yaml_text: str) -> str:
    m = re.search(r"(?m)^  main_title:\s*(.*?)\s*$", yaml_text)
    if not m or not m.group(1):
        return "Main"
    try:
        v = json.loads(m.group(1))             # written as a JSON string, which is also valid YAML
    except ValueError:
        v = m.group(1).strip('"')
    return str(v) if str(v).strip() else "Main"


def set_main_title(yaml_text: str, title: str) -> str:
    _no_breaks(title)
    line = "  main_title: " + json.dumps(title, ensure_ascii=False)
    if re.search(r"(?m)^  main_title:", yaml_text):
        return re.sub(r"(?m)^  main_title:.*$", lambda _: line, yaml_text, count=1)
    if re.search(r"(?m)^chat:\s*$", yaml_text):
        return re.sub(r"(?m)^chat:\s*$", lambda _: "chat:\n" + line, yaml_text, count=1)
    return (yaml_text if yaml_text.endswith("\n") else yaml_text + "\n") + "chat:\n" + line + "\n"


_SECRETS = [re.compile(r"\d{6,12}:[A-Za-z0-9_-]{25,}"),            # Telegram bot tokens
            re.compile(r"\b(sk|pk|xai|gsk|key)-[A-Za-z0-9_-]{16,}"),   # provider API keys
            re.compile(r"(?i)(bearer\s+)[^\s'\"]+")]


def redact(line: str) -> str:
    """Hide anything that looks like a token or key before it reaches the screen."""
    for pat in _SECRETS:
        line = pat.sub(lambda m: (m.group(1) if m.re.groups and m.group(1) and m.group(1).lower().startswith("bearer") else "") + "<secret>", line)
    return line


# Keys the Settings page can set. Values go in, only "set / not set" ever comes out.
KNOWN_KEYS = ["OPENROUTER_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "XAI_API_KEY",
              "EXA_API_KEY", "FIRECRAWL_API_KEY", "BROWSERBASE_API_KEY", "FAL_KEY", "ELEVENLABS_API_KEY",
              "SONIOX_API_KEY"]
SERVER_KEYS = {"ELEVENLABS_API_KEY", "SONIOX_API_KEY"}   # used by the voice server itself (server/.env), not by Hermes


def key_rows(env_text: str, names: list) -> list:
    return [{"name": n, "set": bool(env_get(env_text, n))} for n in names]


def write_allowed(origin, host: str, remote_hosts=()) -> bool:
    """A browser write must come from the HUD's own page: same host and port, or the HUD opened from another
    device through Tailscale (https://<this-mac>.<tailnet>.ts.net:8443, its dashboard proxy on :9444, which Tailscale forwards here, so the Host
    header can name this Mac instead) or through your own domain on Cloudflare (https://hud.example.com and hud-dash.example.com). Requests without an Origin (command line, the push-to-talk client) still
    need the HUD access code."""
    if origin is None:
        return True
    from urllib.parse import urlparse
    try:
        u = urlparse(origin)
        hn = (u.hostname or "").lower()
        if u.scheme == "https" and hn in {h.lower() for h in remote_hosts} and (
                u.port in (8443, 9444) if hn.endswith(".ts.net") else u.port in (None, 443)):   # Tailscale ports; your own domain (Cloudflare)
            return True
        return bool(host) and u.netloc.lower() == host.lower()
    except ValueError:
        return False


def ws_auth_ok(origin, cookie_token: str, query_token: str, token, allowed_hosts) -> bool:
    """Who may open the voice socket. Browsers: an allowed host plus the HUD code (cookie or ?token=).
    Native clients (push-to-talk, tests): the code as ?token=. A socket with no code would otherwise
    receive approval requests and could answer them, so every local process, the agent included,
    must present the code."""
    import hmac
    from urllib.parse import urlparse
    if origin:
        if (urlparse(origin).hostname or "").lower() not in allowed_hosts:
            return False
    if not token:
        return True
    return any(t and hmac.compare_digest(str(t), str(token)) for t in (cookie_token, query_token))


def person_write_allowed(origin, host: str, remote_hosts=()) -> bool:
    """Writes that stand for a person's decision (answering an approval) must come from the HUD page
    itself: a browser Origin on this host and port. Unlike write_allowed, a request with no Origin (a
    script holding the code) is refused."""
    return origin is not None and write_allowed(origin, host, remote_hosts)


def speech_ready(vid: str, has_key: bool) -> bool:
    """Spoken replies need an ElevenLabs key and a chosen voice (not the YOUR_… placeholder)."""
    return bool(has_key) and bool(vid) and not vid.startswith("YOUR_")


def telegram_connected(env_text: str) -> bool:
    return len(env_get(env_text, "TELEGRAM_BOT_TOKEN")) > 20


def setup_args(screen: str) -> list[str] | None:
    return ["--screen", screen] if screen in SCREENS else None


# ---- the Mac ----

HOME = Path.home()
PROFILE_ENV = HOME / ".hermes" / "profiles" / "monosapiens" / ".env"
SETUP_PATH_FILE = HOME / ".monosapiens" / "setup-app"     # the Setup app writes its own path here


def _read(p: Path) -> str:
    try:
        return p.read_text(encoding="utf-8")
    except OSError:
        return ""


def run_json(cmd: list[str], timeout: int = 60) -> dict:
    """Run an install/ helper and return its last JSON line ({} on any failure)."""
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout).stdout
        lines = [l for l in out.splitlines() if l.startswith("{")]
        return json.loads(lines[-1]) if lines else {}
    except (OSError, subprocess.SubprocessError, ValueError):
        return {}


def setup_app() -> str:
    path = _read(SETUP_PATH_FILE).strip()
    return path if path and Path(path).exists() else ""


def open_setup(screen: str) -> bool:
    args, app = setup_args(screen), setup_app()
    if not args or not app:
        return False
    # -n: a fresh window on that screen even if Setup is already open somewhere
    return subprocess.run(["/usr/bin/open", "-n", "-a", app, "--args", *args], timeout=15).returncode == 0


def update_notice(data) -> dict:
    """What Home shows from the last update check: is a new Monosapiens (or the Hermes it was tested with) waiting?
    Never for a code folder with local edits (a developer's checkout): update.sh would refuse it anyway."""
    m, h = (data or {}).get("monosapiens") or {}, (data or {}).get("hermes") or {}
    hermes_due = bool(h.get("installed") and h.get("tested") and h["installed"] != h["tested"])
    available = bool(data and data.get("ok")) and not m.get("dirty") and ((m.get("behind") or 0) > 0 or hermes_due)
    return {"ok": True, "available": available, "behind": m.get("behind") or 0,
            "version": m.get("latest") or h.get("tested") or ""}
