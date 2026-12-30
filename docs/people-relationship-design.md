# People · finding someone by what you remember

The connected People room now shares contact profiles with the vault and Hermes. Overview can preview a supported introduction, confirm it, find the person from partial clues and recall a promise. The directory includes relationship details, groups, filters and optional FORM HD fields. Money and Health have an explicit reveal on connected profiles and are excluded from the directory and ordinary entity context. Free text is still visible wherever it is saved. The offline preview uses fictional data.

The research and target design below cover further work. Old room notes remain separate until reviewed. Multiple simultaneous promises, a full encounter history and general multi-hop relationship queries remain open. See the [cross-room audit](hermes-room-audit.md) for testing and installation limits.

## The product decision

Use FORM HD as six optional topics for remembering a person. Use relationships, meetings, organisations and commitments for finding them. Keep a single profile across People, Overview, Chat, Work, Career, Time and the board. A person can be both a friend and an investor, can change jobs, and can be introduced by different people in different contexts.

### Evidence and implications

| Evidence | What to borrow | What to avoid |
| --- | --- | --- |
| [FORM HD practitioner example, in Thai](https://amonsrion.blogspot.com/2013/09/form-hd.html) | Family, Occupation, Recreation, Money, Health and Dreams as prompts for facts a person has shared | The prospect qualification framing. This is a mnemonic, with no validated score for closeness. |
| [Monica](https://www.monicahq.com/en/features/) | Important dates, family links, notes, calls and gifts in context | A long form to complete after each meeting |
| [Dex](https://getdex.com/docs/ai/copilot) and [its contact workflow](https://getdex.com/docs/workflows/manage-your-contacts) | Natural-language updates, reminders and overlapping groups | A graph as the only way to look up a person |
| [Attio relationships](https://attio.com/help/reference/managing-your-data/attributes/relationship-attributes) and [Affinity introductions](https://support.affinity.co/s/article/Find-warm-introductions-to-a-target) | Two-way navigation and evidence for introduction paths | Treating two attendees at the same event as close colleagues |
| [Apple Smart Lists](https://support.apple.com/guide/contacts/adrbk1005/mac) and [Google Contacts](https://support.google.com/contacts/answer/7078226?hl=en) | Saved filters and a duplicate review step | Forcing one folder per person or merging on name alone |
| [Re-Finding Found Things](https://arxiv.org/abs/cs/0310011) | People can locate a source and then browse within it. Show the matching encounter and let the user narrow by attendee, organisation or date. | Claiming this exploratory study proves a preferred CRM design |

Product documentation demonstrates available features. It does not measure how often founders use them. Validate the recommendations with retrieval tasks using real participants before treating them as settled.

## Current code and integration gap

- [Hermes guidance](../profile/skills/monosapiens/ms-people/SKILL.md) and the [person schema](../profile/plugins/monosapiens/schema.json) already name the six topics. The schema also supports a circle, cadence, organisations, role and birthday. Existing text should survive migration.
- [Vault person reader and writer](../server/vault_api.py) expose selected fields, notes and an optional connection payload. Preserving extra frontmatter during edits does not make those fields searchable through the contact API. The current list reader walks person files. Avoid doing that per keystroke.
- [People tree](../ui/monosapien/planning/day/peopleTree.ts) stores a single introducer, favourite dish, birthday, reminders, archive state and yearly figures in the connection payload. Exact name collisions ask for clarification here. [Entity lookup](../server/entities.py) accepts names and slugs as well as IDs. Resolve ambiguity consistently before any write.
- [Connected room records](../ui/monosapien/planning/day/laneRecords/records.js) use vault notes. [People columns](../ui/monosapien/planning/day/laneRecords/roomColumns.js) read room fields such as group, favourite, promise, birthday and next contact. The offline demo uses local storage. These surfaces need explicit identity links. A room note can be an encounter, not necessarily a new contact.

## Example, with fictional data

“At the KL founders dinner, Maya Lim introduced me to Alex Tan from Northstar. He's into cycling and wants to open a design school. I promised to send him the deck by Friday.”

1. Extract the speaker, introducer, person, organisation, city, event, interests, aspiration and a promise owed by the speaker. Resolve Friday in the user's timezone and display the full date before treating it as due. Do not infer when the dinner took place.
2. Match against existing people. If two Alex Tans remain plausible, show just the differences in the small glass preview. Ask one question. Allow “neither, new person”. Leave the draft untouched until resolved.
3. Show a short preview in the current surface. “Alex Tan · Northstar. Met through Maya in KL. Cycling, design school. You owe Alex the deck by Fri 8 Jan.” Supply the date only when resolved. Use the existing save policy and offer correction and undo. Never send the deck automatically.
4. “Who was the cyclist Maya introduced me to in KL?” finds Alex with the matched evidence and source. “What did I owe him?” resolves to the selected Alex in this conversation. Clear that reference when the person or conversation changes.
5. Before a confirmed meeting, show the last meaningful interaction, the open promise and one relevant topic. Afterward ask once if anything changed. A scheduled meeting alone never counts as an attended meeting.

## What to retain

| Topic | Examples | Handling |
| --- | --- | --- |
| Family | Partner, sibling, important date | Keep a mention as text unless a real person is resolved. Avoid creating profiles of children by default. |
| Occupation | Company, role, expertise, market | Record each affiliation separately with dates. Search former roles too. |
| Recreation | Interests, favourite food, preferred places | Retain useful specifics and corrections. A mention of a restaurant does not establish preference. |
| Money | Explicitly shared financial goal | Private, opt-in. Keep separate from Jeremy's budget for time or gifts. Never estimate wealth. |
| Health | An explicitly requested accommodation | Ask before storing sensitive information. Keep the minimum useful detail. Do not infer diagnoses. |
| Dreams | Ambitions, interests for future collaborations | Keep the person's own stated intent with date and source. Do not convert it into Jeremy's task. |

Skip empty sections. Avoid scores for completeness, personal worth or relationship strength. Sensitive details are excluded by default from general indexes, shared boards, proactive suggestions, audio, lock-screen previews and model context. The user can explicitly open them privately. Treat conversation transcripts, generated summaries, indexes and cached previews as additional copies when implementing removal. Explain retention limits.

## Proposed data contract

Keep the existing vault authoritative. Add stable per-vault person identifiers that survive renames, plus a rebuildable local search index. Use the existing entity ID if stable. Otherwise assign an immutable ID and maintain old paths as aliases. No graph database is required for this first version.

| Record | Fields and rules |
| --- | --- |
| Person | person_id, display name, aliases including alternate scripts and pronunciation, primary circle, optional preferred contact channel, cadence, archive state, version. Multiple explicit tags and contact methods. |
| Affiliation | person_id, org_id, role, region, valid_from, valid_to, source_id. One entry per role. |
| Relationship | from_id, type, to_id, event_id, valid dates, source_id. Store one directed introduction and derive its reverse. Keep separate introductions. Avoid duplicate mirror writes. |
| Encounter | event_id, participant IDs, kind, place, occurred_at and precision, recorded_at, timezone, attended state, duration, source_id. Link the original note once. |
| Fact | fact_id, person_id, topic, value, source_id, observed_at, visibility, confirmation, supersedes. Support multiple current interests. A correction supersedes only the relevant fact. |
| Commitment | item_id, owner_id, beneficiary_id, action, due date or unresolved phrase, status, source_id, linked task ID. Distinguish what I owe them from what they owe me. |
| Personal plans | person_id, year, hours target, actual hours, spending target, actual spending, currency. Separate user plans from person facts. Track manual totals separately from derived totals until reconciled. |

### Safe migration and writes

1. Inventory person files, legacy connection payloads, referenced organisations, linked events, People notes and photos. Start with a dry-run count of unique links, unmatched records, conflicting facts and ambiguous names. Use a disposable vault first.
2. Read old and new fields during migration. Map dish and favourite to the same preference. Map by to an introduction edge. Keep last_met distinct from lastContact. Preserve month/day birthdays without inventing years. Keep raw original notes and opaque fields.
3. Match explicit person links first. An exact verified contact method is evidence, but shared numbers and inboxes need review. Names, aliases, companies and context generate candidates. Never silently merge same-name contacts. Allow side-by-side review, undo and redirect old IDs after confirmed merges.
4. Resolve a capture once into a versioned proposal with an idempotency key. Commit only confirmed changes under the current user's permissions. Journal the affected records for recovery and undo. A failed write must not show “Saved”. On a version conflict reread, preserve the draft and show only changed fields.
5. Reference one person ID from room notes, links, board nodes, reminders and tasks. Update the local index and invalidate the Overview summary after successful writes. Keep private fields out of list responses. Verify the same record reopens from another authorised session.

## Finding people

Default to one search box and a short list of items needing attention. Show suggested filters after typing. On mobile, use a compact result with the person's name, organisation and one line explaining the match. Desktop can show last meaningful contact and next action alongside. Keep the full profile one tap away. Show a one-hop relationship view on request.

- Search Unicode names and aliases, contact methods, confirmed roles, locations, event names, notes, interests and explicit introduction paths. Disambiguate the location of a meeting from where someone lives.
- Parse queries into constraints and text. Apply access and archive filters first. Require evidence for each hard constraint. Prefer exact matches to fuzzy text. If evidence is missing, label partial matches and ask which condition to relax. Never invent a relationship. Distinguish “Maya introduced Alex to me” from “I introduced Maya to Alex”.
- Use indexed lookup and full-text search before adding semantic retrieval. Return paginated results with a matched snippet, date if known, and source link. Do not send all contacts to a model. Rebuild the index after imports or external edits, and clear stale entries on merge, deletion or access changes.
- Saved views should include promises due, upcoming birthdays, reconnect by chosen cadence, people in a city, and people met through a particular person. Let Jeremy mute, snooze and archive. Only show a proactive suggestion when there is evidence and a useful next step.

## Build order and acceptance

1. **Identity and links.** Read-only joined profiles first. Verify preservation, duplicate handling, renames and archive restoration. Repeating the migration or retrying a save creates zero extra people or tasks.
2. **Capture and recall.** Add safe proposal writes and source-linked search. Test a name-free query, two Alex Tans, changing companies, Mandarin and English aliases, a meeting with several people, an uncertain Friday, and correction of a single hobby. Verify access from Chat, Overview and People.
3. **Follow-through.** Add private pre-meeting briefs and one weekly digest. Cancel a meeting, close a promise, snooze a relationship, revoke a source and verify the suggestions disappear. No outreach without approval.
4. **Measure with users.** Give participants a sample directory, then ask them to find a person without their name, explain the match and retrieve an outstanding promise. Record success, false matches, time, clarifications and corrections. Benchmark 1,000 and 10,000 synthetic profiles separately. Target a warm local first page under 250 ms at p95 and zero wrong-person writes in the collision suite. These are proposed targets, not measured results.
