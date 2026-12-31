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
from datetime import date, timedelta
from pathlib import Path

import entities
import extract
import forget as fg
import life
import wiki

log = logging.getLogger(__name__)
_LOCK = threading.Lock()
_PENDING = {}
_TURN = contextvars.ContextVar("filing_token", default=None)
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
    r = call_llm(task="monosapiens_extract", provider=prov, model=mod, messages=msgs, tools=[tool], max_tokens=1800, timeout=75,
                 temperature=0)
    output = extract.tool_args(r)
    if not isinstance(output, dict) or not any(isinstance(output.get(k), list)
                                               for k in ("entries", "questions", "notes")):
        raise ValueError("No structured filing response")
    return output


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
            skipped.append(f"{e['name']} · {bad} needs review")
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


def _ground(result, said, today):
    """Prevent a guessed appointment or duration from reaching actual activity."""
    text = said.casefold()
    days = "monday tuesday wednesday thursday friday saturday sunday".split()
    weekdays = [i for i, day in enumerate(days) if re.search(r"\b"+day+r"\b", text)]
    entries = result.get("entries", [])
    contacts = [r for r in entries if r["type"]=="person" and r["source"]=="you"
                and r["name"].casefold() in text]
    if len(contacts)==1:
        contact = contacts[0]
        # Preserve actual words when a model invented a "value" for a promise
        # to the only named person. Ambiguous recipients stay unresolved.
        recipient = re.escape(contact["name"])+r"|her|him|them"
        promise = re.search(r"\bi promise(?:d)? to (send|give|show|bring|tell|email) ("+
                            recipient+r") ([^.!?\n]{1,200})", said, re.I)
        if promise and not re.search(r"\b(instead|except|unless|if|didn't|not)\b", text):
            contact["fields"].setdefault("promise",promise[1]+" "+promise[3].strip())
            entries[:] = [r for r in entries if not (r["type"]=="value" and
                          re.match(r"promise[ _-]to[ _-]",r["name"],re.I))]
    if entries:
        # Don't interrupt a save for optional details like a workout's price.
        result["questions"] = [q for q in result.get("questions",[]) if
            not (re.search(r"currency|cost",q,re.I)
                 and not re.search(r"\b(cost|paid|spent|bought|price|currency|dollars?|rent)\b|[$€£]",text))
            and not re.search(r"landlord|property management|who were your friends",q,re.I)]
    for entry in list(entries):
        f = entry["fields"]
        # Do not upgrade an introduction into a friendship or invent a deadline.
        if entry["type"]=="person" and f.get("circle")=="friend" and not re.search(r"\bfriends?\b",text):
            f.pop("circle")
        if entry["type"]=="goal" and f.get("horizon")=="year" and not re.search(r"\byear\b|\b20\d\d\b|12 months",text):
            f.pop("horizon")
        if entry["type"]=="event" and isinstance(f.get("with"),list):
            f["with"] = [x.get("name") if isinstance(x,dict) else x for x in f["with"]]
            f["with"] = [x for x in f["with"] if isinstance(x,str) and x.strip()]
        # Preserve the relationship when a certificate names a new skill.
        skill = f.get("skill")
        if entry["type"]=="credential" and isinstance(skill,str) and skill.strip() and skill.casefold() in text and not any(
            r["type"]=="skill" and r["name"].casefold()==skill.casefold() for r in entries):
            entries.append(dict(type="skill",name=skill,fields={},domains=[],source=entry["source"]))
        if entry["type"] == "credential":
            if "today" in text and not f.get("date"):
                f["date"] = today.isoformat()
            if sum(e["type"]=="credential" for e in entries)==1:
                application = re.search(r"(?:^|[.!?]\s+)(I (?:want to |will |plan to |intend to )(?:apply|use) (?:it|this)\b[^.!?\n]{1,300})",said,re.I)
                if application:
                    f["apply"] = application[1].strip()
        if entry["type"]=="money" and sum(e["type"]=="money" for e in entries)==1:
            periods = {key for key,pattern in (
                ("weekly",r"\b(weekly|(?:every|a|per|each) week)\b"),
                ("monthly",r"\b(monthly|(?:every|a|per|each) month)\b"),
                ("yearly",r"\b(yearly|annually|(?:every|a|per|each) year)\b"))
                if re.search(pattern,text)}
            if len(periods)==1 and not re.search(r"\b(no longer|not|stopped|cancelled|was)\b", text):
                f["frequency"] = periods.pop()
        if entry["type"] != "event":
            continue
        missing = []
        if not f.get("date") and "today" in text and not weekdays:
            f["date"] = today.isoformat()
        if f.get("start"):
            raw = str(f["start"])
            h, _, m = raw.partition(":")
            alternatives = [raw]
            if h.isdigit() and int(h)<24:
                alternatives += [str(int(h))+":"+m, str(int(h)%12 or 12)+(":"+m if m!="00" else "")+
                                 ("pm" if int(h)>=12 else "am")]
            compact = re.sub(r"[\s.]", "", text)
            if not any(re.search(r"(?<!\d)"+re.escape(s)+r"(?!\d)", compact) for s in alternatives):
                f.pop("start")
                if f.get("kind")=="meeting" or f.get("status")=="planned":
                    missing.append("start time")
        if f.get("duration_min") or sum(e["type"]=="event" for e in entries)==1:
            durations = {float(n)*(60 if unit.startswith(("h","hour")) else 1)
                         for n,unit in re.findall(r"\b(\d+(?:\.\d+)?)[\s‑–-]*(hours?|hrs?|h|minutes?|mins?|m)\b", text)}
            if "half an hour" in text or "half hour" in text:
                durations.add(30)
            if re.search(r"\b(an|one) hour\b",text) and "half an hour" not in text:
                durations.add(60)
            if len(durations)==1 and sum(e["type"]=="event" for e in entries)==1 and 0 < next(iter(durations)) <= 1440:
                f["duration_min"] = int(next(iter(durations)))
            elif f.get("duration_min") and entities._num(f["duration_min"]) not in durations:
                f.pop("duration_min")
                missing.append("duration")
        if len(weekdays)==1 and len([e for e in result["entries"] if e["type"]=="event"])==1 and re.search(r"\b(want to|will|upcoming|next|going to|plan to)\b",text):
            gap = (weekdays[0]-today.weekday()) % 7
            f["date"] = (today+timedelta(days=gap or (7 if "next" in text else 0))).isoformat()
        if (sum(e["type"]=="event" for e in entries)==1 and "today" in text
                and not weekdays and f.get("status")!="cancelled"
                and re.search(r"\b(i|we) (went|finished|completed|spent|ran|cycled|walked|swam|worked out|did)\b",text)
                and not re.search(r"\b(if|would|could|tomorrow|yesterday|cancelled|skipped|never|not|plan|later|remind)\b",text)):
            f.update(date=today.isoformat(), status="done")
        if str(f.get("date",""))>today.isoformat() and f.get("status")!="cancelled":
            f["status"]="planned"
        if missing:
            result.setdefault("questions",[]).append("What "+ " and ".join(missing)+" should I use for "+entry["name"]+"?")
    # Only one clarification per turn. Prioritize ungrounded timing.
    if result.get("questions"):
        result["questions"] = result["questions"][-1:]
    return result


