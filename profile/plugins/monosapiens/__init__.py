"""Monosapiens plugin: HUD control, the XP ledger, and one conversation across HUD, voice and Telegram."""
import logging
import re

from . import schemas, thread, tools
import filer  # noqa: E402  (tools put this folder on sys.path; the filer files every message in the background)

log = logging.getLogger(__name__)
# Places that share the one conversation. The HUD and voice reach Hermes through its API server;
# the voice server records those exchanges itself (it knows typed from spoken).
SHARED = {"telegram", "api_server"}
# Hermes runs this hook before the cockpit strips its optional preview.
# Keep in sync with server/server.py and strip *before* truncating.
_GUIDE_TAG = re.compile(
    r"(?:<|&lt;)\s*/?\s*ms[-_]next\b|<ms(?:-(?:n(?:e(?:x)?)?)?)?\s*\Z", re.I,
)


def _today_line() -> str:
    """Today's date and the active habits, so 'this morning' gets the right date and a workout links to its habit."""
    import datetime as dt
    now = dt.datetime.now().astimezone()
    line = f"[Now: {now:%A %Y-%m-%d %H:%M} ({now.tzname()}). 'Today', 'this morning' and 'tonight' mean {now:%Y-%m-%d}."
    try:
        from . import tools
        habits = [e["name"] for e in tools.entities.Index(tools.life.vault_path()).entities
                  if e["type"] == "habit" and e["fields"].get("status", "active") == "active"]
        if habits:
            line += " Active habits (link events to them with `habit`): " + ", ".join(habits[:20]) + "."
    except Exception:
        log.warning("monosapiens: couldn't list habits", exc_info=True)
    q = _quiet_now(now)
    if q:
        line += (f" Quiet hours until {q}: don't message the person (no Telegram, no send_message) unless they wrote first."
                 " A scheduled job whose result can wait answers only [SILENT]; it can say it in the next morning brief.")
    return line + "]"


def _quiet_now(now) -> str:
    """The end of quiet hours ('07:00') when it's quiet now, else ''. Settings → Notifications writes the prefs file."""
    import json
    from pathlib import Path
    try:
        q = json.loads((Path(__file__).resolve().parents[2] / "monosapiens-prefs.json").read_text()).get("quiet_hours") or {}
        if not q.get("on"):
            return ""
        mins = lambda s: int(s.split(":")[0]) * 60 + int(s.split(":")[1])
        a, b, t = mins(q["start"]), mins(q["end"]), now.hour * 60 + now.minute
        return q["end"] if (a <= t < b if a <= b else (t >= a or t < b)) else ""
    except Exception:
        return ""


def _before_answer(session_id="", platform="", turn_id="", user_message="", **_):
    """Hand Monosapiens today's date and active habits, and what was said in the other places, so it's one
    conversation. A phone message is also put on the HUD right away, before the (sometimes slow) reply."""
    today = _today_line()
    if platform not in SHARED:
        return {"context": today}
    done = filer.last_filed(session_id)        # what the filer made of their previous message (and what to ask)
    try:
        filer.start(session_id, user_message)  # file this message in the background; the reply isn't slowed down
    except Exception:
        log.warning("monosapiens: couldn't start filing", exc_info=True)
    if done:
        today += "\n" + done
    if platform == "telegram" and turn_id:
        try:
            thread.append(thread.THREAD, "telegram", session_id, user_message, "", turn=turn_id)
        except Exception:
            log.warning("monosapiens: couldn't record a phone message", exc_info=True)
    try:
        ctx = thread.context_for(session_id, thread.read(thread.THREAD))
    except Exception:  # never block a reply over this
        log.warning("monosapiens: shared thread unreadable", exc_info=True)
        ctx = ""
    return {"context": today + ("\n" + ctx if ctx else "")}


def _after_answer(session_id="", platform="", turn_id="", user_message="", assistant_response="", **_):
    """Record Telegram exchanges so the HUD shows them and the desk knows about them; remember the reply, so the
    filer knows which question their next message answers."""
    if platform in SHARED and assistant_response:
        question = assistant_response
        if marker := _GUIDE_TAG.search(question):
            question = re.sub(r"`{3}(?:json|xml|html)?\s*$", "", question[:marker.start()], flags=re.I).rstrip()
        filer.LAST_ASKED[session_id] = question[-1500:]
    if platform != "telegram" or not assistant_response:
        return
    try:
        thread.append(thread.THREAD, "telegram", session_id, user_message, assistant_response, turn=turn_id)
    except Exception:
        log.warning("monosapiens: couldn't record a Telegram exchange", exc_info=True)


def register(ctx):
    for name, schema in schemas.ALL.items():
        ctx.register_tool(name=name, toolset="monosapiens", schema=schema, handler=getattr(tools, name))
    ctx.register_hook("pre_llm_call", _before_answer)
    ctx.register_hook("post_llm_call", _after_answer)
