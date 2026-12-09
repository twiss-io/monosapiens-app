---
name: ms-people
description: "Use when the person mentions someone, before a meeting, or to keep relationships warm."
version: 0.2.0
metadata:
  hermes:
    tags: [monosapiens, people, crm]
    related_skills: [ms-vault, ms-capture]
---
# People

Cards live in `05-people/people/<first-last>.md`. Create and change them with `entity_upsert`
(type `person`) so the fields stay valid; write the story in the card body.
Fields: `circle`, `orgs` (links to org entities: where they work, study or belong), `role`,
`last_met`. Keep in the body: who they are, how you met, what they care about, open loops.

- New person mentioned: `entity_get` first, then create the card. Link their orgs when known.
- Before a meeting: `entity_get` the person: their orgs, shared projects and links. Brief in three lines.
- After a touchpoint: update `last_met` and open loops, then `log_event` (People, 05, plus the
  pillars of what you discussed).
- Weekly: name one person who has gone cold for over 60 days.
