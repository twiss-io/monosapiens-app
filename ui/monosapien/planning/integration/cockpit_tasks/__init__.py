"""Give Hermes narrow access to the same versioned task operations as the cockpit."""
from datetime import date
from http.client import HTTPConnection
import json
import re
from .filing_guard import guard_passive_filing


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


def _context(platform="", **kw):
    # When this plugin registered first, the sibling filer is available only now.
    guard_passive_filing()
    if platform=="api_server":
        return {"context":("On this Windows PC, contact, meeting and other facts in the message are already being "
                           "filed in the background. Do not repeat them with entity_upsert. For an explicit task, "
                           "reminder or follow-up request, use save_task once, with the date if specified. "
                           "Only confirm the task after the tool reports saved. Use list_tasks for open tasks. "
                           "Never promise alerts, messages, bookings or external calendar changes. "
                           "Answer briefly. If an operation fails, explain what remains instead of repeating it.")}


def register(ctx):
    guard_passive_filing()
    ctx.register_hook("pre_llm_call", _context)
    for name,handler,description,properties,required in [
        ("list_tasks",list_tasks,"Read the user's actual saved open tasks and planned dates.",{},[]),
        ("save_task",save_task,"Save a requested to-do or follow-up in Tasks. Use when the user explicitly asks for a task or reminder, including after meeting someone. Never sends anything or sets an alarm.",
          {"title":{"type":"string","description":"Action, including the person's name if provided."},
           "date":{"type":"string","description":"YYYY-MM-DD in local time, omit unless specified."}},["title"])]:
        schema={"name":name,"description":description,
                "parameters":{"type":"object","properties":properties,"required":required,"additionalProperties":False}}
        ctx.register_tool(name=name,toolset="cockpit_tasks",schema=schema,handler=handler)