def _enqueue(v, session, out):
    st = _state(v)
    st.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(st.read_text(encoding="utf-8")) if st.exists() else {}
    pending = data.get(session, [])
    if isinstance(pending, dict):
        pending = [pending]
    now = time.time()
    token = _TURN.get()
    data[session] = [d for d in pending if now-d.get("at",0)<3600
                     and not (token and d.get("pending")==token)] + [{**out,"at":now}]
    entities._atomic_write(st,json.dumps(data,ensure_ascii=False))


def run(session_id: str, said: str, asked: str = "") -> dict | None:
    """Extract and file one message. Safe to call from a thread; never raises."""
    try:
        v = life.vault_path()
        ob = _onboarding_question(v, asked)
        clues = set(re.findall(r"\w+",(said+" "+asked).casefold()))
        def relevance(e):
            words = set(re.findall(r"\w+", str(e["name"]).casefold()))
            return (len(words & clues), str(e["fields"].get("updated","")))
        existing = entities.Index(v).entities
        ranked = sorted((e for e in existing if relevance(e)[0] and not e.get("unconfirmed")),key=relevance,reverse=True)
        known = [f"{e['type']}: {e['name']}" for e in ranked[:24]]
        result = extract.extract(_call, entities.load_schema(), said=said, asked=asked,
                                 creates=ob[3] if ob else "", known=known)
        # Known names help resolve links, but must not turn into new assertions.
        prior = {(e["type"],str(e["name"]).casefold()) for e in existing}
        result["entries"] = [e for e in result["entries"] if
            (e["type"],e["name"].casefold()) not in prior or
            (e["source"] != "ai" and bool(set(re.findall(r"\w+",e["name"].casefold())) & clues))]
        _ground(result, said, date.today())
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
            _enqueue(v,session_id,out)
        return out
    except Exception:
        log.warning("monosapiens: filing failed", exc_info=True)
        try:
            with _LOCK:
                _enqueue(v,session_id,{"skipped":["Could not verify the last save. Check the original before retrying."]})
        except Exception:
            log.warning("Could not record filing error")
        return None


