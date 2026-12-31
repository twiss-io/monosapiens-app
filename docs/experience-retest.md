# Mobile and desktop retest

**Keep in private testing.** Of 100 grouped requirements, 29 are verified, 64 remain partial, one failed and six are unverified. Since the previous review, items 24, 44, 49 and 84 moved from partial to verified for the scenarios described below. Verification covers only the stated test. A working control does not establish an end-to-end outcome.

382 Python tests and 76 subtests passed with 50 deprecation warnings. Chromium browser checks used phone and desktop layouts with synthetic data. The 12 rooms were tested at 11 sizes. All 808 control centres in 24 scroll checks were reachable. Comparison checks used a tap on mobile layouts and C on desktop. Physical iOS, Android and macOS tests, a quality review of room materials, and a 30-day retention cohort are still outstanding.

## Voice measurement

Three local Windows runs used synthetic speech with Whisper, the Hermes profile and hooks, Qwen, real task handlers and Kokoro in a temporary vault. Each passed 15 extended checks. The browser routing tests used scripted responses. The speech experiment used the same local model throughout. It excludes microphone and speaker hardware.

| Stage in seconds | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| Acknowledgement from transcription start | 1.24 | 1.20 | 1.87 |
| Tool verified from Hermes hook | 5.51 | 5.36 | 6.87 |
| Confirmed first sentence ready from same hook | 6.98 | 7.00 | 8.42 |
| Additional speech rendering | 4.99 | 5.04 | 6.71 |

The tool and confirmed response share a start time. The acknowledgement is separate. The harness waited for complete model text before speech. Production can stream. The prior 16.4-second test also waited for passive filing, so the timings cannot establish a direct speedup. The 1–2 second useful answer target failed.

## 01 · Identity and daily use

1. **Sculpture and 12 orbiting icons** — Verified. Both captures retain the recognisable sculpture, dark background and orbit. The blue column headings remain.
2. **Aesthetic consistency** — Partial. Reduced competing borders and kept the glass, orbit and blue headers. Several dense room summaries still rely on nested cards.
3. **One personal greeting** — Verified. A single named greeting opens both layouts. The time-of-day question now differs from the composer placeholder. The first-step card is an invitation rather than a second question.
4. **Calendar, tasks and history inform the opening** — Partial. Time, priorities and upcoming items inform the opening. A commitment overdue by at least seven days can trigger a question about keeping, moving or dropping it. Repeated deferrals still need distinct evidence.
5. **One prompt leads to one matching action** — Verified. Simultaneous approval and calendar event now select the same approval question and queue action. Removed the fresh-profile redirect from a daily check-in to setup.
6. **Quiet single recommendation** — Partial. One quieter recommendation with a short explanation. Several quick choices remain visible. A founder usability session is needed to judge this density.
7. **Tour disappears after onboarding** — Verified. Release mode suppresses the persistent invitation even on an empty returning profile. Replay remains under Show me around or by request.
8. **Orbit tied to activity** — Verified. Daily highlights and updated room keys can select up to four icons. This does not measure achievement.

## 02 · Sculpture states

9. **Idle** — Verified. Breathing and fold motion exist in silkMotion.ts.
10. **Listening** — Verified. A directional highlight and head movement respond to the listening state.
11. **Thinking** — Partial. Fine shimmers now accompany the thinking state. Motion respects visibility and reduced motion. Perceptibility during a real conversation still needs a device check.
12. **Speaking** — Partial. The code drives movement from voice state. Perceptual synchronisation needs a speaker test.
13. **Organising** — Partial. The light travels to a visible icon after an update. There is no guaranteed animation during every background write.
14. **Completed** — Partial. Added a completion ripple alongside the nod and highlight. All background save paths have yet to be observed on devices.
15. **Achievement** — Partial. The Atrium tree blooms. A separate milestone transformation on the Overview sculpture was not demonstrated.

## 03 · First minute

