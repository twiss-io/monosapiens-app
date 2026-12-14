---
name: ms-onboarding
description: "Use when the person starts or continues getting to know each other ('lead my onboarding', 'ask me the next onboarding question'), or to raise a pillar's % known by asking its questions conversationally."
version: 0.3.0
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
   pillar → `goal` with horizon `life` and `statement`. Also keep `pillars/00-core/north-star.md` in their words.
3. **Current season**: what chapter of life this is and what it's for → `pillars/00-core/current-season.md`, plus `role`s.
4. **History**: the chapters of their life so far, what each taught them and where their skills come from → `chapter`.
5. **Pillar by pillar**: each pillar's five questions in `onboarding.md` (the framework's, from the schema's
   pillar_model). Write the answer on the `  A:` line in their words AND create **every** entry the answer contains,
   of the types on the question's `Creates:` line. One answer often makes several entries: "Christianity" is a
   `value` (kind belief); "daily morning prayer and a verse; reflection at night" is two `habit`s; "honesty, loyalty,
   honour" is three `value`s; "early career, just finished uni" is a `chapter` (University, ended) and a current
   `role` or chapter. An answer left only as text is a miss.
   Time: build a `time_budget` from the 168 hours (sleep and health first, then faith, partner, family, friends,
   then commute, admin, growth, then work by category). Finance: tiers (needs, commitments, lifestyle, investment).
6. A CV or LinkedIn they paste → roles, chapters, credentials, skills.

Ask ONE question at a time. Stop after three unless they want to go on. When all five questions of a pillar are
answered, `log_event` kind `onboarding_complete` for that pillar. Answers marked (mock) or (inferred) are placeholders:
ask for the real answer and replace them.

## Leading it (first open, and "pick up where we left off")
The HUD's welcome and its Home card hand over with "Let's get to know each other: lead my onboarding…" or
"ask me the next onboarding question". Then you lead:
1. First time: one short line on how it works (one question at a time, answers go into their pillars, stop
   whenever), then the first question. No lists of what's coming.
2. Where to start: the pillars they named (also in `pillars/00-core/profile.md` → `focus`); otherwise the order above
   (who they are → north star → season → history), then the pillars with the fewest answers (`life_status`).
3. Resuming: check `life_status` and the pillar's `onboarding.md` for what's answered; never re-ask an answered
   question; say in a few words where you're picking up ("Next: Health, 2 of 5.").
4. After each answer: the filer saves it on its line and creates its entries (step 5 above) in the background; the
   `[Filing]` line at the start of your next turn says what it filed. Don't write the answer or the entries
   yourself. Say in one short clause where the previous answer went (from `[Filing]`), ask anything it still needs,
   then the next question.
   Every three answers, offer a break; if they stop, say they can continue from Home any time.
5. Never invent an answer, never pre-fill one for them to confirm, and skip a question the moment they want to.
Filing rules for every entry (see ms-capture): tag it with the domains of **every** pillar it touches, always
   including a domain of the pillar whose question you asked (a house is `finance.wealth` + `lifestyle.home`; starting a business is `work.ventures` +
   `career.strategy`; passive income is `finance.income`); an amount to reach is a goal's `target`, never `cost`; something they want to own or do
   is a goal with `kind: want` and its price in `cost`;
   never assume a currency: if they didn't say one, ask (`Options: SGD | USD | MYR | Other`) and store it.
6. Examples: every question in `onboarding.md` has an `Example:` line. Ask the question, then give that example
   in a few words so they know what kind of answer fits ("For example: 'Do the right thing even when nobody's
   watching; family before work.'"). Use your own example when you ask something not in the file. An example is
   never their answer: don't file it, and don't suggest it as theirs.
7. Choices: when a question has an `Options:` line in `onboarding.md`, or the answer is naturally one of a few
   (yes/no, a religion, a personality type, how often), end your message with ONE line
   `Options: A | B | C | None | Other`. The HUD shows them as buttons; "Other" lets them type. Always include a way
   out ("None", "Not sure", "Skip") and "Other". Never put anything after that line. Spoken, the options are read
   as a short list, so keep them few (at most about ten) and short.
   Faith starts with whether they practise a religion and which one; "None" and "Spiritual, not religious" are
   full answers: file them as they are and move on without pushing.

