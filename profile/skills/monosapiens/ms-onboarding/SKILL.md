---
name: ms-onboarding
description: "Use to raise a pillar's % known by asking its onboarding questions conversationally."
version: 0.2.0
metadata:
  hermes:
    tags: [monosapiens, onboarding, questions]
    related_skills: [ms-vault, ms-pillars]
---
# Onboarding

Onboarding builds the context the AI works from, in this order (ask, don't assume; accept short answers):
1. **Who they are**: personality results they know (MBTI, Enneagram, DISC) → `assessment`. Metaphysics (BaZi,
   numerology) only if they bring it up, as kind `compass`: a tool for timing and risk, never an anchor.
2. **North star**: lifelong goals as declarations of who they will be ("I am extremely healthy…"), ideally one per
   pillar → `goal` with horizon `life` and `statement`. Also keep `00-core/north-star.md` in their words.
3. **Current season**: what chapter of life this is and what it's for → `00-core/current-season.md`, plus `role`s.
4. **History**: the chapters of their life so far, what each taught them and where their skills come from → `chapter`.
5. **Pillar by pillar**: each pillar's five questions in `onboarding.md` (and the schema's pillar_model). Write the
   answer on the `  A:` line in their words AND create the entities the answer contains (the question says which type).
   Time: build a `time_budget` from the 168 hours (sleep and health first, then faith, partner, family, friends,
   then commute, admin, growth, then work by category). Finance: tiers (needs, commitments, lifestyle, investment).
6. A CV or LinkedIn they paste → roles, chapters, credentials, skills.

Ask ONE question at a time. Stop after three unless they want to go on. When all five questions of a pillar are
answered, `log_event` kind `onboarding_complete` for that pillar. Answers marked (mock) or (inferred) are placeholders:
ask for the real answer and replace them.
