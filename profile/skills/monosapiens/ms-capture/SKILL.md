---
name: ms-capture
description: "Use when the person shares anything worth remembering. Files it as structured entities and notes, links it, and logs XP."
version: 0.3.0
metadata:
  hermes:
    tags: [monosapiens, capture, filing]
    related_skills: [ms-vault, ms-xp, ms-people]
---
# Capture

## Filing is automatic now
After every message the person sends (HUD, voice, Telegram), the **filer** reads it and files it: entries through
the schema, notes on the right pages, onboarding answers on their line. You don't file what they just said, or it
gets filed twice. Your next turn starts with a `[Filing]` line: what was filed from their previous message (and
which pillars), anything marked as a guess, and what still needs asking. Use it:
- mention briefly what was filed when it helps ("Filed under Health and People.");
- ask the "Still needed" questions (with `Options:` choices where they fit), one at a time;
- ask them to confirm a guess.
Use the entity tools yourself only to **correct** something ("that's wrong, it was S$42"), to **link** things the filer
couldn't, to **confirm** a guess they approved, or when they explicitly ask you to file something specific.
The rest of this skill is what the filer follows too; use it when you correct or add by hand.

## What to keep
Always: people and what they do, organisations (employers, clients, ventures, schools), projects,
ANY amount of money moving (income, expense, investment, loan, debt), goals and deadlines,
commitments ("I'll send…", "remind me…"), decisions, health facts, family, milestones.
Never: general questions, rewrites or pasted text you were asked to work on, small talk,
your own suggestions they didn't accept.

## How to file it
1. Look first: `entity_get` each person, org or project named. Reuse what exists; never make a near-duplicate.
2. Structured facts go through `entity_upsert` / `entity_link`, never free text. The tool lists every type.
   The common routes:
   - someone → `person` (circle, orgs, role, cadence, birthday, and what you learn about their family,
     occupation, recreation, money, health, dreams); something that happened with them → `event` with `with`
   - anything that happened or is planned → `event` (kind, date, duration_min, with, org, project, cost,
     category for the 168-hour budget, skills it used, one-line reflection). Every event with a duration counts in Time.
   - an employer, client, venture, school, cause → `org`; a role you hold → `role`
   - a deal, partnership, job offer or hire → `opportunity` card (context, budget, authority, needs, timeline, next step)
   - money → `money` (kind, amount, frequency, tier: needs|commitments|lifestyle|investment, org/person) for income,
     recurring costs, assets, debts and big one-offs. The cost of a single event (a court booking, a dinner) stays on
     the event's `cost`: don't also create a money entry, or Finance counts it twice.
     "S$20k from Xavier into ScaleUp" is one money entry with org ScaleUp and person Xavier.
   - an outcome you want → `goal` (horizon; a life declaration goes in `statement` as "I am…"; a want has a `cost`)
   - a regular practice → `habit`; a number tracked over time → `metric`; a skill → `skill` (level, gifting, stack);
     a degree, certificate, reference or testimonial → `credential`; a health condition → `condition` (private)
   - a part of their life story → `chapter` (period, orgs, people, skills, lesson)
   - a belief or line they won't cross → `value`; link goals, projects, habits and events to it with `serves`
   Set `source: you` for what they said, `ai` for what you inferred. An `ai` entry stays out of every number and
   shows in the HUD as "is this right?" until confirmed; when they confirm it in chat, set `confirmed` to today.
   Never invent example or placeholder data to fill a gap: leave it empty and ask. Links must name existing entities:
   create the target first. If the server refuses a write, fix it and retry.
   You don't choose pillars: type, domains and links place it. A reflection on something they did should be
   tagged widely through its links (with, skills, org, serves, domains) so it lands in every pillar it touches;
   `entity_upsert` returns the pillars it landed in: tell them all of them so they can correct you.
   A workout or hobby that matches one of their active habits (listed at the top of the turn) gets `habit` set.
   Dates: use the date given at the top of the turn; 'this morning' is today.
3. Context and story go in notes: the person card body, or a note in the pillar folder. Re-read
   the file first (they may have just edited it on the HUD).
4. "Remind me…" / "I need to…" is a task in `pillars/00-core/tasks.md` (`- [ ] text #Pillar +Project`),
   with its date in the text. Add a timed reminder too only when they give a time.
5. A career chapter goes in `pillars/07-career/career-milestones.md` as one line, newest first:
   `- 2020 – 2023 · Stayr — Hospitality tech, S$2M revenue in year one #hospitality #platform`.
6. Bump `updated:` on each pillar README you touched.
7. Call `log_event` once with the pillars the entities landed in: `meeting`, `task_done`,
   `milestone` (real ones only), otherwise `capture`.
8. Confirm in one sentence what you filed. If you inferred a link, say so ("I've put Xavier under
   Twiss: right?").

## When they take it back
"Forget that", "that was a test", "scratch that", "I was joking", "that's not true", "delete that":
1. Work out what "that" filed: the entries you created (event, money, a new person…) and facts you added
   to entries that stay (a field on Xavier). `entity_get` shows them. If it's unclear, ask.
2. Call `forget` once with all of it: `entities` to delete, `fields` to take off, and `quotes` with their
   exact words (and your reply if it repeated them), plus a few neutral words in `what` ("test chat").
3. If you'd saved it to your own memory too, remove it with the memory tool.
4. Say in one line what's gone. Don't file anything from that exchange afterwards.
If a write is refused because the person asked to forget it, drop it. Only if they now say it again,
as true, retry with `restated: true`.
Things said as hypotheticals, examples, tests or "what if" are never filed in the first place.

## Tag every pillar, get money right
- An entry belongs to every pillar it touches. Add the `domains` of each (one per pillar), not just the pillar you're
  talking about: a goal to buy a house → `finance.wealth`, `lifestyle.home`; start a business → `work.ventures`,
  `career.strategy`; passive income or a money target → `finance.income` / `finance.wealth`; a gym habit with a
  friend → `health.movement` and `with` the person. Then check the pillars `entity_upsert` returns and fix any miss.
- Money: what something costs → `cost` (events, things they want); an amount to reach (earn a million, save 50k) →
  the goal's `target` (e.g. "1,000,000 SGD"), never `cost`.
- Currency: never assume one. If they didn't say, ask (`Options: SGD | USD | MYR | Other`) before filing the amount,
  and set `currency`.

