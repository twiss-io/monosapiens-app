"""Handlers. HUD calls POST to the voice server's /api/summon; ledger calls use life.py."""
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import life  # noqa: E402  (vendored copy of server/life.py)
import entities  # noqa: E402  (vendored copy of server/entities.py + schema.json)
import wiki  # noqa: E402  (vendored copy of server/wiki.py)
import forget as fg  # noqa: E402  (vendored copy of server/forget.py)

SUMMON_URL = os.environ.get("JARVIS_SUMMON_URL", "http://127.0.0.1:8765/api/summon")
HUD_ENV = Path.home() / ".monosapiens" / "app" / "server" / ".env"


def hud_token(env_file: Path = HUD_ENV) -> str:
    """The HUD's access code. Hermes's own env first, else the HUD's settings file (where the
    installer puts it), so calls from Telegram aren't refused with 401."""
    if os.environ.get("JARVIS_HUD_TOKEN"):
        return os.environ["JARVIS_HUD_TOKEN"]
    try:
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("JARVIS_HUD_TOKEN="):
                return line.split("=", 1)[1].strip()
    except OSError:
        pass
    return ""


def _post(payload: dict) -> str:
    req = urllib.request.Request(SUMMON_URL, data=json.dumps(payload).encode(), method="POST",
                                 headers={"Content-Type": "application/json",
                                          "X-Jarvis-Token": hud_token()})
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            sent = json.loads(r.read().decode()).get("sent_to", 0)
    except Exception as e:
        return json.dumps({"error": f"HUD unreachable: {e}"})
    if not sent:
        return json.dumps({"warning": "No HUD screen is open; nothing was shown. Answer in words instead."})
    return json.dumps({"ok": True, "screens": sent})


def hud_open(args: dict, **kw) -> str:
    view = args.get("view")
    if view == "pillar" and not args.get("id"):
        return json.dumps({"error": "view=pillar needs id, e.g. '03'"})
    return _post({"action": "open_view", "view": view, "id": args.get("id", "")})


def hud_close(args: dict, **kw) -> str:
    return _post({"action": "close_view"})


def hud_display(args: dict, **kw) -> str:
    src = (args.get("src") or "").strip()
    if not src.startswith(("http://", "https://")):
        return json.dumps({"error": "src must be a full http(s) URL"})
    return _post({"media": args.get("media", "iframe"), "src": src,
                  "title": (args.get("title") or "INCOMING FEED")[:48], "position": args.get("position", "center")})


def hud_dismiss(args: dict, **kw) -> str:
    return _post({"action": "dismiss"})


# XP is for the person's life, not Monosapiens' own upkeep (wiki pages, memory, summaries)
UPKEEP = re.compile(r"\b(wiki|what we know|overview|attention\.md|contradiction|synthes|memory|tidied|tidy)\b", re.I)


def log_event(args: dict, **kw) -> str:
    if UPKEEP.search(str(args.get("note") or "")):
        return json.dumps({"error": "No XP for upkeep (wiki, memory, summaries). Log events only for things the person did."})
    try:
        before = life.snapshot()
        if args.get("kind") == "onboarding_complete" and before.get("ok"):
            todo = [p["title"] for p in before["pillars"] if p["id"] in (args.get("pillars") or []) and not p["onboarded"]]
            if todo:
                return json.dumps({"error": f"Onboarding not finished for {', '.join(todo)}: answer all questions first."})
        e = life.log_event(args.get("kind", ""), args.get("pillars") or [], args.get("note", ""))
        after = life.snapshot()
    except ValueError as err:
        return json.dumps({"error": str(err)})
    if not after.get("ok"):
        return json.dumps({"error": after.get("error")})
    gained = after["overall"]["xp"] - before["overall"]["xp"]
    ups = [p["title"] + f" Lv {p['level']}" for p, q in zip(after["pillars"], before["pillars"]) if p["level"] > q["level"]]
    return json.dumps({"ok": True, "logged": e["kind"], "xp_gained": gained, "level_ups": ups,
                       "overall_level": after["overall"]["level"], "streak": after["streak"]["days"]})


def life_status(args: dict, **kw) -> str:
    s = life.snapshot()
    if not s.get("ok"):
        return json.dumps({"error": s.get("error"), "hint": "run scripts/ms_init_vault.py"})
    return json.dumps({"overall": s["overall"], "streak": s["streak"],
                       "pillars": [{k: p[k] for k in ("id", "title", "pct", "level", "into", "need", "updated", "answered", "total")}
                                   for p in s["pillars"]]})


def _ents_call(fn, *a, **kw) -> str:
    """Write, then report the pillars the entity landed in (and why), so the reply can say so accurately."""
    try:
        r = fn(*a, **kw)
    except entities.EntityError as err:
        return json.dumps({"error": str(err)})
    c = entities.Index(life.vault_path()).context(r["id"], r["type"]) or {}
    return json.dumps({"ok": True, **r, "pillars": {f"{p['id']} {p['name']}": p["why"] for p in c.get("pillars", [])}},
                      ensure_ascii=False)


def people_search(args: dict, **kw) -> str:
    terms = args.get("terms", [])
    if not isinstance(terms, list) or len(terms) > 12:
        return json.dumps({"error": "Use up to twelve clues."})
    hits = entities.Index(life.vault_path()).people_search(terms, args.get("introduced_by") or "")
    return json.dumps({"people": hits}, ensure_ascii=False)


