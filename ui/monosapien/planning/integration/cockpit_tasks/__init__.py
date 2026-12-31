"""Give Hermes narrow access to the same versioned task operations as the cockpit."""
from datetime import date
from http.client import HTTPConnection
from pathlib import Path
import json
import re
from .filing_guard import guard_passive_filing, answer_ready


def _vault(payload=None):
    from agent.secret_scope import get_secret_str
    credential=get_secret_str("JARVIS_HUD_TOKEN")
    if not credential:
        raise RuntimeError("Profile has no local HUD credential")
    c=HTTPConnection("127.0.0.1",18765,timeout=8)
    try:
        headers={"Origin":"http://127.0.0.1:18765","X-Jarvis-Token":credential,"Content-Type":"application/json"}
        c.request("GET" if payload is None else "POST","/api/vault/tasks",
                  None if payload is None else json.dumps(payload).encode(),headers)
        r=c.getresponse()
        if r.status!=200 or r.getheader("X-Monosapiens-Native")!="windows":
            raise RuntimeError("Vault declined this request")
        data=json.loads(r.read())
        if not data.get("ok"):raise RuntimeError("Task request failed")
        return data
    finally:c.close()


def list_tasks(args,**kw):
    try:
        rows=[dict(title=r["text"],tags=r["tags"],priority=r["star"]) for r in _vault()["tasks"] if not r["done"]]
        return json.dumps({"count":len(rows),"open":rows[-60:]})
    except Exception:
        return json.dumps({"error":"Could not read the Tasks list. Open Tasks to check."})


def save_task(args,**kw):
    text=" ".join(str(args.get("title") or "").split())
    due=str(args.get("date") or "").strip()
    if not text or len(text)>260 or re.search(r"(?:^|\s)[+#]\S+|⭐",text):
        return json.dumps({"error":"Use a short task title with no tags."})
    tags=[]
    if due:
        try:
            if date.fromisoformat(due).isoformat()!=due:raise ValueError()
        except ValueError:
            return json.dumps({"error":"Use a date in YYYY-MM-DD format."})
        tags.append("on-"+due)
    if re.search(r"follow[ -]?up",text,re.I):tags.append("follow-up")
    try:
        def present(rows):
            return any(not t["done"] and t["text"].casefold()==text.casefold()
                       and all(tag in t["tags"] for tag in tags) for t in rows)
        before=_vault()
        if not present(before["tasks"]):
            _vault({"title":text,"tags":tags,"version":before["version"]})
            if not present(_vault()["tasks"]):raise RuntimeError()
        return json.dumps({"saved":True,"title":text,"date":due,"notification":False,"sent":False})
    except Exception:
        return json.dumps({"error":"Could not verify the task. Check Tasks before retrying."})


_COACH_REQUEST = re.compile(
    r"^(?:(?:hey|hi|hello) )?(?:monosapiens? )?(?:please )?"
    r"(?:(?:can|could|would|will) you |let's |i (?:want|need) (?:(?:you )?to )?)?(?:please )?"
    r"(?:coach me|(?:be|act as) my (?:\w+ )?coach|(?:help me )?(?:set|break down|prioriti[sz]e) (?:my |a |some )?goals?"
    r"|(?:help me )?(?:start|begin|set up|plan) (?:my |a |the )?(?:(?:first|next|new) )?season"
    r"|(?:help planning|(?:help me )?plan) (?:for )?(?:my (?:day|week)|today|tomorrow|this week|next week"
    r"|(?:(?:my|the) )?next \d{1,2} weeks)"
    r"|(?:help me )?(?:review|reflect on) (?:my (?:progress|goals?|day|week|season)|today|this week)"
    r"|what should i focus on (?:today|tomorrow|this week))\b"
)


def _coaching_context(message):
    # API-server toolsets are deliberately narrow on Windows. Read one fixed
    # distribution skill only on a direct request, never a user-selected path.
    if not isinstance(message, str):
        return ""
    text = re.sub(r'^\[note: your previous spoken reply was cut off by the user after you said: "[^\r\n]*"\]\r?\n',
                  "", message, count=1)
    text = " ".join(text.casefold().replace("’", "'").replace(",", " ").split())
    if not _COACH_REQUEST.match(text):
        return ""
    skill = Path(__file__).resolve().parents[2] / "skills/monosapiens/ms-coach/SKILL.md"
    try:
        if skill.resolve() != skill or skill.stat().st_size > 16384:
            return ""
        content = skill.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError):
        return ""
    header, divider, body = content.partition("\n---\n")
    if not divider or not header.startswith("---\n") or "name: ms-coach" not in header.splitlines():
        return ""
    return body.strip()


def _context(platform="", **kw):
    # When this plugin registered first, the sibling filer is available only now.
    guard_passive_filing()
    if platform=="api_server":
        context = ("On this Windows PC, contact, meeting and other facts in the message are already being "
                   "filed in the background. Do not repeat them with entity_upsert. For an explicit task, "
                   "reminder or follow-up request, use save_task once, with the date if specified. "
                   "Only after save_task returns saved=true, begin with the sentence 'Task saved.' "
                   "Then give the action as a short task title and when it is due. Example: Task saved. Call Kim tomorrow. "
                   "This creates a task only. Never say scheduled, contacted, notified or sent. Use list_tasks for open tasks. "
                   "Never promise alerts, messages, bookings or external calendar changes. "
                   "Answer briefly. If an operation fails, explain what remains instead of repeating it.")
        coach = _coaching_context(kw.get("user_message"))
        if re.search(r"\b(?:just listen|no advice|need to vent|don['’]t want to think|no more plans)\b", str(kw.get("user_message","")), re.I):
            return {"context":"Listen. Use one short reflection of the user's own words. No advice, questions or action. Avoid imperatives such as rest or take a break."}
        text = str(kw.get("user_message",""))
        if re.search(r"\b(?:thinking (?:out loud|aloud)|hypothetically|brainstorming only)\b", text, re.I):
            return {"context":"The user is exploring an idea, not making a decision. Ask one open question about what motivates it. No advice, tools, or filing."}
        if re.search(r"\b(?:draft only|do not send|don['’]t send|ask (?:me )?before sending|without sending)\b", text, re.I):
            return {"context":"Return a usable first draft immediately, with [placeholders] for unknown names or figures. No preliminary questionnaire, tools, sending or booking. End by asking the user to review."}
        return {"context":context + ("\n\n" + coach if coach else "")}


def register(ctx):
    guard_passive_filing()
    ctx.register_hook("pre_llm_call", _context)
    ctx.register_hook("post_llm_call", answer_ready)
    for name,handler,description,properties,required in [
        ("list_tasks",list_tasks,"Read the user's actual saved open tasks and planned dates.",{},[]),
        ("save_task",save_task,"Save a requested to-do or follow-up in Tasks. Use when the user explicitly asks for a task or reminder, including after meeting someone. Never sends anything or sets an alarm.",
          {"title":{"type":"string","description":"Action, including the person's name if provided."},
           "date":{"type":"string","description":"YYYY-MM-DD in local time, omit unless specified."}},["title"])]:
        schema={"name":name,"description":description,
                "parameters":{"type":"object","properties":properties,"required":required,"additionalProperties":False}}
        ctx.register_tool(name=name,toolset="cockpit_tasks",schema=schema,handler=handler)
