---
name: ms-people
description: "Use when the person mentions someone, before a meeting, or to keep relationships warm."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, people, crm]
    related_skills: [ms-vault, ms-capture]
---
# People

Cards live in `05-people/people/<first-last>.md` (copy `_template.md`). Keep: who they are,
how you met, what they care about, last touch, open loops.

- New person mentioned: create the card, fill what you know, mark guesses.
- Before a meeting: brief from the card in three lines.
- After a touchpoint: update `last_touch` and open loops, then `log_event` (People, 05).
- Weekly: name one person who has gone cold for over 60 days.