def entity_get(args: dict, **kw) -> str:
    c = entities.Index(life.vault_path()).context(args.get("name", ""), args.get("type") or None)
    return json.dumps({"entity": c} if c else {"error": f"Nothing called '{args.get('name')}' yet. Create it with entity_upsert if it's real."},
                      ensure_ascii=False)


def _today_chat() -> str:
    import datetime as dt
    return f"[[raw/chat/{dt.date.today().isoformat()}]]"


def entity_upsert(args: dict, **kw) -> str:
    """Write through the schema. Every write cites a source (today's chat transcript unless one is given)
    and is recorded in .system/log.md."""
    fields = dict(args.get("fields") or {})
    if args.get("type") == "person" and {"health", "money"}.intersection(fields):
        return json.dumps({"error": "Private details require a deliberate save in that person's profile."})
    if not args.get("restated"):
        why = fg.blocked(life.vault_path(), args.get("type", ""), args.get("name", ""), fields)
        if why:
            return json.dumps({"error": why + " Don't file it again. Only if they state it again now, as true, retry with restated: true."})
    fields.setdefault("sources", [_today_chat()])
    out = _ents_call(entities.upsert, life.vault_path(), args.get("type", ""), args.get("name", ""), fields,
                     source=fields.pop("source", None) or "ai")
    r = json.loads(out)
    if r.get("ok"):
        try:
            wiki.log(life.vault_path(), "upsert", f"{'created' if r.get('created') else 'updated'} {r['type']} [[{r['id']}]] · "
                     f"{', '.join(r.get('pillars', {}))} · source {', '.join(fields.get('sources') or [])}")
        except OSError:
            pass
    return out


def wiki_note(args: dict, **kw) -> str:
    """Replace the AI-written section of a pillar overview ("What we know") or of .system/attention.md (contradictions)."""
    target, text = str(args.get("target", "")), str(args.get("text", "")).strip()
    v = life.vault_path()
    if target == "attention":
        path = v / ".system" / "attention.md"
    else:
        folder = next((f for p, f, *_ in life.PILLARS if p == target[:2]), None)
        if not folder:
            return json.dumps({"error": "target must be a pillar id 01-12 or 'attention'"})
        path = life.pillar_dir(v, folder) / "_overview.md"
    if not path.exists():
        wiki.run(v)
    old = path.read_text(encoding="utf-8")
    block = f"<!-- ai:start -->\n{text or '_Nothing yet._'}\n<!-- ai:end -->"
    if not wiki.KEEP.search(old):
        return json.dumps({"error": f"{path.name} has no AI section; run the wiki pass first"})
    path.write_text(wiki.KEEP.sub(lambda m: block, old, count=1), encoding="utf-8")
    wiki.log(v, "synthesis", f"updated the AI section of {path.relative_to(v).as_posix()}")
    return json.dumps({"ok": True, "file": path.relative_to(v).as_posix()})


def entity_link(args: dict, **kw) -> str:
    c = entities.Index(life.vault_path()).find(args.get("from_name", ""))
    if c and not args.get("restated"):
        why = (fg.blocked(life.vault_path(), c["type"], c["name"], {args.get("field", ""): args.get("to_name", "")})
               or next((fg.blocked(life.vault_path(), t, args.get("to_name", "")) for t in entities.load_schema()["types"]
                        if fg.blocked(life.vault_path(), t, args.get("to_name", ""))), None))
        if why:
            return json.dumps({"error": why + " Don't link it again unless they restate it now (restated: true)."})
    return _ents_call(entities.link, life.vault_path(), args.get("from_name", ""), args.get("field", ""), args.get("to_name", ""))


def pillar_view(args: dict, **kw) -> str:
    idx, pid = entities.Index(life.vault_path()), args.get("id", "")
    m = idx.measures()
    model = idx.schema.get("pillar_model", {}).get(pid, {})
    return json.dumps({"pillar": pid, "title": model.get("title"), "purpose": model.get("purpose"),
                       "measures_defined": model.get("measures"), "entities": idx.pillar(pid),
                       "hours_this_week": m["hours_by_pillar"].get(pid, 0),
                       **({"budget": m["budget"], "hours_by_category": m["hours_by_category"]} if pid == "04" else {}),
                       **({"people_overdue": m["people_overdue"]} if pid == "05" else {}),
                       **({"money_per_month": m["money_per_month"], "money_by_currency": m["money_by_currency"]} if pid == "10" else {})}, ensure_ascii=False)


def forget(args: dict, **kw) -> str:
    """Take something back out: entries it created, facts it added, and the words in the transcripts."""
    from thread import THREAD
    v = life.vault_path()
    try:
        r = fg.forget(v, entities=args.get("entities") or [], fields=args.get("fields") or [], quotes=args.get("quotes") or [],
                      what=args.get("what", ""), thread_file=THREAD, by="agent")
    except (entities.EntityError, OSError, StopIteration) as err:
        return json.dumps({"error": str(err)})
    try:
        wiki.log(v, "forget", f"{args.get('what') or 'on request'}: removed {len(r['forgot'])} entries, "
                 f"{len(r['unset'])} facts, blanked {r['lines_blanked']} lines")
        wiki.run(v)
    except Exception:
        pass
    r["next"] = ("If you also saved it to your own memory (MEMORY.md / USER.md), remove it there with the memory tool. "
                 "Tell the person in one line what was forgotten.")
    return json.dumps(r, ensure_ascii=False)