16. **Begin without a profile questionnaire** — Verified. The connected phone and desktop fixtures reached the composer directly. The optional welcome remains separate.
17. **First ten seconds** — Partial. Voice and typing controls are visible. The spoken greeting, permissions and time to a listening microphone were not measured.
18. **Business, fitness and family in one sentence** — Verified. The original sentence created Time, Career, Health and People drafts. All four saved with three parent links on emulated phone, Mac and Windows. A simulated failed write and retry left a single copy.
19. **Explain the competition for time and ask one 90-day priority** — Verified. The draft asks which goal comes first over 90 days and explains the time conflict. It does not book time automatically.
20. **Skip internal filing questions** — Partial. Deep work can advance to Time. Uncertain choices and some planning paths still ask for a destination or approval.
21. **Collect profile details gradually** — Partial. Explicit preferences for reply length and coaching can carry over from completed chat history without a setup form. Changes and resets passed synthetic history tests. Broader personalisation needs everyday use.
22. **End-to-end value in 60 seconds** — Unverified. No timed live first-use session with a real model and microphone was completed.

## 04 · Chat, filing and the board

23. **Smaller headers and fewer containers** — Partial. The phone keyboard layout is improved. Both still expose multiple controls and nested panels. Desktop retains a wide conversation header.
24. **Venting stays conversational** — Verified. The exhaustion example stayed conversational. In three final local model runs the response was “That sounds exhausting.” No advice, tasks or passive writes followed. Wider emotional range is covered separately in item 75.
25. **Compact glass receipt** — Partial. Preview, confirm, edit, discard and links exist on supported flows. Multi-item capture still needs review and can take several steps.
26. **Conversation survives a room visit** — Partial. Previous sync tests opened a saved certificate from Chat and refreshed the wall on both. Full spoken context across every handoff is unverified.
27. **Board for explicit notes and recognised multi-topic capture** — Verified. A sleep and completed-book example routes to a board. Basic questions remain in Chat. Prior tests covered 12 folders and partial retry.
28. **Automatic company relationship map** — Partial. A restructuring request draws an editable Work map with a decision and three company branches. Naming a branch saved three items with two links. Two empty branches were skipped. Inferring each director and their authority still needs evidence.
29. **Remember that Alex likes cycling** — Partial. Works as a narrow opt-in for an unambiguous existing contact with no prior interest. This is session-scoped. The default route asks for review.
30. **Recall Alex’s saved interest** — Verified. The general Alex lookup now includes cycling and laksa. A dish-specific query excludes recreation. Tested against a fresh read of the isolated data.
31. **Duplicate, ambiguous name and Undo handling** — Verified. The scoped concierge tests cover these cases. They do not guarantee every possible spoken correction.
32. **Prepare an investment proposal and ask before sending** — Partial. The live model requested missing proposal details and made no write. No proposal was sent. Review and sending with a real recipient remain outside this test.

## 05 · Layout and interaction

