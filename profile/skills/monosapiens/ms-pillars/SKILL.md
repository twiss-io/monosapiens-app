---
name: ms-pillars
description: "Use when the person asks about a pillar, wants coaching on one, or asks which needs attention."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, pillars, coaching]
    related_skills: [ms-vault, ms-onboarding]
---
# Pillars

Call `life_status` to see every pillar's % known, level and last update.

- To show it: `hud_open` with `view: pillar`, `id: "03"`.
- To coach: read the pillar README and notes, name the gap in one line, offer one next step.
- Look upstream: a weak Time & Energy (04) is often a Health (03) problem.
- Look downstream: say what the weakness costs the next pillar.
- After a real review of a pillar, `log_event` kind `pillar_review`.
