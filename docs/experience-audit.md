# Monosapiens experience review

This covers the feature branch working copy. The screenshots show fictional records. The interaction checks use a browser and temporary vault. They cannot certify device hardware or a live model.

## Daily use

| Item | What changed or was verified | Check |
| --- | --- | --- |
| 1. Recognisable Overview | Preserved the animated sculpture, 12 orbiting icons, chat, glass and blue table headings. Softened the brown setup prompt. The global Connections view remains optional. | Overview fit at 14 sizes, density with 110 events |
| 2. First conversation | Start at Overview on the connected experience. The optional welcome offers typing. Returning users can replay the tour without a persistent invitation after activity. | First day, arrival guide, Mac onboarding and reminders |
| 3. First goal | A clear suggestion such as Deep work proceeds to the Time step. Back allows correction. Check the destination when uncertain, then approve before committing. | Mouse, touch, keyboard, both Back routes and single save |
| 4. One useful prompt | Calendar, tasks and plan reviews inform the question. The entire prompt and chevron now take the same action. A quiet day no longer gets an arbitrary rotating task. | Overview, strategy signals, quiet hours |
| 5. Chat continuity | Retained Main chat, history, draft recovery and explicit send. Condensed the short keyboard layout so the journal receipt fits. | Chat, journal, reply panel, recovery at 320px |
| 6. Thought board | Existing board opens for note requests and recognised multi-pillar updates. Ordinary questions stay in chat. Review, change a destination or discard before saving. | Board at 280px and wider, multi-topic routing, partial retry and real temporary folders |
| 7. Visible filing | The glass receipt identifies the destination. A brief light travels toward an updated icon on return when motion is enabled. Existing listening, thinking, speaking and confirmation motion stays in place. | Simulated phone filing, edit, discard, confirmed single save, live directory refresh |
| 8. Quick saves | Optional for one session and only a narrow first-interest statement for a single known person. An existing interest requires review. Ambiguous names prompt a question. Undo uses existing record history. Other writes retain their approval paths. | Concierge tests for opt-in, uncertainty, duplicate, undo and ambiguous contacts |

## Room experience

| Item | What changed or was verified | Check |
| --- | --- | --- |
| 9. Phone margins | Full-bleed scenery and inset controls. The embedded Atrium takes the larger host or child safe area once. Target margins add 12px above and 16px below, with responsive side gutters and tighter short-screen layouts. | Simulated 440 × 956 with 59px top and 34px bottom, empty vault and sample records |
| 10. Readability | Geist in editing and Records surfaces, 16px mobile text inputs, larger main actions, wrapping titles, shorter list previews and a smaller chat portrait when space is limited. | Keyboard and selected control hit tests. Small labels and compact controls still need accessibility review. |
| 11. Retrieve a record | Phones start with a list. Fields opens the column view. Desktop keeps the table and details visible together. Drag the divider or use arrow keys. Enter or double-click resets it. Wider touch devices paginate groups by available height. | 12 rooms at 11 sizes, drag, keyboard, desktop and paired phone sync |
| 12. Dismissal | Tap uncovered room space to return from Insights. Tap outside Records to return to the previous screen. A drag crossing the panel edge must leave Records open. Fixed Faith reading actions intercepting Records with and without data. | All 12 rooms, including the separately implemented Learning wall |
| 13. Living Atrium | Time-of-day lighting, warm door lights for eligible entries dated today, and tree bloom for recorded milestones. A door shows the record date, so a backdated edit need not light it. Private, archived, inferred and Finance rows are excluded from those signals. | Milestone and exclusion tests, room navigation. No streak penalty. |
| 14. Different room purposes | Preserved each existing room and its tools. No replacement gallery or guide robot. | Explore, Insights and Records captures for every room. No fresh photorealistic rebuild. |

The 12 destinations checked were Faith for reflections, Identity for values, Health for check-ins, Time for blocks, People for relationships, Learning for credentials, Career for milestones, Brand for drafts, Work for decisions, Finance for private targets, Lifestyle for experiences and Legacy for stories.

## Intelligence and execution

| Item | Implementation | Limit |
| --- | --- | --- |
| 15. Personal guidance | Updated Hermes instructions for listening, preferences, corrections, dated evidence and one useful challenge. The scheduled review uses blocked, due and overdue work. | These rules guide the model. They do not train a new model or guarantee understanding. A custom profile can retain its own instructions. |
| 16. Follow-through | Eligible 90-day plans get prompts on days 1, 3, 7, 14, 30, 60 and 90. Explicit changes, results and higher priorities take precedence. | Tested dated signals and plan execution. These are review opportunities, not seven new calendar events. |
| 17. Weekly meeting | Chat and the tree use a shared agenda for recorded outcomes, pending and upcoming follow-ups, applied learning or completed focus time. Planning signals flag competing commitments. | Entries need dates and supporting fields. The app cannot establish a real-world outcome from an appointment or profile percentage. |
| 18. Voice | Kept the background planner. Reduced the first audio scheduling buffer from 45ms to 22ms. Reply speed separates server stages from client scheduling. | Tested streamed and fallback paths, interruptions, stale replies and cancellation with test inputs. Scheduled playback differs from first audible speech. |
| 19. Packaging | Rebuilt the two cockpit pages, refreshed checksums, included the scheduled review script in updater lists and preserved custom copies. | Verified 27 payload files against the manifest and checked the archive. The Mac installer has not run on a physical Mac here. |

## Remaining release checks

- Run on a physical Pro Max in Safari and from the Home Screen, including landscape, keyboard, text enlargement and browser bar transitions. Check a small Android phone and a foldable with a real hinge. Width emulation does not exercise these conditions.
- Pair a clean Mac and phone, then repeat a five-minute spoken session with live Hermes. Measure visual acknowledgement, microphone readiness, first meaningful *audible* speech and barge-in. The intended targets of 100ms, 200ms, 1–2 seconds and under 300ms respectively remain unverified.
- Check long-term behaviour with consented history. Test a correction, a dismissed suggestion, a changed plan and a day when the user only wants to be heard. Complete a review after an actual week.
- Assess sustained 3D frame pacing, thermal behaviour, screen reader navigation, full text scaling and each room's art direction on devices. A scripted layout pass cannot establish these.

## Reproduce the focused checks

From the project root, with the cockpit dependencies available and MONOSAPIENS_TEST_PYTHON pointing to the project Python environment, run the following after rebuilding both pages.

```sh
node ui/monosapien/planning/integration/test-concierge.mjs
node ui/monosapien/planning/integration/test-lane-board.mjs --real-vault --phone --room-taps --safe
node ui/monosapien/planning/integration/test-lane-board.mjs --real-vault --sync
node ui/monosapien/planning/integration/test-lane-board.mjs --real-vault --phone --all-rooms
```

The real-vault switch uses the application handlers with an isolated temporary directory.