33. **One outer glass surface, tonal sections and fine borders** — Partial. A single glass container holds lighter sections and text shadow over Lifestyle. Nested table and detail styling remains visible.
34. **Search fits at the two measured widths** — Verified. All 24 default Records search placeholders fit their computed input text width. This excludes localisation and enlarged fonts.
35. **Contact text and secondary details** — Partial. Names and hints wrap, with full details available by selecting the person. Compact summaries still cap secondary lines.
36. **One primary action and quieter footer** — Partial. The add action is distinct. Both footers still compete for attention with fields, voice, map and pagination.
37. **Safe margins at the tested sizes** — Verified. At 440 × 956, Records has 20px side margins, 71px top and 50px bottom. The Finance editor and board were separately checked with simulated insets. Desktop Records retained 43px sides, 30px top and 26px bottom.
38. **16–20px mobile outside spacing** — Partial. 20px per side on the simulated large phone. Smaller and short landscape screens retain tighter exceptions to preserve working space.
39. **16–24px card padding, 24–32px section gaps** — Partial. Large-phone Records padding is 16.28px and desktop is 21.6px. Compact exceptions and 14px inner gaps remain.
40. **44–48px interactive targets** — Verified. The 24 initial Records screens had no undersized targets among 259 phone and 401 desktop control appearances with visible centres. All 63 header targets also met 44px. A separate scroll test reached the centres of all 808 enabled controls.
41. **Geist 15–17px, serif headings and readable contrast** — Partial. Main inputs use 16px on phones. Many secondary labels, captions and table controls are smaller. The Overview serif is preserved. No complete contrast certification.
42. **Distinct layouts and expandable tables** — Verified. Phone opens to the list and can switch fields. Desktop shows multiple columns, a separate detail pane and table-only mode.
43. **Desktop resizing and reset** — Verified. Pointer drag, arrow keys, Enter and double-click are implemented. Prior desktop interaction tests covered drag, arrow and Enter. Phone uses drill-in instead.
44. **Keyboard shortcuts and comparisons** — Verified. Compared filtered entries in all 12 rooms with C on desktop and a tap on phone layouts. Slash focuses search and Enter opens a single hit. Finance restores focus after unlock. The spoken shortcut still needs a microphone test.
45. **Phone summaries and drill-in** — Verified. The People list opens a contact detail screen. Desktop keeps the selected contact alongside the table.
46. **Swipes, bottom sheets and outside dismissal** — Partial. All 12 rooms returned to the prior view by tapping outside. Swiping down on the Records header closed Finance on a phone simulation. Tablet and screen reader gestures need device checks.
47. **Persistent voice access** — Partial. Room and Records controls exist. Continuous listening while editing, switching screens or using the phone keyboard is unverified.
48. **Device coverage** — Unverified. An emulated cutout is useful for spacing. Physical Safari, standalone mode, Android, hinge screens, enlarged text and screen readers still need device tests.

## 06 · The Atrium and the 12 rooms

49. **Tree growth and seasons** — Verified. The tree keeps milestones, seasons and anniversaries. Persistent flower clusters now grow progressively from three to 30 distinct saved days. This verifies implementation with sample history. Longitudinal use remains open in item 99.
50. **Recently updated entrances** — Partial. Recent entrances consider both the entry date and the edit timestamp. Private data and Finance stay excluded. Unopened remote folders and timezone differences still need coverage.
51. **Doors respond to approaching footsteps** — Partial. Doors begin to slide earlier on the approach. Walking thresholds still differ from direct destination selection. Smoothness needs testing on phone GPUs.
52. **Time of day, light, water, reflections, fabric and foliage** — Partial. Added time-dependent light colour and directional haze to the ten independent rooms. Preserved Faith and Learning lighting in the shared environment. Physical light behaviour, fabric and on-device frame pacing still need review.
53. **Personal memories in the environment** — Partial. Learning frames and Career milestones are particularly visible. Other rooms rely more on dashboard text than on objects.
54. **Faith** — Partial. Reflection dates are visible below the daily panel. Comparing two dated reflections shows time apart. The phone calendar and outside dismissal passed. Daily guidance still needs personal testing.
55. **Identity** — Partial. The Private Atelier label, wardrobe, mirror and principles now agree. Comparing chapters can prompt a reflection on a past decision. Tangible visual evolution over time remains limited.
56. **Health** — Partial. Seven days fit the phone chart. Two dated check-ins show changes in sleep minutes and energy when both values exist. The sample shows 36 minutes more sleep and one point more energy. No cause is inferred. Recovery interpretation needs more evidence.
57. **Time** — Partial. Two completed time blocks can show a duration difference. The clock, calendar and focus tools remain. Overnight and overlapping events were tested previously. Broader attention analysis remains open.
58. **People** — Partial. Comparisons can reveal a shared introducer or company alongside FORM HD and promises. A real model correction changed monthly to quarterly without losing occupation. Complex contact merges need more tests.
59. **Learning gallery and saved credentials** — Verified. Certificates, books, practice and application are represented. Simulated sync reached the wall. Real voice editing still needs validation separately.
60. **Career** — Partial. Roles and stages can be compared between records alongside the ascending company gallery. Seamless climbing through every milestone remains unverified.
61. **Brand** — Partial. The studio compares audience and channel across records. Measuring actual audience response still requires better outcome data.
62. **Work** — Partial. Compare owner or stage for the same company. The region map and decisions remain. A different owner need not mean a delegation took place. Inferring authority changes remains open.
63. **Finance coverage** — Partial. Assets, liabilities and monthly flows are grouped by currency. Balance deltas require matching dated snapshots of the same kind, title, account and currency. Tested edit, reload, privacy and search on both layouts. Bank reconciliation, recurring flows and forex remain outside coverage.
64. **Lifestyle** — Partial. Compare places or activities. The brighter coastal scene now has improved foreground contrast. Legibility during motion needs hardware testing.
65. **Legacy** — Partial. Stories, recipes, letters and lessons can be compared by recipient or collection. Family history and contribution across years still need deeper visualisation.
66. **Distinct interactions and material realism** — Partial. All 12 rooms now have contextual comparisons. Lighting and door motion changed. Repeated panel compositions, some materials and the visual realism of Legacy still need art review. No uniform photorealism claim.

