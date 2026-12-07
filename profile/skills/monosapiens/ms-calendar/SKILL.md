---
name: ms-calendar
description: "Use for the person's calendar: today's agenda, meeting prep, and syncing the HUD calendar."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, calendar, meetings]
    related_skills: [ms-rhythms, ms-people, google-workspace]
---
# Calendar

The HUD shows `.cache/calendar-today.json`, refreshed every 15 minutes by
`scripts/ms_calendar_sync.py` (it uses the google-workspace skill's `google_api.py`).
Run it by hand after creating or moving an event.

- "Show my calendar": `hud_open` with `view: calendar`.
- Meeting prep: read the attendees' people cards (`ms-people`), the related pillar notes,
  and give three bullet points.
- After a meeting the person tells you about: capture it (`ms-capture`, kind `meeting`).
- If Google is not linked yet, say so and offer to set up the google-workspace skill.
