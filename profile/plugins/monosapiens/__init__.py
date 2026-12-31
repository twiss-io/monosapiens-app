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
    tomorrow = now.date() + dt.timedelta(days=1)
    line = f"[Now: {now:%A %Y-%m-%d %H:%M} ({now.tzname()}). 'Today', 'this morning' and 'tonight' mean {now:%Y-%m-%d}. 'Tomorrow' means {tomorrow.isoformat()}, including for follow-up task dates."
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


_LISTEN = re.compile(r"\b(?:just listen|no advice|need to vent|don['’]t want to think|no more plans)\b", re.I)
_NO_WRITE = re.compile(r"\b(?:don['’]t|do not|never) (?:save|record|store|log|file|remember)\b|\boff the record\b", re.I)
_THINK = re.compile(r"\b(?:thinking (?:out loud|aloud)|hypothetically|brainstorming only)\b", re.I)
_DRAFT = re.compile(r"\b(?:draft only|do not send|don['’]t send|ask (?:me )?before sending|without sending)\b", re.I)


def _guidance(text):
    """Local, bounded context. Never quote private task text into a briefing."""
    if not isinstance(text, str):
        return ""
    if _LISTEN.search(text):
        return "\n[Respect the person's request to listen. Acknowledge what they shared in their own terms. No unsolicited advice, tasks, filing or tools.]"
    if _THINK.search(text):
        return "\n[Think this through with the person. Explore the alternatives or give an opinion if invited. Separate facts from assumptions. No actions, tools or filing.]"
    if _DRAFT.search(text):
        return "\n[Discuss or draft as requested. Use placeholders for missing facts where appropriate. No tools or filing. Never claim to have sent, saved or scheduled it. Ask for approval before any external action.]"
    weekly = re.search(r"\b(?:weekly review|review my week|what (?:am i missing|should i (?:focus on|prioriti[sz]e)) this week)\b", text, re.I)
    commitment = re.search(r"\b(?:review|finish|meet|move|due|reschedule|promised|deadline|need to|have to)\b", text, re.I)
    if not (weekly or commitment or re.search(r"\b(launch|delegate|restructur\w+|prioriti[sz]\w+|commitments?|plan|decide|decision|trade-offs?|challenge|blind spots?|overlooking|what am i missing)\b", text, re.I)):
        return ""
    import datetime as dt
    today = dt.date.today()
    dates = []
    try:
        for row in tools.life._tasks(tools.life.vault_path()):
            tags = row.get("tags") or []
            restricted = ("private", "finance", "hidden", "archived", "unconfirmed", "guess")
            if (row.get("done") or any(row.get(t) for t in restricted) or
                    any(str(t).casefold() in restricted or str(t).casefold().startswith("strategy-finance-") for t in tags)):
                continue
            tag = next((t for t in tags if re.fullmatch(r"on-\d{4}-\d{2}-\d{2}", t)), None)
            if tag:
                try:
                    dates.append(dt.date.fromisoformat(tag[3:]))
                except ValueError:
                    continue
    except (OSError, ValueError, AttributeError):
        return ""
    upcoming = sorted(d for d in dates if today <= d < today + dt.timedelta(days=7))
    overdue = sorted(d for d in dates if d < today)
    if not upcoming and not overdue:
        return ""
    proof = f"Open dated tasks as of {today}: {len(upcoming)} due in seven days including today, {len(overdue)} past due."
    if overdue:
        proof += f" Oldest due date {overdue[0]}."
    if upcoming:
        proof += f" Next due date {upcoming[0]}."
    if re.search(r"\b(?:challenge|overlooking|blind spots?|what am i missing)\b", text, re.I):
        nearest = upcoming[0] if upcoming else overdue[-1]
        count = dates.count(nearest)
        unit = "task is" if count==1 else "tasks are"
        return (f"\n[Consider these dates from Tasks only if relevant to the current topic: "
                f"{count} open {unit} dated {nearest.isoformat()}. Today is {today.isoformat()}. "
                "Challenge the assumption at issue and explain the alternative. A date alone cannot prove a clash.]")
    if weekly:
        return ("\n[" + proof + " Lead with the most consequential dated commitment you can verify. "
                "Weigh priorities and explain the trade-offs. A due date alone does not prove a clash.]")
    # Ground a suggestion in the date mentioned, even when it isn't the nearest task.
    if commitment and upcoming:
        for day in sorted(set(upcoming)):
            labels = {day.isoformat(), day.strftime("%A").lower()}
            if day == today:
                labels.add("today")
            elif day == today + dt.timedelta(days=1):
                labels.add("tomorrow")
            if any(re.search(r"\b" + re.escape(label) + r"\b", text, re.I) for label in labels):
                count = upcoming.count(day)
                unit = "task" if count == 1 else "tasks"
                return (f"\n[Tasks shows {count} open {unit} dated {day}. Check whether the user means an existing item. "
                        "If distinct commitments compete, briefly suggest what to protect or delegate and why. "
                        "Never assume a time conflict or reschedule anything without permission.]")
    return "\n[" + proof + " If relevant, cite Tasks and suggest one useful next step. Skip routine questions. A due date alone cannot establish failure or neglect.]"



