"""Monosapiens's own settings (server/config/server.yaml): the ones Hermes's dashboard can't show because they
belong to the voice server, the HUD and the vault. Every Hermes setting (models, keys, MCP, channels, skills,
plugins, config, cron…) is edited in Hermes's dashboard, which the HUD opens through its :9443 proxy.

Writes are line-based so the file keeps its comments and layout (a YAML dump would drop them). Only keys in
CATALOG can be read or written; security and network keys (the HUD code, Hermes's address, ports, certificates)
are deliberately not here.
"""
from __future__ import annotations

import json
import re

import yaml

STT_MODELS = ["tiny.en", "base.en", "small.en", "medium.en", "large-v3-turbo", "large-v3"]
# key, type, label, help, options, needs restart
CATALOG = [
    ("hermes.voice_provider", "text", "Voice: provider", "Provider for spoken replies (fast). Empty = the profile's own model.", None, False),
    ("hermes.voice_model", "text", "Voice: model", "e.g. claude-sonnet-5-5. Empty = the profile's own model.", None, False),
    ("hermes.voice_brief", "bool", "Voice: state summary", "Give each voice turn a one-line summary of your numbers so it answers without looking them up.", None, False),
    ("hermes.instructions", "longtext", "Voice: how to speak", "Instructions added to every spoken turn.", None, False),
    ("hermes.ack_after_seconds", "int", "Voice: say 'on it' after", "Seconds before a short spoken acknowledgement while the agent works. 0 = never.", None, False),
    ("hermes.timeout", "int", "Reply timeout (seconds)", "How long to wait for Hermes before giving up on a reply.", None, False),
    ("stt.model", "enum", "Speech recognition model", "Local Whisper model. Bigger is more accurate and slower.", STT_MODELS, True),
    ("stt.partials", "bool", "Live captions", "Show what you're saying while you speak.", None, False),
    ("stt.partial_interval", "float", "Live caption interval (seconds)", "How often captions refresh.", None, False),
    ("voice.model", "text", "ElevenLabs model", "e.g. eleven_flash_v2_5 (fastest) or eleven_multilingual_v2.", None, False),
    ("chat.mirror_to_telegram", "bool", "Copy HUD and voice chats to Telegram", "Shows desk conversations in your Telegram chat too.", None, False),
    ("usage.llm_cost_per_mtok_input", "float", "Cost estimate: input ($ per 1M tokens)", "For the Usage page. 0 = show tokens only.", None, False),
    ("usage.llm_cost_per_mtok_output", "float", "Cost estimate: output ($ per 1M tokens)", "For the Usage page.", None, False),
    ("security.extra_origin_hosts", "list", "Extra addresses allowed to open the HUD", "e.g. your Mac's LAN IP, if you open the HUD by IP from another device.", None, True),
    ("monosapiens.vault", "text", "Vault folder", "Where your life's files live. Change only if you moved the vault.", None, True),
    ("llm.model", "text", "Fallback model (when Hermes is down)", "Used only by the basic fallback path.", None, False),
    ("llm.max_tokens", "int", "Fallback reply length (tokens)", "Basic fallback path only.", None, False),
]
KEYS = {k: (t, opts) for k, t, _l, _h, opts, _r in CATALOG}


def _get(data: dict, key: str):
    cur = data
    for part in key.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


def read(yaml_text: str) -> list[dict]:
    data = yaml.safe_load(yaml_text) or {}
    return [{"key": k, "type": t, "label": l, "help": h, "options": o, "restart": r, "value": _get(data, k)}
            for k, t, l, h, o, r in CATALOG]


def coerce(key: str, value):
    """Check and convert a value for `key`; raises ValueError with a sentence for the person."""
    if key not in KEYS:
        raise ValueError("That setting can't be changed here.")
    t, opts = KEYS[key]
    if t == "bool":
        if isinstance(value, str):
            value = value.strip().lower() in ("true", "1", "yes", "on")
        return bool(value)
    if t in ("int", "float"):
        try:
            n = float(value)
        except (TypeError, ValueError):
            raise ValueError("That needs a number.")
        if n < 0 or n > 1_000_000:
            raise ValueError("That number is out of range.")
        return int(n) if t == "int" else n
    if t == "list":
        items = value if isinstance(value, list) else [x for x in re.split(r"[,\s]+", str(value or "")) if x]
        items = [str(x).strip() for x in items]
        if any(not re.fullmatch(r"[A-Za-z0-9.:-]{1,100}", x) for x in items):
            raise ValueError("Use host names or IP addresses, separated by commas.")
        return items
    s = str(value if value is not None else "")
    if t == "enum" and s not in (opts or []):
        raise ValueError(f"Choose one of: {', '.join(opts or [])}.")
    if t != "longtext" and ("\n" in s or "\r" in s):
        raise ValueError("Line breaks aren't allowed here.")
    if len(s) > 4000:
        raise ValueError("That's too long.")
    return s


def _scalar(value) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, list):
        return json.dumps(value)
    s = str(value)
    return json.dumps(s) if (s == "" or re.search(r"[:#\[\]{}&*!|>'\"%@`,]|^\s|\s$", s)) else s


def set_value(yaml_text: str, key: str, value) -> str:
    """Set section.key in place, keeping comments; adds the key (or section) when missing."""
    value = coerce(key, value)
    section, field = key.split(".", 1)
    lines = yaml_text.split("\n")
    sec = next((i for i, l in enumerate(lines) if re.match(rf"^{re.escape(section)}:\s*(#.*)?$", l)), None)
    if sec is None:
        lines += [f"{section}:"]
        sec = len(lines) - 1
    end = next((i for i in range(sec + 1, len(lines)) if lines[i] and not lines[i].startswith((" ", "#"))), len(lines))
    hit = next((i for i in range(sec + 1, end) if re.match(rf"^  {re.escape(field)}:", lines[i])), None)
    if isinstance(value, str) and "\n" in value or KEYS[key][0] == "longtext":
        block = [f"  {field}: |"] + [f"    {ln}" if ln else "" for ln in str(value).strip().split("\n")]
        if hit is None:
            lines[end:end] = block
        else:
            stop = next((i for i in range(hit + 1, end) if lines[i].strip() and not lines[i].startswith("    ")), end)
            lines[hit:stop] = block
    else:
        new = f"  {field}: {_scalar(value)}"
        if hit is None:
            lines.insert(end, new)
        else:
            comment = re.search(r"\s+#.*$", lines[hit]) if not lines[hit].rstrip().endswith((">", "|")) else None
            lines[hit] = new + (comment.group(0) if comment and "#" not in _scalar(value) else "")
    out = "\n".join(lines)
    back = _get(yaml.safe_load(out) or {}, key)
    if (back.strip() if isinstance(back, str) and KEYS[key][0] == "longtext" else back) != (value.strip() if isinstance(value, str) and KEYS[key][0] == "longtext" else value):
        # never write a file that doesn't read back as what was asked
        raise ValueError("Couldn't save that safely.")
    return out
