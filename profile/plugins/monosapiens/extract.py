"""The extractor: one focused model call that turns what the person just said into structured entries.

Filing used to be the chat model's judgement mid-conversation (call entity_upsert… or not). The extractor makes
it a separate, testable step: given the last exchange, today's date, the question being answered (if any) and the
names already in the vault, the model returns ONE structured answer (a forced tool call whose parameters come
from schema.json):

  entries    typed entries for the index: type, name, fields, domains (one per pillar it touches), source
  notes      anything worth keeping that has no type: text + the pillars and people it's about
  questions  what it needs to ask instead of guessing (a currency, which Mei, …)

Nothing here writes or calls a model: `extract()` takes a `call(messages, tool) -> dict` so the plugin (through
Hermes's own sign-in), the eval harness and the tests can each supply their own. `predicted_pillars()` mirrors how
the index computes pillars from type, field values, domains and set fields, so evals can score pillar coverage.

Stdlib only; vendored into the plugin with entities.py.
"""
from __future__ import annotations

import json
import re
from datetime import date

TOOL = "file_entries"


def _type_help(schema: dict) -> str:
    def f(name, d):
        if d["kind"] == "enum":
            return f"{name}({'|'.join(d['values'])})"
        if d["kind"] in ("link", "links"):
            return f"{name}{'[]' if d['kind'] == 'links' else ''}->{d['to']}"
        return name + ("(YYYY-MM-DD)" if d["kind"] == "date" else "(number)" if d["kind"] == "number" else "")
    return "\n".join(f"- {t}: {d['about']} Fields: " + ", ".join(f(n, fd) for n, fd in d["fields"].items() if n != "name")
                     for t, d in schema["types"].items())


def _domain_help(schema: dict) -> str:
    by: dict[str, list[str]] = {}
    for k, v in schema["domains"].items():
        by.setdefault(v[0], []).append(f"{k} ({v[1]})")
    return "\n".join(f"- {pid} {schema['pillars'][pid]}: " + ", ".join(ds) for pid, ds in sorted(by.items()))


RULES = """Rules:
For person entries, keep family, occupation, recreation, dreams, company, region, metAt, introducedBy,
favourite, promise, promiseDue, promiseFrom and next separate. Preserve direction of promises.
Do not infer where somebody lives from an encounter. Never file the speaker as a contact.
Never put sensitive money or health details in a person's profile. Use the speaker's own event or money
record for their own activity or spending. Store recurring payments with frequency and currency if stated.
For a completed activity use status "done". If the speaker made a promise, capture it on the named contact.
1. Only what the person said or clearly confirmed. Their words, lightly tidied. Never invent details; never copy an
   example or a question's wording as their answer. Something you infer (not said) gets source "ai"; stated gets "you".
2. One answer often holds several entries: "honesty, loyalty, honour" is three values; "prayer every morning,
   reflection at night" is two habits; "early career, just finished uni" is a chapter (University, ended) and a chapter
   or role for now. Don't leave a fact only in a note when a type fits it.
3. Tag `domains` for EVERY pillar an entry touches (one or more per pillar), not only the topic at hand. A house goal
   → finance.wealth + lifestyle.home; starting a business → work.ventures + career.strategy; passive income →
   finance.income; gym with a friend → health.movement (and the friend in `with`). When a question was asked, always
   include a domain of that question's pillar.
4. Money: what something costs → `cost` (events, things they want: goal kind "want"); an amount to reach → a goal's
   `target`. NEVER assume a currency: "dollars", "$" or "bucks" alone don't say which (SGD? USD? AUD?). Only an
   explicit currency (SGD, S$, US$, USD, RM, ringgit, €, £…) counts. Otherwise leave `currency` out and add a question
   ("Which currency is 90,000 in?").
5. Links (with, orgs, at, for, people, serves…) name people/orgs/goals: use the exact name from "Known" when it's
   the same thing; a new person or org gets its own entry too.
6. Dates: absolute (YYYY-MM-DD) from today's date; "this morning" is today. Durations in minutes (duration_min).
   Anything on their calendar (a trip, a wedding, a meeting, a deadline they committed to) is time they've given:
   add `time.planning` to its domains, besides the pillars of what it is.
7. Anything worth remembering with no type (a preference, a story, a detail about someone) → a note with its pillars
   and the people it's about. Small talk, thanks and commands to you → nothing.
8. Only ask about missing information essential to filing correctly. Do not ask for optional personal details.
Return everything in ONE call to file_entries."""


