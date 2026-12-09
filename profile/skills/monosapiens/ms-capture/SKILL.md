---
name: ms-capture
description: "Use when the person shares anything worth remembering. Files it as structured entities and notes, links it, and logs XP."
version: 0.2.0
metadata:
  hermes:
    tags: [monosapiens, capture, filing]
    related_skills: [ms-vault, ms-xp, ms-people]
---
# Capture

## What to keep
Always: people and what they do, organisations (employers, clients, ventures, schools), projects,
ANY amount of money moving (income, expense, investment, loan, debt), goals and deadlines,
commitments ("I'll send…", "remind me…"), decisions, health facts, family, milestones.
Never: general questions, rewrites or pasted text you were asked to work on, small talk,
your own suggestions they didn't accept.

## How to file it
1. Look first: `entity_get` each person, org or project named. Reuse what exists; never make a near-duplicate.
2. Structured facts go through `entity_upsert` / `entity_link`, never free text:
   - a person → `person` (circle, orgs, role); where they work or what they're in → `orgs`
   - an employer, client, venture, school → `org` (kind, parent, my_role)
   - money → `money` (kind, amount, currency, frequency, org/person). "S$20k from Xavier into ScaleUp"
     is one money entry with org ScaleUp and person Xavier.
   - a project → `project` (status, org, people)
   - a goal → `goal` (target, deadline, pillars)
   Set `source: you` for what they said, `ai` for what you inferred. Links must name existing
   entities: create the target first. If the server refuses a write, fix it and retry.
   You don't choose pillars: type and links place it (a salary linked to Twiss lands in Finance
   and Work). Add `pillars` only when that misses the point (a project that is really about Brand).
3. Context and story go in notes: the person card body, or a note in the pillar folder. Re-read
   the file first (they may have just edited it on the HUD).
4. "Remind me…" / "I need to…" is a task in `00-core/tasks.md` (`- [ ] text #Pillar +Project`),
   with its date in the text. Add a timed reminder too only when they give a time.
5. A career chapter goes in `07-career/career-milestones.md` as one line, newest first:
   `- 2020 – 2023 · Stayr — Hospitality tech, S$2M revenue in year one #hospitality #platform`.
6. Bump `updated:` on each pillar README you touched.
7. Call `log_event` once with the pillars the entities landed in: `meeting`, `task_done`,
   `milestone` (real ones only), otherwise `capture`.
8. Confirm in one sentence what you filed. If you inferred a link, say so ("I've put Xavier under
   Twiss: right?").
