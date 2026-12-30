# Hermes and the Atrium

## Current implementation and verification

The audit below records the starting point. The current branch addresses the five reproduced failures. The remaining product ideas are acceptance targets.

| Check | Result with a disposable vault |
|---|---|
| Chat to rooms | Eight synthetic voice inputs transcribed by Whisper and filed through the Hermes client with local Qwen 3.5 4B produced records for all twelve pillar indexes. Eleven rooms use the shared [projection](../server/room_sync.py). People reads the contact profiles. A negotiation certificate appeared in Learning and Career with the original application note. |
| Rooms to Hermes | Ten note-backed room formats become typed index entries. People uses its profile store. Faith contributes journal dates only. A supported strategy block in the current season appears as a goal with its next action and review. These index entries reference their original files. Edit a linked record at its source. |
| Corrections and evidence | Filing runs in order within each session. The next turn can read multiple receipts. The room checks for vault changes every five seconds while idle. Repeated events on different dates remain distinct. A weekly review counts one source once. Pending guesses stay out of actuals. |
| Accuracy | Six ten-minute workouts add up to one hour. A cancelled hour adds nothing. Separate SGD and USD amounts stay separate. A mentoring event was saved with a missing person link flagged for clarification. |
| Upgrade | The [Mac updater](../install/pair_phone.py) includes the room projection, schema, bundled Hermes plugin and guidance. Tests exercise a previous installation, custom files, repeat runs, failed restart and rollback. Restart the Monosapiens Hermes profile after installing new plugin code. |

The recordings were fictional prompts, with one real synthesized reply from Kokoro. The model ran locally on Windows. A warm run took 1.38 seconds to transcribe, 1.98 seconds to finish the text response and 7.28 seconds to finish synthesizing the audio, measured cumulatively from the end of the input. Background filing was timed separately. It took 20.58 seconds for the first extraction and 2.35–4.28 seconds on the remaining seven. These are observations from one run. They exclude microphone capture, playback and provider network latency.

The browser checks use Chrome with simulated desktop headers and the actual FastAPI handlers. The voice-filed credential was opened in the packaged browser UI using a copy of the disposable vault. Physical Mac installation, a real microphone and speaker, paired phone, cloud provider and scheduled jobs still need a device test. Pending messages are in memory until processed. A marker lets Hermes report an interrupted save on the next turn without storing a second copy of the transcript. Chat and Overview check for vault changes on connected clients. This work does not implement a persistent retry queue or every one of the 44 measure descriptions.

## Original audit

Start with one certificate. Save it from Chat, see it on the Learning wall, find it in Career and edit it from either place. One correction should update both views. The same principle should govern a workout, project, decision or promise. Keep Overview, the rooms and their layouts.

Scope covers the checked-out Monosapiens server, the bundled Hermes profile and plugin, the cockpit, the Atrium, job templates and installer. Tests used synthetic data in disposable vaults. No live model, user account, native Mac, real microphone, external calendar or scheduled job was exercised. Installed versions may differ. The findings outside People are an audit. The proposed changes below have not been deployed.

## What I reproduced before the changes

Run `python -B -X utf8 tools/audit_room_bridge.py` from the repository root with the server test dependencies. On Windows the probe uses the project's existing test lock adapter. It uses the real FastAPI vault routes and entity index. For the filing test only, the model extraction is replaced with two deterministic questions.

| Experiment | Result in this checkout | Consequence |
|---|---|---|
| Save one example via the notes endpoint for each of the ten note-backed rooms other than People and Faith | 10 notes, 0 typed entities immediately afterwards | The text survives. A dashboard or tool that only queries typed events, goals or projects misses it. This tests the direct note path without a separate model pass. |
| Create a certificate through the Hermes entity writer | The Learning pillar API contained it. The wall's source list of notes did not. | A successful filing does not guarantee a visible frame. |
| Two background filings finish before the next request in the same session | Only the second follow-up was returned. The following read was empty. | A follow-up can disappear even when the underlying records still exist. |
| Six completed ten-minute workouts | Health and Time each showed 1.2 hours instead of 1.0. An additional cancelled hour brought each to 2.2. | The code rounds after each addition and only excludes planned events. Sum minutes once, include completed events only, round at display time. A single workout can appropriately belong to both rooms. |
| Two recurring costs of 100 each, one SGD and one USD | Monthly needs showed a single 200 with no currency. | Preserve per-currency totals. Keep unknown currencies separate. Never show a consolidated amount without an explicit conversion basis. |

The relevant paths are [room writes](../ui/monosapien/planning/day/laneRecords/records.js), [Learning and Faith](../ui/monosapien/planning/day/laneRecords/archive.js), [API](../server/pages_api.py), [entity index and measures](../server/entities.py) and [background filing](../profile/plugins/monosapiens/filer.py).

## Original causes

