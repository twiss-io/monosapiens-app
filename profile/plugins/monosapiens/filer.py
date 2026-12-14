"""The filer: after every message from the person (HUD, voice, Telegram), run the extractor and write what it returns.

Filing is no longer the chat model's job mid-conversation. pre_llm_call starts `start()` in a background thread with
the person's message and the question they were answering; the reply isn't slowed down. The thread:
  1. runs extract.extract() through Hermes's own model client (call_llm, the person's sign-in);
  2. writes every entry through entities.upsert (schema-checked; never anything they asked to forget), people and
     orgs first so links resolve; a field that's refused is dropped and the rest is kept;
  3. puts notes on the person's page (or the pillar's notes.md), and an onboarding answer on its A: line;
  4. records what it filed and what it needs to ask in .system/filer.json; the next turn's context carries them, so
     Monosapiens can say what it filed and ask the questions.
Everything is logged to .system/log.md and earns one capture event in the XP ledger.
"""
from __future__ import annotations

import contextvars
import json
import logging
import re
import threading
import time
from datetime import date
from pathlib import Path

import entities
import extract
import forget as fg
import life
import wiki

log = logging.getLogger(__name__)
_LOCK = threading.Lock()
LAST_ASKED: dict[str, str] = {}          # session → the assistant's last message (the question being answered)
ORDER = ["org", "person", "value", "role", "goal", "habit", "skill", "chapter"]   # targets of links first


def _state(v: Path) -> Path:
    return v / ".system" / "filer.json"


def _model() -> tuple[str | None, str | None]:
    """The filing model: prefs `filer_model` (provider:model), else the profile's own model."""
    try:
        prefs = json.loads((Path(__file__).resolve().parents[2] / "monosapiens-prefs.json").read_text())
        pm = str(prefs.get("filer_model") or "")
        if ":" in pm:
            prov, mod = pm.split(":", 1)
            return prov or None, mod or None
    except (OSError, ValueError):
        pass
    try:                                                   # Claude: Sonnet files as well as Opus at a fraction of the use
        cfg = (Path(__file__).resolve().parents[2] / "config.yaml").read_text()
        if re.search(r"^\s+provider:\s*anthropic\s*$", cfg, re.M):
            return "anthropic", "claude-sonnet-5-5"
    except OSError:
        pass
    return None, None


def _call(msgs: list, tool: dict) -> dict:
    from agent.auxiliary_client import call_llm          # Hermes's client: the person's sign-in, retries, fallbacks
    prov, mod = _model()
    r = call_llm(task="monosapiens_extract", provider=prov, model=mod, messages=msgs, tools=[tool], max_tokens=4000,
                 temperature=0)
    return extract.tool_args(r)


def _onboarding_question(v: Path, asked: str) -> tuple[Path, int, str, str] | None:
    """The unanswered onboarding question the assistant just asked: (file, index, question, creates)."""
    if not asked:
        return None
    have = set(re.findall(r"[a-z0-9]{4,}", asked.lower()))
    best, score = None, 0.0
    for f in sorted((v / life.PILLARS_DIR).glob("[0-9][0-9]-*/onboarding.md")):
        text = f.read_text(encoding="utf-8")
        for i, m in enumerate(re.finditer(r"^- Q: (.*)\n\s+A:(.*)$", text, re.M)):
            w = set(re.findall(r"[a-z0-9]{4,}", m.group(1).lower()))
            s = len(w & have) / max(1, len(w))
            if s > score and not m.group(2).strip():
                tail = text[m.end():].split("\n- Q:")[0]
                c = re.search(r"^\s+Creates:\s*(.*)$", tail, re.M)
                best, score = (f, i, m.group(1), c.group(1).strip() if c else ""), s
    return best if score >= 0.7 else None


def _answer(f: Path, i: int, said: str) -> None:
    lines, n = f.read_text(encoding="utf-8").split("\n"), -1
    for k, line in enumerate(lines):
        if line.startswith("- Q: "):
            n += 1
        elif n == i and re.match(r"^\s+A:", line):
            lines[k] = "  A: " + " ".join(said.split())
            break
    f.write_text("\n".join(lines), encoding="utf-8")


def _note(v: Path, idx, note: dict, today: str) -> str:
    line = f"- {today}: {note['text']}"
    for name in note.get("people") or []:
        p = idx.find(name, "person")
        if p:
            path = v / p["path"]
            path.write_text(path.read_text(encoding="utf-8").rstrip("\n") + "\n" + line + "\n", encoding="utf-8")
            return p["name"]
    pid = (note.get("pillars") or ["inbox"])[0]
    folder = next(iter((v / life.PILLARS_DIR).glob(f"{pid}-*")), None) if pid != "inbox" else None
    path = (folder / "notes.md") if folder else (v / "inbox" / "notes.md")
    path.parent.mkdir(parents=True, exist_ok=True)
    head = "" if path.exists() else f"# Notes\n\nThings you said that don't fit an entry, by day.\n\n"
    path.write_text((path.read_text(encoding="utf-8") if path.exists() else head).rstrip("\n") + "\n" + line + "\n",
                    encoding="utf-8")
    return path.parent.name


