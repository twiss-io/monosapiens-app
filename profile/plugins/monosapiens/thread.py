"""One conversation across the HUD, voice and Telegram.

Hermes gives every place its own session and won't let one place write into another's (a Telegram
chat is owned by Telegram). So each finished exchange is appended to one shared file, and before
Monosapiens answers anywhere, the exchanges that happened in the *other* places are handed to it as
context (the plugin's pre_llm_call hook). The HUD shows the same file, and copies desk turns to
Telegram, so both screens read as one thread.

File: ~/.monosapiens/chat/thread.jsonl, one JSON object per line:
  {"ts", "via": "hud"|"voice"|"telegram", "session", "user", "assistant"}
Used by the Hermes plugin and by the voice server (which loads this file directly).
"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

THREAD = Path(os.path.expanduser(os.environ.get("MS_THREAD_FILE", "~/.monosapiens/chat/thread.jsonl")))
PLACES = {"hud": "the HUD (typed)", "voice": "the HUD (spoken)", "telegram": "Telegram"}
WINDOW = 2 * 86400      # only the last two days count as "this conversation"
KEEP = 10               # at most this many exchanges are handed over
CLIP = 300              # characters per message in the hand-over


def append(path: Path, via: str, session: str, user: str, assistant: str, ts: float | None = None,
           turn: str = "") -> None:
    """Add an exchange. A row with a *turn* id and no reply yet is "pending": written when a phone
    message arrives, then replaced by the answered row with the same turn id."""
    path.parent.mkdir(parents=True, exist_ok=True)
    row = {"ts": ts if ts is not None else time.time(), "via": via, "session": session or "",
           "user": str(user or ""), "assistant": str(assistant or "")}
    if turn:
        row["turn"] = turn
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)   # private: it's your chat
    with os.fdopen(fd, "a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def read(path: Path, after: float = 0.0) -> list[dict]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    rows = []
    for line in lines:
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if isinstance(row, dict):
            rows.append(row)
    # A pending row and its answer are one exchange: keep its place, take the latest version.
    seen: dict[str, int] = {}
    out: list[dict] = []
    for row in rows:
        t = row.get("turn")
        if t and t in seen:
            out[seen[t]] = row
            continue
        if t:
            seen[t] = len(out)
        out.append(row)
    return [r for r in out if float(r.get("ts", 0)) > after]


def _clip(text: str) -> str:
    text = " ".join(str(text).split())
    return text if len(text) <= CLIP else text[: CLIP - 1] + "…"


def context_for(session: str, rows: list[dict], now: float | None = None) -> str:
    """What was said elsewhere lately, for a turn in *session*. "" when there's nothing new."""
    now = now if now is not None else time.time()
    others = [r for r in rows if r.get("session") != session and r.get("assistant")
              and now - float(r.get("ts", 0)) <= WINDOW]
    if not others:
        return ""
    lines = ["[Same conversation, other places: the person also talked to you here recently. "
             "Treat it as part of this chat; don't repeat it back unless asked.]"]
    for r in others[-KEEP:]:
        when = time.strftime("%H:%M", time.localtime(float(r["ts"])))
        lines.append(f"- {when} via {PLACES.get(r.get('via'), r.get('via'))}: "
                     f"they said \"{_clip(r.get('user', ''))}\"; you replied \"{_clip(r.get('assistant', ''))}\"")
    return "\n".join(lines)


def mirror_text(via: str, user: str, assistant: str) -> str:
    """How a desk exchange appears in Telegram."""
    head = "🎙 Said to the HUD" if via == "voice" else "🖥 From the HUD"
    return f"{head}\nYou: {user}\n\n{assistant}"
