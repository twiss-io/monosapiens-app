"""Tool schemas. Descriptions are written for the model: say WHEN to call."""
import json
from pathlib import Path

PILLAR_IDS = [f"{i:02d}" for i in range(1, 13)]
_SCHEMA = json.loads((Path(__file__).parent / "schema.json").read_text(encoding="utf-8"))
TYPES = list(_SCHEMA["types"])
LINK_FIELDS = sorted({f for t in _SCHEMA["types"].values() for f, d in t["fields"].items() if d["kind"] in ("link", "links")} | {"serves"})


def _field_help(f: str, d: dict) -> str:
    if d["kind"] == "enum":
        return f"{f}({'|'.join(d['values'])})"
    if d["kind"] in ("link", "links"):
        return f"{f}{'[]' if d['kind'] == 'links' else ''}->{d['to']}"
    return f + ("(YYYY-MM-DD)" if d["kind"] == "date" else "(number)" if d["kind"] == "number" else "")


TYPE_HELP = "\n".join(f"- {t}: {d['about']} Fields: " + ", ".join(_field_help(f, fd) for f, fd in d["fields"].items() if f != "name")
                       + (f", {d['body_kv']}{{key: value}}" if d.get("body_kv") else "") for t, d in _SCHEMA["types"].items())
KINDS = ["checkin", "weekly_review", "meeting", "pillar_review", "task_done", "capture",
         "milestone", "onboarding_complete", "streak_bonus"]

