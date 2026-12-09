---
name: ms-sweep
description: "Nightly: file life facts from Hermes memory and the day's conversations into the vault, then keep memory to preferences."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, memory, vault, nightly]
    related_skills: [ms-vault, ms-capture, ms-xp]
---
# Nightly sweep

Two stores, two jobs. The **vault** holds what is true about the person's life (it feeds the pillars,
% known and XP). **Hermes memory** holds only how to work with them: preferences, ways of working,
short pointers into the vault. This job moves anything misfiled from memory or chat into the vault.
Runs unattended: no questions, no messages to anyone, nothing deleted from the vault.

Load `ms-vault` first and follow its formats and rules.

## 1. Gather (last 26 hours)
- Hermes memory: both stores (agent notes and user profile), as shown in your prompt.
- The shared thread: `~/.monosapiens/chat/thread.jsonl`, one JSON object per line
  (`ts` epoch seconds, `via`, `user`, `assistant`). Read only rows newer than 26 hours.
- Chat-page conversations: `session_search` with `after: "2d"`, recent first. Skip sessions
  whose title starts with `ms-` (these jobs) and anything already in the thread file.

## 2. Pick facts
Keep only things the person stated or confirmed about their own life: people, goals, health, money,
work, projects, tasks, plans, decisions, milestones, commitments. Skip small talk, your own
suggestions they did not accept, and guesses. Never file secrets or credentials.

## 3. File each fact (follow `ms-capture`: entities through `entity_upsert`, story in notes)
- Re-read the target file first. If the vault already says it (same meaning), skip it: no write, no XP.
- People, orgs, money, projects and goals become entities (`entity_get` first, then `entity_upsert`/`entity_link`).
- New businesses or ventures also go in `00-core/ecosystem.md` (`## Group | subtitle`, `- item`).
- A change of direction or life aim goes in `00-core/north-star.md`, in their words.
- Write the person's words; mark anything inferred as `(inferred)`.
- Bump `updated:` on each pillar README you touched.

## 4. XP
For each fact newly written tonight, call `log_event` once: kind `capture` (or `task_done`,
`meeting`, `milestone` when that is plainly what it was and it was not logged during the day:
check `.system/xp-ledger.jsonl` for the same day and note first). Start each note with
`Sweep: `. Nothing new means no events.

## 5. Tidy memory
For each memory entry that is a life fact and is now in the vault, replace it (`memory` patch)
with a pointer of at most one line, e.g. "Family details: 05-people/people/". Leave preferences
and ways of working alone. Then keep one entry that starts `Season:` with the focus pillars from
`00-core/current-season.md` and the first line of `00-core/north-star.md`; update it if they changed.

## 6. Report
End with at most five lines: what was filed where, XP logged, memory entries changed.
If nothing was filed and no memory entry changed, reply with exactly `[SILENT]` and nothing else.
