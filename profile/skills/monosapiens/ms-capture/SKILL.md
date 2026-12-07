---
name: ms-capture
description: "Use when the person shares anything worth remembering. Files it to the right pillars and logs XP."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, capture, filing]
    related_skills: [ms-vault, ms-xp]
---
# Capture

1. Work out which pillars it touches (usually one to three). A lunch with a client who paid
   is People (05), Finance (10) and Work (09).
2. Write it: update the person card, the pillar note, tasks or the expense line. Re-read the file
   first (the person may have just edited it on the HUD). A task for a named project gets its
   `+Project-Name` tag; if the project isn't in `00-core/projects.md` yet, add it as `todo`.
   A career chapter (a role, company or era the person describes) goes in
   `07-career/career-milestones.md` as one line, newest first, so the HUD's Chronicle shows it:
   `- 2020 – 2023 · Stayr — Hospitality tech, S$2M revenue in year one #hospitality #platform`
   (one year or a range ending in a year or `now`, then ` · `, the name, ` — `, one line, then #tags).
3. Bump `updated:` on each pillar README you touched.
4. Call `log_event` once: `meeting` for a meeting, `task_done` for a finished task,
   `milestone` only for real milestones, otherwise `capture`.
5. Confirm in one sentence what you filed and where. The HUD animates the XP itself.