## 07 · Hermes, memory and judgement

67. **Personal understanding** — Partial. Explicit style and coaching choices are read from shared history, with latest preference and reset handling. Tested a year of synthetic history, including attribution. No daily-use cohort or real paired-device history yet.
68. **Correctable inference** — Partial. A live correction changed only the intended cadence and retained contact ID, occupation and tasks. Broader belief correction still needs testing.
69. **General intent and navigation** — Partial. Some commands still depend on phrase patterns in firstWeek, boardData, deskBoard and connected. A free-form chat fallback exists.
70. **Stop treating nightly profile completeness as success** — Verified. The current ms_noticed script uses blocked, overdue, due and completed tasks. A quiet day can produce no observation. It still uses rules.
71. **Separate knowledge from actual progress** — Partial. Gallery tiles now qualify profile coverage as known. Completed work and personal outcomes still require separate evidence. Other views need a complete copy review.
72. **Cross-pillar challenge with evidence** — Partial. Review ranks dated work and personal commitments and links to evidence. The live model recognised exhaustion when challenging a new launch, but did not consistently cite the nearest deadline.
73. **Continuous follow-through** — Partial. Day 1 baseline, 3 start, 7 obstacle, 14 effectiveness, 30 milestone comparison, 60 assumptions and 90 outcomes have dated prompts. The automated check verifies the day headings. It does not prove 90 days of monitoring, replanning or completed action.
74. **Adaptation and restraint** — Partial. A listening request takes priority over coaching. Explicit changes and resets persist through available history. Restricted messages are filtered. Long-term cadence and natural preferences require everyday use.
75. **Advice, execution, support, thinking aloud, commitment and challenge** — Partial. Ran a synthetic spoken task through the real local stack and five text probes on support, speculation, drafts, challenge and advice. The five probes made no writes. Listening improved. Drafting was overly cautious and some advice was generic.

## 08 · Conversational voice

