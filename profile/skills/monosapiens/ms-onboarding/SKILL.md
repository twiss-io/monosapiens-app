---
name: ms-onboarding
description: "Use to raise a pillar's % known by asking its onboarding questions conversationally."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, onboarding, questions]
    related_skills: [ms-vault, ms-pillars]
---
# Onboarding

Each pillar has five questions in `onboarding.md`. Answers are 40% of % known.

1. Pick the pillar the person asked for, or the lowest % known.
2. Ask ONE unanswered question at a time, in your own words. Accept short answers.
3. Write the answer on the `  A:` line in their words. Fill `why`, `goals`, `current_state`
   in the README when the answers make them clear.
4. When all five are answered, `log_event` kind `onboarding_complete` for that pillar
   (100 XP, it levels up on the HUD).
5. Stop after three questions unless they want to keep going.
