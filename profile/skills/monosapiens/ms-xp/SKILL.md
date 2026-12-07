---
name: ms-xp
description: "Use for how XP, levels and streaks work, and whenever logging an event."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, xp, streak, game]
    related_skills: [ms-capture, ms-rhythms]
---
# XP, levels, streak

The server prices events from the ledger. You only choose the kind and the pillars.

| kind | XP | when |
|---|---|---|
| checkin | 20 | evening check-in (keeps the streak) |
| weekly_review | 50 | Sunday review |
| meeting | 15 | a meeting was logged |
| pillar_review | 15 | a pillar was reviewed with the person |
| task_done | 10 | a task was finished |
| capture | 5 | anything else filed |
| milestone | 100 | a real milestone (uncapped) |
| onboarding_complete | 100 | all five questions answered (uncapped) |
| streak_bonus | 50 | every 7th streak day, split across all pillars (uncapped) |

XP is split across the event's pillars. Capped kinds stop at 60 XP per pillar per day.
Level n to n+1 costs 100 + 50×(n−1) XP; overall level uses 300 + 150×(n−1).
Never log the same thing twice. Never log to make a number move.