- The [schema](../server/schema.json) describes 19 record types and 44 measure descriptions across 12 pillars. Descriptions express intent. The shared calculator returns hours, budgets, contact cadence, recurring amounts, counts and pending confirmations. Some additional charts are calculated locally. A description alone does not establish that a specific figure is measured.
- Hermes can file entities and follow links. The older [Life Studio](../ui/monosapien/planning/day/lifeStudio.ts) already reads entities, shows links and supports confirmation and forgetting. The Atrium reads mostly dated notes, the journal and learning archive. People now also reads structured contact profiles. Each path has its own identifiers.
- The [90-day planner](../ui/monosapien/planning/day/strategyRequest.ts) calls a real chat endpoint in connected mode. The [approval step](../ui/monosapien/planning/day/strategyExecute.ts) writes a current-season document, first action and review task. It does not itself create a linked goal, metric and outcome history in every relevant room. Existing strategy checks for blockers and stalled progress are worth retaining.
- The [weekly room recap](../ui/monosapien/planning/day/laneRecords/dailyMemory.js) counts dated entries. The [room review](../ui/monosapien/planning/day/laneRecords/roomReview.js) uses selected records and keyword overlap. Neither is a complete reconciliation of measured outcomes, decisions, tasks and calendar time. The Learning coach has its own server-side selection and evidence checks.
- The [filer](../profile/plugins/monosapiens/filer.py) supplies up to the first 300 known names to extraction. This is a prompt limit, not a vault limit. It retries refused writes by dropping fields. A link can therefore be missing from a successful partial save. Failed background work can be logged with no visible receipt. Capture should report exactly what persisted, what is missing and which action needs approval.
- The [nightly observations](../profile/scripts/ms_noticed.py) use stale cards, neighbouring pillar percentages and unanswered questions. [Profile coverage](../server/life.py) weights onboarding 40%, card completion 25%, notes 20% and freshness 15%. That score cannot establish that someone's health, finances or work improved. The [job template](../profile/cron/jobs.json) enables calendar sync, wiki, observations, the nightly sweep and backup. Morning and evening prompts ship disabled. Check actual job health before promising a reminder.
- The [board](../ui/monosapien/planning/day/laneRecords/boardData.js) and note saves need stable references back to the same source. Archiving a room note, forgetting a typed record and deleting an original upload are separate actions. Show the scope before any destructive change.

## Each room's next useful action

These are concrete connections to build on top of the current room controls. The last column is an acceptance test.

| Room | Current Atrium emphasis | Connect to Hermes | User-visible proof |
|---|---|---|---|
| Faith | Dated journal reflections | Values, decisions and practice habits, with explicit permission for reflection excerpts | A reflection can support a chosen value. Its private text stays out of the public-facing weekly summary. |
| Identity | Principles, chapters, examples and review dates | Roles, values, assessments and chapter lessons | A role change preserves history and surfaces the assessment due for review. |
| Health | Sleep, energy, training and milestones | Metrics, targets, completed workouts, habits and check-ups | Six ten-minute sessions total one hour. Missing data stays unknown. Cancelled training is excluded. |
| Time | Focus blocks and status | Calendar events, actual time, category budgets and plan tasks | Moving a meeting updates its block once. Planned and actual hours are separate. |
| People | Directory, introductions, promises and optional FORM HD topics | Contact profiles now shared. Link repeated encounters and multiple promises independently | Two promises remain open with their own source and due dates. Completing one leaves the other intact. |
| Learning | Frames, certificates, sources and reflections | Credentials, skills, resources and practice events | A single certificate appears on the wall and in Career. A later use of the skill adds evidence. |
| Career | Milestones, company, region, role and next step | Role history, organisations, references and evidence of skills | A company change preserves the previous milestone. A skill gap opens the relevant learning record. |
| Brand | Drafts, channel, audience and review date | Published content, dated reach and project links | A draft never counts as published. A result links to the underlying post. |
| Work | Company, owner, status and next step | Organisations, projects, opportunities, decision makers and linked tasks | A stalled deal surfaces the specific blocker and owner across regions without duplicating the deal. |
| Finance | Savings goals, targets, currencies and review dates | Recurring money records and linked organisation or goal | Distinct SGD and USD totals remain visible. An unknown currency or missing balance cannot create a false runway. |
| Lifestyle | Wishlist, experiences, favourites and companions | Rest, trips, hobbies, people and actual time | A planned trip is distinct from a completed trip and can be found by companion. |
| Legacy | Letters, recipients, memories and revisit dates | Mentoring, giving, beneficiaries and succession plans | A mentoring event is visible to the owner without exposing a private letter or sending anything. |

## Original release and implementation plan

1. **Protect the numbers and the installer.** Fix the reproduced arithmetic, status and currency issues. The source plugin now declares all 13 schemas. The previous manifest declared six and the installer check expected twelve. The [incremental Mac updater](../install/pair_phone.py) copies selected server files and optionally one recognised hook. Its [file list](../Update%20Monosapiens.command) omits the updated schema and most profile plugin files. Add version checks and a tested upgrade path preserving local customisations before calling an existing Mac install current.
2. **Connect Learning first.** Use a durable typed ID, source note ID and attachment reference. Read existing evidence through a shared projection. Preserve original notes. Require review for ambiguous historical matches. Verify retry, edit, archive, undo, restart and a second device. No automatic bulk migration.
3. **Make the glass receipt reliable.** Queue receipts by turn with a stable operation ID. Show pending, saved, partially saved or failed. Only animate a saved frame after reading it back. Allow correction and retry without double filing. Rank known records by relevance before applying the context limit.
4. **Connect outcomes.** Link a goal to its measure, current value, action, next review and source. Reuse the calendar permission and task approval flows. A weekly check-in should show what changed, the evidence, what is blocked and one proposed decision. Keep coverage separate from progress.
5. **Test connected use.** Fresh install and upgrade, then a Mac and phone on the same disposable vault. Run rapid speech, interruption, network loss, duplicate retry, correction, archive and private-data tests. Measure speech end to first audible response separately from time to verified save. Confirm what actually ran in scheduled jobs. Never infer live model quality from offline tests.