def apply(v: Path, result: dict, *, said: str, today: date | None = None, onboarding=None) -> dict:
    """Write an extractor result. Returns what was filed (for the next turn and the log)."""
    today = today or date.today()
    src = [f"[[raw/chat/{today.isoformat()}]]"]
    filed, skipped = [], []
    entries = sorted(result.get("entries") or [], key=lambda e: ORDER.index(e["type"]) if e["type"] in ORDER else 99)
    todo = []
    for e in entries:
        fields = {**(e.get("fields") or {}), "sources": src}
        if e.get("domains"):
            fields["domains"] = e["domains"]
        if fg.blocked(v, e["type"], e["name"], fields):
            skipped.append(f"{e['type']} {e['name']} (forgotten)")
        else:
            todo.append((e, fields))

    def write(e, fields) -> str | None:
        """Upsert; None when filed, else the refusal."""
        try:
            r = entities.upsert(v, e["type"], e["name"], fields, source=e.get("source", "you"), today=today)
        except entities.EntityError as err:
            return str(err)
        ctx = entities.Index(v).context(r["id"], r["type"]) or {}
        filed.append({"type": r["type"], "id": r["id"], "name": e["name"], "created": r["created"],
                      "pillars": sorted(p["id"] for p in ctx.get("pillars", [])), "guess": e.get("source") == "ai"})
        return None

    # Passes: an entry that links to something filed later in the same message succeeds on the next pass.
    while todo:
        failed = [(e, f, err) for e, f in todo if (err := write(e, f))]
        if len(failed) == len(todo):
            break
        todo = [(e, f) for e, f, _ in failed]
    else:
        failed = []
    # Last resort: keep the entry, drop only what was refused (a link to nothing, a bad value).
    for e, fields, err in failed:
        for _ in range(4):
            name = re.search(r"'([^']+)'", err)
            bad = next((k for k, val in fields.items() if k not in ("sources", "domains") and name and
                        name.group(1).lower() in json.dumps(val, ensure_ascii=False).lower()), None) \
                or next((k for k in fields if k in err), None)
            if not bad:
                skipped.append(f"{e['type']} {e['name']} ({err})")
                break
            fields.pop(bad)
            err = write(e, fields)
            if not err:
                break
    notes = []
    if result.get("notes"):
        idx = entities.Index(v)
        for n in result["notes"]:
            notes.append({"text": n["text"], "where": _note(v, idx, n, today.isoformat())})
    if onboarding:
        _answer(onboarding[0], onboarding[1], said)
    return {"filed": filed, "notes": notes, "questions": result.get("questions") or [], "skipped": skipped,
            "answered": onboarding[2] if onboarding else ""}


def run(session_id: str, said: str, asked: str = "") -> dict | None:
    """Extract and file one message. Safe to call from a thread; never raises."""
    try:
        v = life.vault_path()
        ob = _onboarding_question(v, asked)
        known = [f"{e['type']}: {e['name']}" for e in entities.Index(v).entities][:300]
        result = extract.extract(_call, entities.load_schema(), said=said, asked=asked,
                                 creates=ob[3] if ob else "", known=known)
        with _LOCK:
            out = apply(v, result, said=said, onboarding=ob)
            if out["filed"] or out["notes"] or out["answered"]:
                pillars = sorted({p for f in out["filed"] for p in f["pillars"]} |
                                 {n["where"][:2] for n in out["notes"] if n["where"][:2].isdigit()})
                wiki.log(v, "filed", "; ".join([f"{'created' if f['created'] else 'updated'} {f['type']} [[{f['id']}]]"
                                                 for f in out["filed"]] + [f"note → {n['where']}" for n in out["notes"]]))
                if pillars:
                    try:
                        life.log_event("capture", pillars, "Filed: " + ", ".join(f["name"] for f in out["filed"])[:120])
                    except ValueError:
                        pass
            st = _state(v)
            st.parent.mkdir(parents=True, exist_ok=True)
            data = json.loads(st.read_text()) if st.exists() else {}
            data[session_id] = {**out, "at": time.time(), "said": said[:200]}
            st.write_text(json.dumps(data, ensure_ascii=False))
        return out
    except Exception:
        log.warning("monosapiens: filing failed", exc_info=True)
        return None


def start(session_id: str, said: str) -> None:
    said = (said or "").strip()
    if len(said) < 2:
        return
    asked = LAST_ASKED.get(session_id, "")
    # Carry this turn's context (the gateway's per-profile secret scope lives in context variables) into the thread,
    # so the model call reads this profile's own sign-in.
    ctx = contextvars.copy_context()
    threading.Thread(target=ctx.run, args=(run, session_id, said, asked), daemon=True, name="monosapiens-filer").start()


def last_filed(session_id: str) -> str:
    """One line for the next turn: what was filed from the previous message, and what to ask."""
    try:
        st = _state(life.vault_path())
        data = json.loads(st.read_text()) if st.exists() else {}
    except (OSError, ValueError):
        return ""
    d = data.pop(session_id, None)
    if not d or time.time() - d.get("at", 0) > 3600:
        return ""
    try:
        st.write_text(json.dumps(data, ensure_ascii=False))
    except OSError:
        pass
    parts = []
    if d.get("filed"):
        parts.append("Filed from their last message: " + "; ".join(
            f"{f['type']} {f['name']} ({', '.join(f['pillars'])}){' [guess, ask to confirm]' if f.get('guess') else ''}"
            for f in d["filed"]) + ".")
    if d.get("notes"):
        parts.append("Noted: " + "; ".join(f"{n['text']} → {n['where']}" for n in d["notes"]) + ".")
    if d.get("answered"):
        parts.append(f"Onboarding answer saved for: {d['answered']}")
    if d.get("questions"):
        parts.append("Still needed (ask, with choices where they fit): " + " ".join(d["questions"]))
    return "[Filing] " + " ".join(parts) if parts else ""
