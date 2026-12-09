"""Tool schemas. Descriptions are written for the model: say WHEN to call."""
PILLAR_IDS = [f"{i:02d}" for i in range(1, 13)]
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

    "entity_get": {
        "name": "entity_get",
        "description": ("Look up a person, org, project, money entry or goal BEFORE answering about it or writing about it: "
                        "returns its fields, its pillars (with why), what it links to and what links to it. "
                        "Cheaper than reading files. Use before meetings and whenever someone or something is named."),
        "parameters": {"type": "object", "properties": {
            "name": {"type": "string", "description": "Name or id, e.g. 'Xavier', 'Twiss'."},
            "type": {"type": "string", "enum": ["person", "org", "project", "money", "goal"]}},
            "required": ["name"]},
    },
    "entity_upsert": {
        "name": "entity_upsert",
        "description": ("Create or update a structured entity in the vault. Use this (not free-text notes) whenever the "
                        "person states a fact that fits a type: someone they know (person), an employer/client/venture/"
                        "school (org), a project, ANY amount of money moving (money: income, expense, investment, loan, "
                        "asset, debt), or a goal. Links name existing entities (create the target first). List fields "
                        "like orgs/people are added to, not replaced. The server refuses unknown fields, bad values and "
                        "links to nothing: fix and retry. Set source 'you' for what they said, 'ai' for your inference."),
        "parameters": {"type": "object", "properties": {
            "type": {"type": "string", "enum": ["person", "org", "project", "money", "goal"]},
            "name": {"type": "string"},
            "fields": {"type": "object", "description": (
                "person: circle(inner|family|friend|work|mentor|service|other), orgs[], role, last_met(YYYY-MM-DD). "
                "org: kind(employer|client|venture|group|school|service|community), parent, my_role, since, status(active|dormant|past). "
                "project: status(todo|doing|done), org, people[], goal, pillars[]. "
                "money: kind(income|expense|investment|loan|asset|debt), amount(number), currency, frequency(once|weekly|monthly|yearly|irregular), org, person. "
                "goal: target, deadline(YYYY-MM-DD), status(active|done|dropped), pillars[]. "
                "Any type: pillars[] ('01'..'12') only when type and links don't already place it; source(you|ai|import).")}},
            "required": ["type", "name"]},
    },
    "entity_link": {
        "name": "entity_link",
        "description": "Add one link between existing entities, e.g. from 'Xavier' field 'orgs' to 'Twiss', or project 'ScaleUp' field 'people' to 'Xavier'.",
        "parameters": {"type": "object", "properties": {
            "from_name": {"type": "string"}, "field": {"type": "string", "enum": ["orgs", "parent", "org", "people", "goal", "person"]},
            "to_name": {"type": "string"}}, "required": ["from_name", "field", "to_name"]},
    },
    "pillar_view": {
        "name": "pillar_view",
        "description": "Every entity in one pillar and why it is there (its type, a tag, or via a link). Use when coaching a pillar or asked what's in it.",
        "parameters": {"type": "object", "properties": {"id": {"type": "string", "enum": PILLAR_IDS}}, "required": ["id"]},
    },
}