# Reconstruct only explicitly requested style choices from the owner's shared
# conversation. Never copy free-form historic instructions into this channel.
_STYLE = re.compile(
    r"(?:(?:from now on|always|please|remember(?: that)?)[, ]+)*"
    r"(?:i (?:prefer|want)|give me|keep (?:your|my) (?:answers|replies)) "
    r"(short|brief|concise|detailed|in[- ]depth)(?: (?:answers|replies|responses))?[.!]?", re.I)
_RESET = re.compile(r"(?:forget|reset|clear) (?:my )?(?:reply|response|answer|coaching) (?:style|preferences?)[.!]?",re.I)
_COACH = re.compile(r"(?:from now on,? |please |always )?(challenge my assumptions|ask before giving advice|listen first)[.!]?",re.I)


def _preferences(history, current):
    chosen = {}
    for text in [current, *(r.get("user") for r in reversed(history)
                          if r.get("assistant") and r.get("via") in {"voice", "hud", "telegram"})]:
        if not isinstance(text, str) or len(text)>130:
            continue
        text = " ".join(text.split())
        if _RESET.fullmatch(text):
            break
        style = _STYLE.fullmatch(text)
        if style:
            chosen.setdefault("length", "Lead with the answer, then explain your reasoning and trade-offs."
                              if style[1].lower() in {"detailed", "in-depth", "in depth"}
                              else "Keep the spoken answer concise. Offer detail on request.")
        mode = _COACH.fullmatch(text)
        if mode:
            chosen.setdefault("coach", "When planning, test one assumption against actual evidence."
                              if mode[1].lower().startswith("challenge")
                              else "Reflect first and ask before offering advice.")
        if len(chosen)==2:
            break
    if not chosen:
        return ""
    return "\n[Requested defaults, subordinate to the current request and safety. " + " ".join(chosen.values()) + "]"


def _before_answer(session_id="", platform="", turn_id="", user_message="", **_):
    """Hand Monosapiens today's date and active habits, and what was said in the other places, so it's one
    conversation. A phone message is also put on the HUD right away, before the (sometimes slow) reply."""
    today = _today_line()
    if platform not in SHARED:
        return {"context": today}
    passive = True
    if platform == "api_server":
        try:
            message = filer._user_text(user_message)
            passive = bool(message) and not (_STYLE.fullmatch(message.strip()) or _RESET.fullmatch(message.strip()) or _COACH.fullmatch(message.strip())) and not any(pattern.search(message) for pattern in (_LISTEN,_THINK,_DRAFT,_NO_WRITE))
            today += _guidance(message or user_message)
            if _NO_WRITE.search(message or user_message):
                today += "\n[Read-only request. Do not save to the vault or invoke a tool that changes anything.]"
        except Exception:
            log.warning("Could not prepare optional planning context")
    listening = isinstance(user_message, str) and _LISTEN.search(user_message)
    done = "" if listening else filer.last_filed(session_id)
    try:
        if passive:
            filer.start(session_id, user_message)
    except Exception:
        log.warning("monosapiens: couldn't start filing", exc_info=True)
    if done:
        today += "\n" + done
    if passive and platform == "api_server":
        today += ("\n[Background filing handles the facts in this turn. Do not duplicate them or claim a save "
                  "without a receipt. Prioritise the person's actual request. For clear commitments, do useful "
                  "work now when requested. Leave room for discussion.]")
    if platform == "telegram" and turn_id:
        try:
            thread.append(thread.THREAD, "telegram", session_id, user_message, "", turn=turn_id)
        except Exception:
            log.warning("monosapiens: couldn't record a phone message", exc_info=True)
    try:
        history = thread.read(thread.THREAD)
        ctx = thread.context_for(session_id, history)
        if platform=="api_server" and not any(p.search(user_message) for p in (_LISTEN, _THINK, _DRAFT)):
            today += _preferences(history, user_message)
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