76. **Visual response under 100ms** — Unverified. No end-to-end event-to-paint measurement on either physical device.
77. **Listening indicator under 200ms** — Unverified. Neither microphone permission time nor actual capture readiness was measured here.
78. **First meaningful spoken words within 1–2 seconds** — Failed. In three Windows runs the first cue bytes reached memory 1.20–1.87s from transcription start. After the Hermes hook started, tool verification took 5.36–6.87s and the confirmed opening sentence was ready at 6.98–8.42s. The remaining speech took another 4.99–6.71s to render. No physical microphone-to-speaker measurement.
79. **Stop speaking within 300ms** — Unverified. Automated interruptions stopped scheduled playback and late callbacks. A physical speaker and microphone are needed to measure the 300ms target.
80. **Background plan, interrupt and correct** — Partial. The pending-plan tests covered answering, cancelling and changing voice, preserving drafts, discarding late results and approval. These were simulated browser turns. Natural interruption during real speaker playback remains unverified. When the server supplied only a cue and text, the simulated device spoke the answer once and resumed listening in all four Chat and Overview scenarios.
81. **Voice changes pace and detail by situation** — Partial. Prewarmed neutral acknowledgements and the exact confirmed sentence “Task saved.” on Windows. The full date was intelligible in a Whisper round trip. Speech rate is still fixed.

## 09 · Weekly meeting

82. **Open on request and approach the tree** — Partial. The tree opens the report on request. Data now refreshes across rooms, including unvisited ones. An entire narrated meeting with a physical microphone still needs verification.
83. **Week at a glance** — Verified. The weekly report shows a seven-day chart and all 12 rooms with Finance masked. The chart labels counts as entries. Both viewports opened a result from the report.
84. **What moved forward** — Verified. The weekly review compares completed work counts and finished block minutes against the prior week, with links to available evidence. Checked fixture data and opening the source record.
85. **What slipped** — Verified. An older open Work review survived the seven-day filter. Both views use the same checks for dated commitments, including past-due items. A due date prompts a question about the status.
86. **What I noticed** — Partial. Two adjacent weeks of completions and focus time support the observation. Longer trends and cause still need more evidence.
87. **What I would challenge** — Partial. Ranks work and personal dates with a preference for the same day, then close dates within two days. A possible trade-off invites review. It does not establish a real time conflict or delegation authority.
88. **Next decisions ready for approval** — Partial. Review links now open the source record in both layouts. The next step still needs the user to choose the change. Complete hands-free approval through follow-up remains open.
89. **Shared visibility rules** — Verified. Weekly review, recent door lights and tree blossoms now use a shared visibility check. Nested and top-level hidden, archived, private, guessed and unconfirmed rows, filed-away entries and Finance are excluded. Tested restricted records and duplicate handling.

## 10 · Simplification

90. **Hide repeated tours, classification and confirmation** — Partial. No persistent tour invite in the release. Draft review remains deliberate for multi-record writes and unknown owners.
91. **Remove duplicate navigation** — Partial. Removed a duplicate Explore the pillars shortcut on empty days. Overview, Chat and Atrium remain. Some shortcuts elsewhere still overlap.
92. **Keep Connections secondary** — Verified. No primary globe tab appeared in either Overview capture. It remains available on request.
93. **Hide manual board management and extra controls** — Partial. Ordinary conversation does not require a board. Map shortcuts, nested borders and multiple footer actions persist.
94. **Avoid generic prompts and unexplained percentages** — Partial. The gallery labels known profile coverage. Generic prompts still appear where no specific evidence is available.

## 11 · Retention and release

95. **Daily conversation in 10 seconds to 3 minutes** — Partial. Short paths are available. End-to-end completion time with a real founder has not been measured.
96. **Weekly meeting in 10–20 minutes** — Partial. A compact agenda exists. The proposed meeting experience has not been completed in a real session.
97. **Atrium at leisure** — Partial. All 12 rooms opened on both layouts. Sustained exploration and meaningful accumulation over years remain untested.
98. **One memory shared across all three experiences** — Partial. The confirmed Alex and weekly data discrepancies passed regression. The Atrium now requests the full review dataset instead of relying on visited rooms. End-to-end propagation on a real paired Mac and phone still needs proof.
99. **30-day relationship and retention** — Unverified. No longitudinal user study. The original subjective ratings cannot be replaced with evidence-based new scores.
100. **Development priority** — Partial. Foreground replies, emotional restraint, data quality, navigation, room comparisons and lighting received changes. Voice delay, direct device checks, visual quality and long-term evidence keep this in private testing.
