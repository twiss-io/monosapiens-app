# How Monosapiens can help someone start

**Keep the twelve pillars in view. Give the person one decision at a time.** A season lasts a few weeks. Someone may have goals in several pillars and choose one primary goal that gets first claim on their available time. The first conversation should end with a step they recognise as theirs, a realistic time to try it and a way to pick up where they left off.

> **Jeremy**  I finished my leadership course. I’d like to put it to use, but I don’t know where to start.
>
> **Monosapiens**  Congratulations, Jeremy. Is there a conversation coming up where you’d like to try something you learned?
>
> **Jeremy**  Friday’s one-to-one. I usually do all the talking.
>
> **Monosapiens**  What if you opened with one question and gave them room to answer? You have 25 minutes free after your Monday review. We could draft that question together.

This is an example conversation for the design team. The research below draws on public writing, a publisher’s excerpt, official product descriptions and video descriptions. It does not reproduce a private Superfocus onboarding session, paid course or internal coach prompt. The proposed dialogue and decisions are our own.

## What the public material teaches

### Choose a direction before setting a target

In [his annual planning exercise](https://aliabdaal.com/newsletter/my-2024-goals-method/), Ali Abdaal adapts ideas from Jim Rohn and Zig Ziglar. He lists things he would like to learn, become, make or experience, assigns them horizons of one, three, five or ten years, then narrows the list for each horizon. Capture can be expansive. Commitment comes later.

For someone unsure of the direction itself, [his account of Stanford’s Odyssey Plan](https://aliabdaal.com/newsletter/the-odyssey-plan-revisited/) explores three possible lives five years out. Imagine continuing the current path, taking a substantially different one and choosing freely if money and other people’s expectations fell away. Use this when someone is at a crossroads. A person who already knows what they want can go directly to planning.

### Decide what deserves this season

[Quarterly reflection](https://aliabdaal.com/newsletter/its-time-for-your-quarterly-reflection/) looks back at the previous 90 days before selecting the next set of priorities. [His later note on overcommitment](https://aliabdaal.com/newsletter/my-biggest-mistake-with-goal-setting/) asks what a new ambition would displace. He describes choosing a major quarterly goal for work and another for personal life.

[Superfocus’s public walkthrough](https://www.superfocus.me/go/lp1) shows a related sequence. A person describes the next three months in ordinary language. The coach groups ambitions by priority, distinguishes growth from maintenance, proposes weekly milestones and lays out time around existing commitments. A morning plan, focus session and evening check-in feed a short weekly reflection. The person chooses whether to apply suggested changes. The page uses 90 days in its explanation and shows an 84-day example.

**Design decision.** Let Jeremy choose a primary goal in Career and keep a supporting goal in Health. Each has its own starting point, target and next action. Offer four, eight or twelve weeks and show the actual end date. Jeremy can also say “Keep Friday evenings for family” without turning family into another project.

### Turn an ambition into something the person can do

Abdaal’s [GPS video](https://www.youtube.com/watch?v=D_KSR3S6W8I) separates the work into three decisions. The chapter links below point to his public outline. His [Goal Coach description](https://aliabdaal.com/gps-coach/) also applies it to one goal over a 90-day horizon.

| Decision | What the coach needs to learn | Example for Jeremy |
| --- | --- | --- |
| [Goal](https://www.youtube.com/watch?v=D_KSR3S6W8I&t=191s) | What would change, by when, and why does that matter? | In eight weeks I want my team to bring their own ideas to our one-to-ones. |
| [Plan](https://www.youtube.com/watch?v=D_KSR3S6W8I&t=537s) | What could plausibly move this forward, given the time available? | Try an open question in Friday’s conversation and write down what I noticed. |
| [System](https://www.youtube.com/watch?v=D_KSR3S6W8I&t=1007s) | What will cue the next action, and when will the person reconsider the approach? | Draft the question after Monday’s review. Reflect on Friday and choose whether to repeat it. |

Two more frameworks sharpen that plan.

- [The Spectrum of Control](https://aliabdaal.com/newsletter/the-spectrum-of-control/) separates effort, what the effort produces and the result someone ultimately wants. Jeremy can practise for 25 minutes and produce a question. His colleague decides how to respond. Credit the practice, show the question if he saves it and let him judge the conversation.
- [NICE goals](https://aliabdaal.com/productivity/how-to-build-a-time-management-routine/) test whether the next action is near enough to attempt soon, based on effort, within the person’s control and appealing to do. “Become a better manager” fails that test as a task. “Record two possible openings on my walk and pick the more natural one” passes if Jeremy enjoys talking things through.

### Separate planning from doing

In [How I Plan My Day](https://aliabdaal.com/newsletter/how-i-plan-my-day/), Abdaal chooses a daily highlight, starts it with a verb, makes it small enough for one sitting and gives it a calendar slot. Other activities remain optional. [His time management routine](https://aliabdaal.com/productivity/how-to-build-a-time-management-routine/) also uses actual time spent to improve estimates and reserves room for personal time and surprises.

The [Superfocus product page](https://www.superfocus.me/) illustrates a coach noticing repeated rescheduling and offering a different time of day. That is an example of the product’s intended behaviour. A calendar entry alone cannot tell Monosapiens whether someone concentrated, felt tired or finished the work.

### Understand why someone stopped

The [publisher’s introduction to *Feel-Good Productivity*](https://cdn.penguin.co.uk/dam-assets/books/9781847943750/9781847943750-sample.pdf#page=24) and [Abdaal’s book overview](https://aliabdaal.com/feel-good-productivity/) describe three ways to help. First, bring curiosity, personal choice or another person into the activity. Second, distinguish unclear work, fear and difficulty starting. Third, consider whether the person has taken on too much, needs recovery or has outgrown the goal.

His articles on [starting small](https://aliabdaal.com/newsletter/how-to-get-things-done/), [clarifying what is hard](https://aliabdaal.com/productivity/how-procrastination-affects-your-daily-life/) and [protecting time to recover](https://aliabdaal.com/productivity/what-is-sustainable-productivity-and-how-you-can-achieve-it/) suggest different responses to superficially similar delays. These are prompts for a conversation. A skipped task gives no basis for a diagnosis.

### Review the week in context

[Abdaal’s adaptation of David Allen’s weekly review](https://aliabdaal.com/newsletter/the-power-of-the-weekly-review/) reconstructs each day from the calendar and personal notes, identifies meaningful events and captures unfinished commitments. [His later workshop prompts](https://aliabdaal.com/newsletter/how-to-stick-to-your-new-years-goals/) revisit longer goals, examine successes and difficulties, look two weeks ahead and choose the coming week’s priorities. His [Spark video description](https://www.youtube.com/watch?v=GjAMvuopeD8) also emphasises writing down intentions and anticipating obstacles.

## How the Monosapiens coach works

The [coach screen](day/coach.ts) starts with a goal, optional reason, pillar, duration, weekly target and dated task. The first draft uses local suggestions. Asking for AI ideas creates or reuses a coaching conversation. Applying a suggestion edits the draft. [Saving](day/coachStore.ts) writes season notes and a task. A proposed time on a task leaves the calendar unchanged.

### What the Windows preview includes

The Windows preview includes a [Hermes skill](integration/ms-coach/SKILL.md) and a guided planning screen. The skill supplies coaching instructions when someone asks for help. It does not retrain the underlying model. The interface can also make a first suggestion without sending a prompt. Desktop and phone layouts have been tested in a browser with isolated records. The checks that touch the live workspace only read existing data.

| Decision | How it works |
| --- | --- |
| What comes first? | Keep [one goal per pillar](day/seasonPlan.ts), with one main goal across all pillars. Open Plan my day to return to it. Choose Make this my main focus on a supporting goal to change the priority. Each pillar retains its own progress records when another goal is edited. |
| What would count as change? | Record the starting point, current routine, obstacle and desired result. If a number is useful, use the same measure and period for the baseline, target and later readings. Otherwise keep a short observation in the person’s own words. |
| When could I do it? | Choose a [preferred time](day/coachTime.ts) such as morning, afternoon or evening. Compare that preference with existing commitments and dated focus tasks. If there’s no suitable gap, leave the time open or choose a different day. |
| What will the AI see? | The [coaching skill](integration/ms-coach/SKILL.md) guides a conversation. The form asks for a weekly milestone and a single action. Its [request](day/seasonPlan.ts) includes the goal, supplied planning details, session length and up to three completed steps. It leaves out separate checkup preferences and check-in history. Anything typed into the shared goal or routine can still be included. |
| How can I log progress? | [Pillar check-ins](day/coachPillars.ts) can hold a dated comment and an optional reading. For Health, someone might note a meal, its context and how they felt. Record a checkup preference or date only if the person or their clinician chose it. Avoid food scores, dietary prescriptions and automatic screening schedules. |
| Did I use the time as planned? | The optional [focus timer](day/coachFocus.ts) starts manually. It counts how long this tab was visible or hidden, excluding pauses. It cannot see other apps, read the screen or judge attention. At the end, review a draft or discard it. Leaving the coach clears the timer. |
| Will it book my calendar? | [Calendar booking](day/coachCalendar.ts) is a separate choice on the local Windows desktop with an editable Windows calendar. Show the title, date and exact interval for approval, check again for conflicts and verify the entry before reporting success. The paired phone can plan a task but cannot reserve the slot. |

For example, Jeremy might start with **one of his last four one-to-ones** opened by a question and aim for **three of the next four**. The task is to draft the question. Friday’s check-in records whether he used it. The separate question “Did it help your colleague share an idea?” tests whether the new habit is helping.

If Jeremy instead wants to grow monthly revenue from $6,000 to $20,000, the gap is $14,000. At $3,500 in monthly recurring revenue per additional client, that’s four new paying clients if existing revenue continues. First confirm the currency, the difference between revenue and take-home pay, and the capacity to serve those clients. With two mornings available, use one to check past conversion figures and one to test a small number of follow-ups. Leave the pickup time clear. A forecast would need evidence about conversion, delivery and timing of payment.

### The wider experience to design

The following examples show a longer-term direction. Conversational ranking, automatic reviews, protected personal time and learning from repeated changes require further work.

| Moment | What the person sees or hears | What happens next |
| --- | --- | --- |
| First visit | “What would you be proud to have changed a few weeks from now?” Offer voice, typing, a short example and **Decide later**. | Keep their words visible. If they mention several goals, ask which one gets their best available hour. Let them keep the others for later. |
| Choosing a goal | “Why this one now?” Then, only if useful, “What do you want to keep making time for?” | Suggest a pillar they can change. Let them choose the primary goal and keep supporting goals visible. Show the duration and end date together. |
| Planning the week | “What could you show me by Friday?” | Offer one editable milestone, a first action and the time it would take. If the task depends on someone else, propose something the user can do while waiting. |
| Morning | “Good morning, Jeremy. Your review ends at 10. Would 10:15 work for drafting Friday’s opening question?” | Show the commitment that shaped the suggestion. Offer **Use this time**, **Choose another** and **Leave untimed**. If the calendar is unavailable, say so. |
| Starting | “What would you like to ask first?” | Open the relevant conversation or note with the last useful sentence visible. Keep the day’s other work one tap away. |
| Evening | “Did you find a question that sounds like you?” | Offer **Done**, **Partly**, **Move it** and **Leave it**. A partial result can become tomorrow’s starting point. Journal a reflection only when requested. |
| Weekly review | “You wrote the opening question. How did Friday’s conversation go?” | Show the evidence behind the summary. Ask what helped, what got in the way and what to change. Preview one adjustment before saving. |
| Season close | “What would you like to carry forward?” | Compare the original aim with the person’s own account. Offer **Finish**, **Continue** or **Change direction**. Keep prior notes and link back to the coaching chat. |

### When the plan breaks

Ask one neutral question first. “Would it help to change the step, find another time or leave this for now?” Follow the person’s explanation.

| What they say | A useful response | Offer |
| --- | --- | --- |
| “I don’t know where to start.” | “What would you want on the page when you close it?” | Draft just the first line. |
| “I’m worried it’ll sound awkward.” | “Want to rehearse privately with me?” | Try a practice conversation. Send nothing. |
| “I keep putting it off.” | “Would five minutes be enough to get something down?” | A small start with permission to stop. |
| “It’s boring.” | “Would you rather talk it through or work with someone?” | Change the format or invite help if requested. |
| “The meeting ran over.” | “Do you still want to do this today?” | Check the remaining gaps and protect fixed commitments. |
| “I’m exhausted.” | “We can leave today clear. Shall we revisit this another day?” | Pause without adding a backlog. |
| “I don’t want this anymore.” | “What changed for you?” | Close or revise the goal with their agreement. |

If two afternoons were moved, say which two. Ask whether mornings would suit them. If the only evidence is two unchecked boxes, ask what happened. Never infer the reason from silence.

### A learning conversation after a certificate upload

Abdaal’s [STIC study guide](https://aliabdaal.com/studying/how-to-study-an-effective-learning-framework-to-stic-with/) combines practice over time, retrieval from memory, mixing different kinds of problems and grouping related ideas. His [explanation of the Feynman technique](https://aliabdaal.com/studying/the-feynman-technique/) uses a plain-language explanation to expose gaps, then revisits and simplifies them. [His guide to learning a skill](https://aliabdaal.com/studying/how-to-learn-anything-faster/) also recommends isolating the difficult part and seeking feedback.

For Monosapiens, a certificate records a course someone completed. The person decides what they can now do, what they want to practise and whether formal study belongs in their plan.

1. **Confirm the record.** “I read ‘Leading Conversations’ on the certificate. Is that the right course?” Let the user correct the title, issuer and date. Keep the original separate from the summary.
2. **Find the use.** “Where would you like this to make a difference?” Link the answer to a chosen goal, with permission.
3. **Practise from memory.** “Imagine I’m a new manager. How would you explain an open question?” Wait for the person’s attempt before offering an example.
4. **Vary the situation.** “How would you ask it if your colleague disagreed with you?” Identify one difficult part together. Offer a later practice session.
5. **Choose further learning.** “Would feedback on a real conversation help more right now, or do you need a qualification for a particular role?” If asked to compare programmes, check entry requirements, costs and dates against current institution pages. A single certificate cannot establish that an MBA or doctorate is the right next move.

### Reusable prompts for the coaching skill

These original prompts test the [season coaching skill](integration/ms-coach/SKILL.md). Give the coach only the records the person agreed to use for this conversation.

| Situation | Instruction to the coach |
| --- | --- |
| Many ambitions | Reflect the person’s ideas in their own words. Ask which goal gets the first available hour. Keep supporting goals visible and agree what to maintain during a busy week. |
| One chosen goal | Use the goal, reason, available time and recent completed steps. Suggest one observable milestone for this week and one action for the next sitting. Start the action with a verb. If success depends on someone else, name the part the person controls. |
| Plan my day | Check the local date, fixed events, protected time and unfinished commitments. Offer one feasible window with its reason. Show what would be saved and where. If timing is unknown, offer an untimed step. |
| A missed step | State only what the record shows. Ask what changed. After the answer, suggest one adjustment that addresses that particular difficulty. Leave the original plan intact until the user decides. |
| Review my week | Separate confirmed work from calendar plans. Mention one specific change, invite a correction and ask how it affected the original goal. End with one choice for next week. If there is no evidence yet, ask for the person’s account. |
| Practise a skill | Agree on one real situation and let the learner try first. Point to one concrete strength and one gap in their attempt. Offer a second attempt with one condition changed. Ask whether they want to revisit it later. |

## One coaching approach across twelve pillars

These are sample prompts. Let the person choose which part of life to discuss and what, if anything, should be saved.

| Pillar | Opening question | A first step the person could choose |
| --- | --- | --- |
| Faith & Inner Compass | “Is there a prayer or quiet moment you’d like to keep for yourself?” | Set a private evening cue using their own wording. Allow a silent dismissal. |
| Identity & Life Vision | “When did you last feel most like yourself?” | Describe one moment and name a value they want to practise. |
| Health & Longevity | “Is there a routine you’ve already chosen that you want room for?” | Find time for that routine or prepare questions for a clinician. Avoid prescribing activities or interpreting symptoms. |
| Time & Energy | “Which part of tomorrow would you like to keep uninterrupted?” | Choose one task and check the calendar for a realistic opening. |
| People & Relationships | “Who have you been meaning to see?” | Draft a personal invitation. Let the user decide whether to send it. |
| Learning & Development | “What would you like to be able to do without your notes?” | Record a short explanation and identify one gap. |
| Career & Profession | “What would make your next one-to-one useful?” | Prepare one question and a way to ask for feedback. |
| Branding & Authority | “What question do people keep asking you?” | Outline an answer for one specific audience. |
| Work & Opportunity | “Which assumption about this project could you check this week?” | Draft a customer interview question and choose whom to ask. |
| Finance & Wealth | “What would you like a clearer picture of?” | Group selected receipts for review. Leave spending and investment decisions to the user. |
| Lifestyle & Fulfilment | “What would you enjoy even if you never got better at it?” | Leave an afternoon free for a hobby. No score required. |
| Legacy & Stewardship | “Which story would you like someone to remember?” | Record a private memory and choose later whether to share it. |

## How to tell whether the coach helped

These acceptance criteria cover both the planned build and wider design. Check them against the specific version being tested.

| Test | Success looks like |
| --- | --- |
| First use | A new user can describe their goal, next action and timing in their own words, edit the plan and explain what **Save** will do. |
| Several pillars | Save goals in Career and Health. Edit Career. Health keeps its goal, check-ins and task history. The person can identify the primary goal. |
| Realistic scheduling | At 09:00 with a 09:00–10:00 meeting, a 25-minute draft can begin at 10:15. A conflicting 09:30 choice is flagged. A missing calendar gives no false promise of availability. |
| Calendar approval | Saving a dated task creates no event. The desktop asks separately before booking. A newly occupied slot blocks the write. A paired phone cannot book it. |
| Focus timer | Switching tabs changes the visible and hidden totals. Pausing freezes both. Discarding leaves no note. An entire session in another tab is never labelled unproductive. |
| Check-ins | A meal note can be saved without a number. A new reading compares with the original baseline and target. A completed task leaves the measured outcome unchanged. |
| Control of data | The initial draft creates no task or coach chat. A request for ideas identifies the context to share. Saving preserves existing notes. A failed task write is reported separately so a retry can avoid duplicates. |
| Continuity | After reopening on a paired phone, the user finds the same saved goal, task and coach topic. They can mark the task done once and see the update back on desktop. |
| Meaningful progress | Completing a draft counts as completing that step. Only the person can say whether the one-to-one improved. A week with no recorded activity remains open to clarification. |
| Recovery | Someone can postpone, shrink, pause or end a goal without penalty. The next greeting respects that decision. |

In an early usability trial, watch where people hesitate before saving and whether they can find their plan again without help. After a week, ask **“What did you do differently because of this conversation?”** That answer gives the team something more useful to improve than counting how many times someone opened the coach.
