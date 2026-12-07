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
}