def tool_schema(schema: dict) -> dict:
    """The forced tool: its parameters are the structured output."""
    types = list(schema["types"])
    domains = list(schema["domains"])
    pillars = list(schema["pillars"])
    return {"type": "function", "function": {
        "name": TOOL,
        "description": "Return everything worth filing from the person's last message, in one call.",
        "parameters": {"type": "object", "properties": {
            "entries": {"type": "array", "items": {"type": "object", "properties": {
                "type": {"type": "string", "enum": types},
                "name": {"type": "string", "description": "Short, how the person would call it"},
                "fields": {"type": "object", "description": "Fields for the type (see the type list); links as names"},
                "domains": {"type": "array", "items": {"type": "string", "enum": domains}},
                "source": {"type": "string", "enum": ["you", "ai"]}},
                "required": ["type", "name", "domains", "source"]}},
            "notes": {"type": "array", "items": {"type": "object", "properties": {
                "text": {"type": "string"},
                "pillars": {"type": "array", "items": {"type": "string", "enum": pillars}},
                "people": {"type": "array", "items": {"type": "string"}}},
                "required": ["text", "pillars"]}},
            "questions": {"type": "array", "items": {"type": "string"}}},
            "required": ["entries", "notes", "questions"]}}}


def messages(schema: dict, *, said: str, asked: str = "", creates: str = "", known: list[str] | None = None,
             today: date | None = None) -> list[dict]:
    today = today or date.today()
    system = (f"You file a person's life into a structured vault for Monosapiens, their AI chief of staff. Today is "
              f"{today:%A %Y-%m-%d}.\n\nEntry types:\n{_type_help(schema)}\n\nDomains (pillar: domain ids):\n"
              f"{_domain_help(schema)}\n\n{RULES}")
    ctx = []
    if asked:
        ctx.append(f"Monosapiens had just asked: {asked}")
    if creates:
        ctx.append(f"That question is meant to create: {creates}")
    if known:
        ctx.append("Reference names for resolving links only. Never file them again unless explicitly updated in this turn. " + "; ".join(known[:300]))
    user = ("\n".join(ctx) + "\n\n" if ctx else "") + f"The person said:\n{said}\n\nOnly extract facts asserted in THIS message. Do not invent times, durations, amounts or appointments. Leave unknown fields out. Use today's ISO date for events that happened today. Ask at most one important clarifying question."
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def parse(args, schema: dict) -> dict:
    """Clean the model's tool arguments: drop unknown types/domains, keep the shape. Never raises."""
    if isinstance(args, str):
        try:
            args = json.loads(args)
        except ValueError:
            args = {}
    args = args if isinstance(args, dict) else {}
    out = {"entries": [], "notes": [], "questions": [], "dropped": []}
    for e in args.get("entries") or []:
        if not isinstance(e, dict) or e.get("type") not in schema["types"] or not str(e.get("name") or "").strip():
            out["dropped"].append(e)
            continue
        doms = [d for d in (e.get("domains") or []) if d in schema["domains"]]
        fields = e.get("fields") if isinstance(e.get("fields"), dict) else {}
        # An extraction is incremental. Blank defaults must never clear a
        # previously recorded fact or act as a confirmation on the user's behalf.
        fields = {k:v for k,v in fields.items() if k not in ("confirmed","updated","source","sources")
                  and v not in (None, "", [], {})}
        if e["type"] == "person":
            if str(e["name"]).strip().casefold() in {"user","the user","myself","me","i","speaker","you","self"}:
                continue
            fields = {k: v for k, v in fields.items() if k not in ("money", "health")}
        out["entries"].append({"type": e["type"], "name": str(e["name"]).strip(), "fields": fields, "domains": doms,
                               "source": "ai" if e.get("source") == "ai" else "you"})
    for n in args.get("notes") or []:
        if isinstance(n, dict) and str(n.get("text") or "").strip():
            out["notes"].append({"text": str(n["text"]).strip(),
                                 "pillars": [p for p in (n.get("pillars") or []) if p in schema["pillars"]],
                                 "people": [str(x) for x in (n.get("people") or [])]})
    out["questions"] = [str(q).strip() for q in (args.get("questions") or []) if str(q).strip()]
    return out


def predicted_pillars(entry: dict, schema: dict) -> set[str]:
    """The pillars this entry will land in, before links are resolved (type, field values, domains, set fields)."""
    tdef = schema["types"][entry["type"]]
    ps = set(tdef.get("pillars") or [])
    fields = entry.get("fields") or {}
    for field, by in (tdef.get("pillars_by") or {}).items():
        v = fields.get(field)
        for val in (v if isinstance(v, list) else [v]):
            ps |= set(by.get(str(val), []))
    for d in entry.get("domains") or []:
        if d in schema["domains"]:
            ps.add(schema["domains"][d][0])
    for field, (pid, _why) in (tdef.get("pillar_if_set") or {}).items():
        if fields.get(field) not in (None, "", []):
            ps.add(pid)
    return ps


def extract(call, schema: dict, **kw) -> dict:
    """Run the extractor once. `call(messages, tool) -> dict` returns the tool's arguments."""
    return parse(call(messages(schema, **kw), tool_schema(schema)), schema)


def tool_args(response) -> dict:
    """The file_entries arguments from an OpenAI-shaped response (Hermes may prefix the tool name, e.g. mcp__)."""
    msg = response.choices[0].message
    for tc in msg.tool_calls or []:
        if re.sub(r"^.*__", "", tc.function.name) == TOOL:
            try:
                return json.loads(tc.function.arguments or "{}")
            except ValueError:
                return {}
    return {}
