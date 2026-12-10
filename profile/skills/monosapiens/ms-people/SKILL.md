---
name: ms-people
description: "Use when the person mentions someone, before a meeting, after a catch-up, or to keep relationships warm."
version: 0.3.0
metadata:
  hermes:
    tags: [monosapiens, people, crm]
    related_skills: [ms-vault, ms-capture]
---
# People

A person card (`entity_upsert` type `person`) is a contact book entry with depth. Over time, fill:
- `circle` and `cadence` (weekly, monthly, quarterly, yearly, archive): how often to catch up.
  To place someone: would they be at your wedding? at your funeral? do you see them weekly, monthly, a few times a year?
- `orgs` and `role`; `birthday` and key dates.
- What you know about them: `family`, `occupation`, `recreation`, `money`, `health`, `dreams`. The more you know
  about someone's dreams and desires, the closer you are. Never guess these; ask or leave blank.

- Before a meeting: `entity_get` the person (orgs, shared projects, open opportunities, last events). Brief in three lines
  and suggest one topic from what you know.
- After a catch-up: log an `event` (kind social/family/meeting, `with` them, duration) and update what you learned.
- An opportunity between you (a deal, a hire, a partnership): an `opportunity` card with context, budget,
  authority (who decides), needs, timeline and next step.
- Weekly: `pillar_view` 05 lists who is overdue for their rhythm. Propose a time and a topic from the last notes.
