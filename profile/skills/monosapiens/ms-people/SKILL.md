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
  Use the relationship and contact rhythm the owner gives you. Leave them blank if unknown.
- `orgs` and `role`; `birthday` and key dates.
- Use optional FORM HD topics `family`, `occupation`, `recreation` and `dreams` for details explicitly shared. Never score closeness from completeness.

- Keep Money and Health private. Only the owner can enter these through the private controls on a connected profile. Do not copy them into descriptions, tasks, voice replies or search keywords.
- Use people_search for partial clues. Translate a cyclist to cycling, for example. Distinguish metAt from region, introducedBy from their employer and promise from promiseFrom. When several people match, give a company or meeting cue and ask which person. Use the resolved person id for updates. Never treat missing data as a negative fact.
- Store the agreed next contact in next, a promise you made in promise with promiseDue if known, and their commitment in promiseFrom. Only propose outreach. Do not send it or claim it was sent.
- Before a meeting: `entity_get` the person (orgs, shared projects, open opportunities, last events). Brief in three lines
  and suggest one topic from what you know.
- After a catch-up: log an `event` (kind social/family/meeting, `with` them, duration) and update what you learned.
- An opportunity between you (a deal, a hire, a partnership): an `opportunity` card with context, budget,
  authority (who decides), needs, timeline and next step.
- Weekly: `pillar_view` 05 lists who is overdue for their rhythm. Propose a time and a topic from the last notes.
