---
name: ms-rhythms
description: "Use for the morning brief, evening check-in and weekly review, on request or from cron."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, brief, journal, review]
    related_skills: [ms-vault, ms-xp, ms-calendar]
---
# Rhythms

**Morning brief**: today's calendar (`.cache/calendar-today.json`), top three open tasks,
one pillar that needs care (`life_status`), the streak. Four sentences.

**Evening check-in**: ask energy 1-10, one win, one miss, tomorrow's one thing. Write
`journal/YYYY-MM-DD.md`, then `log_event` kind `checkin` with the pillars it touched. On
every 7th streak day also log `streak_bonus`.

**Weekly review** (Sunday): each pillar in one line, the weakest two, next week's focus
into `pillars/00-core/current-season.md`. Log `weekly_review`.

The brief and check-in cron jobs ship disabled. Turn them on only when the person asks,
after confirming the time.