ALL = {
    "hud_open": {
        "name": "hud_open",
        "description": ("Open a view on the person's HUD screen. Call this whenever they ask to SEE something: "
                        "'open my health pillar', 'show my calendar', 'what are my tasks', 'how's my streak'. "
                        "The view flips open in 3D; then talk as if they can see it."),
        "parameters": {"type": "object", "properties": {
            "view": {"type": "string", "enum": ["pillar", "calendar", "tasks", "streak"]},
            "id": {"type": "string", "enum": PILLAR_IDS, "description": "Pillar id, only for view=pillar."}},
            "required": ["view"]},
    },
    "hud_close": {"name": "hud_close", "description": "Close the open HUD view (when they say 'close it', 'back').",
                  "parameters": {"type": "object", "properties": {}}},
    "hud_display": {
        "name": "hud_display",
        "description": "Show outside media (a video, web page or image URL) as a floating panel on the HUD.",
        "parameters": {"type": "object", "properties": {
            "src": {"type": "string", "description": "Full http(s) URL."},
            "media": {"type": "string", "enum": ["video", "iframe", "image"]},
            "title": {"type": "string"},
            "position": {"type": "string", "enum": ["center", "left", "right"]}}, "required": ["src"]},
    },
    "hud_dismiss": {"name": "hud_dismiss", "description": "Remove all media panels from the HUD.",
                    "parameters": {"type": "object", "properties": {}}},
    "log_event": {
        "name": "log_event",
        "description": ("Record something that REALLY happened so the person earns XP (the server prices it; "
                        "never invent XP). Call once per event after you have filed it in the vault. "
                        "The HUD animates XP gains and level-ups by itself."),
        "parameters": {"type": "object", "properties": {
            "kind": {"type": "string", "enum": KINDS},
            "pillars": {"type": "array", "items": {"type": "string", "enum": PILLAR_IDS}, "minItems": 1, "maxItems": 4},
            "note": {"type": "string", "description": "Short human line, e.g. 'Lunch with Xavier'."}},
            "required": ["kind", "pillars"]},
    },
    "life_status": {
        "name": "life_status",
        "description": "Read every pillar's % known, level and XP, plus streak and overall level. Use before coaching or briefs.",
        "parameters": {"type": "object", "properties": {}},
    },

    "people_search": {
        "name": "people_search",
        "description": ("Find contacts by remembered details even without a name. Use short literal keywords "
                        "and a separate introducer. Return matching evidence. Ask before acting on ambiguous results."),
        "parameters": {"type": "object", "properties": {
            "terms": {"type": "array", "items": {"type": "string"}, "description": "All must match, e.g. cycling and KL."},
            "introduced_by": {"type": "string", "description": "Who introduced the user to them."}}}
    },
    "entity_get": {
        "name": "entity_get",
        "description": ("Look up any entity (person, org, role, goal, project, opportunity, habit, event, skill, money…) BEFORE "
                        "answering about it or writing about it: its fields, pillars (with why), what it links to and what links "
                        "to it. Cheaper than reading files."),
        "parameters": {"type": "object", "properties": {
            "name": {"type": "string", "description": "Name or id, e.g. 'Xavier', 'Twiss'."},
            "type": {"type": "string", "enum": TYPES}}, "required": ["name"]},
    },
    "entity_upsert": {
        "name": "entity_upsert",
        "description": ("Create or update a structured entity in the vault. Use it whenever the person states a fact that fits a "
                        "type; never keep such facts only as free text. Links name existing entities (create the target first). "
                        "List fields are added to, not replaced. The server refuses unknown fields, bad values and links to "
                        "nothing: fix and retry. Set source 'you' for what they said, 'ai' for your inference. "
                        "Pillars follow from type, domains and links; add `domains` (pillar.area) when the type doesn't say it.\n"
                        "Types and fields:\n" + TYPE_HELP),
        "parameters": {"type": "object", "properties": {
            "type": {"type": "string", "enum": TYPES},
            "name": {"type": "string"},
            "fields": {"type": "object", "description": "Fields for the type (see the description). Any type also takes: "
                       "domains[] (e.g. health.movement), serves[] (values it serves), pillars[] (rarely), source (you|ai|import)."},
            "restated": {"type": "boolean", "description": "Only when something they asked you to forget is now said again, as true."}},
            "required": ["type", "name"]},
    },
    "entity_link": {
        "name": "entity_link",
        "description": "Add one link between existing entities, e.g. from 'Xavier' field 'orgs' to 'Twiss', or event 'Lunch with Mei' field 'with' to 'Mei'.",
        "parameters": {"type": "object", "properties": {
            "from_name": {"type": "string"}, "field": {"type": "string", "enum": LINK_FIELDS},
            "to_name": {"type": "string"},
            "restated": {"type": "boolean", "description": "Only when something they asked you to forget is now said again, as true."}},
            "required": ["from_name", "field", "to_name"]},
    },
    "wiki_note": {
        "name": "wiki_note",
        "description": ("Write the part of the wiki that needs judgement: the 'What we know' synthesis on a pillar's overview "
                        "(target '01'..'12'), or the contradictions list (target 'attention'). Markdown, a few bullets, each "
                        "citing entries as [[id]] and raw sources as [[raw/chat/YYYY-MM-DD]]. Never state anything the entries "
                        "and sources don't support. Mainly used by the nightly sweep."),
        "parameters": {"type": "object", "properties": {
            "target": {"type": "string", "description": "Pillar id 01-12, or 'attention'."},
            "text": {"type": "string"}}, "required": ["target", "text"]},
    },
    "forget": {
        "name": "forget",
        "description": ("Take something back out of the vault when the person says 'forget that', 'that was a test', 'scratch "
                        "that', 'I was joking', 'that's not true', or asks to delete something. Pass every entry that came from it "
                        "(entities), any fact added to an entry that stays (fields), and their exact words (quotes) so the "
                        "transcripts are blanked too. Afterwards nothing forgotten can be filed again unless they restate it. "
                        "Ask first if it's unclear what 'that' is. Use entity_get to find what was filed."),
        "parameters": {"type": "object", "properties": {
            "what": {"type": "string", "description": "A few neutral words for the record, e.g. 'test chat', 'wrong job title'. Not the content."},
            "entities": {"type": "array", "items": {"type": "object", "properties": {
                "type": {"type": "string", "enum": TYPES}, "name": {"type": "string"}}, "required": ["type", "name"]},
                "description": "Entries to delete (e.g. the event and money entries a test message created)."},
            "fields": {"type": "array", "items": {"type": "object", "properties": {
                "type": {"type": "string", "enum": TYPES}, "name": {"type": "string"}, "field": {"type": "string"},
                "value": {"type": "string", "description": "For list fields: the one value to remove. Omit to clear the field."}},
                "required": ["type", "name", "field"]},
                "description": "Facts to take off entries that stay, e.g. {type: person, name: Xavier, field: recreation}."},
            "quotes": {"type": "array", "items": {"type": "string"},
                       "description": "Their exact words (8+ characters each), and any of your replies that repeated them."}},
            "required": ["what"]},
    },
    "pillar_view": {
        "name": "pillar_view",
        "description": "Every entity in one pillar and why it is there, plus what the pillar measures (hours this week, the 168-hour budget, people overdue for a catch-up, monthly cash flow). Use when coaching a pillar or asked how it is going.",
        "parameters": {"type": "object", "properties": {"id": {"type": "string", "enum": PILLAR_IDS}}, "required": ["id"]},
    },
}