def _user_text(said):
    """Remove only known cockpit envelopes. Preview and private turns stay out of the vault."""
    if not isinstance(said, str):
        return ""
    text = said.strip()
    for prefix, suffix in (
        ("[Voice turn. ", "Use tools only to change something or for detail not shown here.]"),
        ("[Your display name in Monosapiens is ", "Keep your usual role, abilities and approval rules.]"),
        ("[note: your previous spoken reply was cut off by the user after you said: ", '"]'),
    ):
        if text.startswith(prefix):
            _, sep, text = text.partition(suffix + ("\n" if prefix.startswith("[note:") else "\n\n"))
            if not sep:
                return ""
            text = text.strip()
    if (text.startswith(("/", "Act as my candid personal adviser. Draft a 90-day plan"))
            or text.endswith(("Do not invent facts, use tools, save records or schedule anything.",
                              "Give advice only. Leave scheduling, saving and sending to me."))
            or re.search(r"\b(?:do not|don['’]?t|never)\s+(?:save|file|remember|store|log|record)\b"
                         r"|\b(?:off the record|forget what i just said)\b", text, re.I)):
        return ""
    return text


def start(session_id: str, said: str) -> None:
    said = _user_text(said)
    if len(said) < 2:
        return
    asked = LAST_ASKED.get(session_id, "")
    # Carry this turn's context (the gateway's per-profile secret scope lives in context variables) into the thread,
    # so the model call reads this profile's own sign-in.
    ctx = contextvars.copy_context()
    # Store only receipt markers on disk. If the app restarts during a save,
    # the user can review the original chat without an automatic duplicate.
    import uuid
    marker = uuid.uuid4().hex
    # A second correction can arrive before extraction of the first sentence
    # finishes. Keep a FIFO per conversation without blocking the spoken reply.
    with _LOCK:
        try:
            v = life.vault_path()
            _enqueue(v, session_id, {"pending": marker})
        except Exception:
            log.warning("Could not mark filing as pending")
        pending = _PENDING.setdefault(session_id, [])
        pending.append((ctx, said, asked, marker))
        if len(pending)>1:
            return
    def drain():
        while True:
            context, text, prompt, token = pending[0]
            try:
                context.run(_TURN.set, token)
                context.run(run, session_id, text, prompt)
            except Exception:
                log.warning("Filing worker stopped before completing a turn", exc_info=True)
            with _LOCK:
                pending.pop(0)
                if not pending:
                    del _PENDING[session_id]
                    return
    threading.Thread(target=drain, daemon=True, name="monosapiens-filer").start()


def last_filed(session_id: str) -> str:
    """One line for the next turn: what was filed from the previous message, and what to ask."""
    try:
        with _LOCK:
            st = _state(life.vault_path())
            data = json.loads(st.read_text(encoding="utf-8")) if st.exists() else {}
            batch = data.pop(session_id, None)
            if not batch:
                return ""
            live = {row[3] for row in _PENDING.get(session_id, [])}
            if isinstance(batch, list):
                waiting = [r for r in batch if r.get("pending") in live]
                if waiting:
                    data[session_id] = waiting
                batch = [r for r in batch if r.get("pending") not in live]
            entities._atomic_write(st,json.dumps(data,ensure_ascii=False))
    except (OSError, ValueError):
        return ""
    receipt = " ".join(filter(None, (_receipt(d) for d in (batch if isinstance(batch,list) else [batch]))))
    if live:
        receipt += " [Filing] Still processing a previous message. Do not claim a save or file it again."
    return receipt.strip()


def _receipt(d):
    if time.time() - d.get("at", 0) > 3600:
        return ""
    if d.get("pending"):
        return "[Filing] A previous save was interrupted. Check the original in Chat before retrying."
    parts = []
    if d.get("skipped"):
        parts.append("Needs review: " + "; ".join(d["skipped"]))
    if d.get("filed"):
        parts.append("Filed from their last message: " + "; ".join(
            f"{f['type']} {f['name']} ({', '.join(f['pillars'])}){' [guess, ask to confirm]' if f.get('guess') else ''}"
            for f in d["filed"]) + ".")
    if d.get("notes"):
        parts.append("Noted: " + "; ".join(f"{n['text']} → {n['where']}" for n in d["notes"]) + ".")
    if d.get("answered"):
        parts.append(f"Onboarding answer saved for: {d['answered']}")
    if d.get("questions"):
        parts.append("Missing details (ask only if essential to the current request, never repeat a save question): " + " ".join(d["questions"]))
    return "[Filing] " + " ".join(parts) if parts else ""
