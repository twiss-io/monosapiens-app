"""Handlers. HUD calls POST to the voice server's /api/summon; ledger calls use life.py."""
import json
import os
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import life  # noqa: E402  (vendored copy of server/life.py)
import entities  # noqa: E402  (vendored copy of server/entities.py + schema.json)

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


def log_event(args: dict, **kw) -> str:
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
    try:
        return json.dumps({"ok": True, **fn(*a, **kw)}, ensure_ascii=False)
    except entities.EntityError as err:
        return json.dumps({"error": str(err)})


def entity_get(args: dict, **kw) -> str:
    c = entities.Index(life.vault_path()).context(args.get("name", ""), args.get("type") or None)
    return json.dumps({"entity": c} if c else {"error": f"Nothing called '{args.get('name')}' yet. Create it with entity_upsert if it's real."},
                      ensure_ascii=False)


def entity_upsert(args: dict, **kw) -> str:
    fields = dict(args.get("fields") or {})
    return _ents_call(entities.upsert, life.vault_path(), args.get("type", ""), args.get("name", ""), fields,
                      source=fields.pop("source", None) or "ai")


def entity_link(args: dict, **kw) -> str:
    return _ents_call(entities.link, life.vault_path(), args.get("from_name", ""), args.get("field", ""), args.get("to_name", ""))


def pillar_view(args: dict, **kw) -> str:
    return json.dumps({"pillar": args.get("id"), "entities": entities.Index(life.vault_path()).pillar(args.get("id", ""))},
                      ensure_ascii=False)
