# HUD redesign to the Jem OS / Monosapiens mockups

Date: 2026-12-07. Status: approved ("sure go ahead"), option A.

## Intent
The pages work (2026-12-07 build) but the user doesn't like their look. They supplied mockups for every page,
for onboarding and for the level-up moment. Standing rule (memory: reference designs mean exact): reproduce
each mockup's layout, sections and visual style faithfully; ambient motion only, no parallax.

## Decisions (user)
- **Option A**: every panel from the mockups is present. Panels with a real data source are live; panels
  without one show an empty state that says how to fill it ("Connect Xero to see revenue", "Add your first habit").
  No fake numbers. New data stores (habits, routines, goals, milestones, risks) come later, page by page.
- Name stays **Monosapiens** (mockups also say "Jem OS"; the first Home mockup uses Monosapiens).
- Mockup per page (picked by me, user agreed): Home = level-up image layout (normal state + celebration);
  Chat = "ESPE Product Roadmap" (list · thread · context panel); Life OS = pillar ring + Daily Check-in, Habits,
  Routines, Goals, This Week; Business = "Ecosystem Command Centre"; Projects = "Portfolio Overview" with graph;
  Calendar = week grid + Today's Agenda + AI Scheduling; Tasks/People/Knowledge/Automations/Plugins/Settings =
  the grid-image versions.
- **Onboarding** = the 6-step flow (Welcome · Unify Your World · Build Your Personal OS · Set Your Goals ·
  Meet Your AI Co-Pilot · You're All Set). Shown on first run (no profile `onboarded:` date) and from Settings.
- **Level-up** = the "Skill Level Up! / Accomplishment Unlocked / New Rewards / Next level" overlay, replacing
  the small LEVEL UP banner.

## Constraints
- Keep every existing behaviour and route (pages_api, CAS writes, shared chat, model switcher). This is a
  presentation rewrite: page modules re-render with the mockup layout on the same data calls.
- One avatar pose exists (server/hud/assets/avatar.jpg); mockups use several. Use the existing pose; other
  poses are a later asset task (needs the user's OK to generate).
- Sidebar, header (level, streak, bell, initials), chat bar with model pill, and the Connected Sources dock are
  shared chrome and already match the mockups; the dock becomes live per page later.

## Data mapping (live vs empty)
- Live today: tasks, people, projects (name/status/notes/tasks), ventures (ecosystem), pillars (% known, levels
  from XP ledger), journal, north star/season, notes, memory, files, chats + messages, automations, calendar
  (when Google is connected), connectors/skills/tools/MCP, models, keys, system.
- Empty state for now: revenue/pipeline/margins/team, Life Score/energy/habits/routines, focus hours/conflicts/
  travel buffers/AI rescheduling, project risks/dependencies/milestones/team, contact counts by company,
  "time saved".

## Onboarding writes
- Step 2 (connect): buttons open Settings/Plugins targets; nothing written.
- Step 3 (focus areas): `00-core/profile.md` frontmatter `focus: Health, Learning, …`.
- Step 4 (goals): appended to `00-core/current-season.md` as `- [ ] goal` lines.
- Step 6: `profile.md` `onboarded: YYYY-MM-DD`.

## Order
1. Shared page kit restyle + Onboarding + Level-up
2. Home (normal state matching the level-up mockup's base layout)
3. Chat · Tasks · People
4. Life OS · Business · Projects · Calendar
5. Knowledge · Automations · Plugins · Settings
Each step: build, deploy, screenshot side-by-side with its mockup, fix until it matches.

## Addition (2026-12-07): game moments (docs/design-refs/game-moments.png)
User: "get this in as well, also do up all the page please". Placement (my call; mockup sidebars have no new items):
- New Connection Discovered → overlay moment when a new person card appears.
- Achievement Unlocked → overlay + "Your Achievements" strip on Life OS; achievements are computed from real data
  (First Steps = onboarded; Consistent Learner = 7-day streak; Project Catalyst = 3 projects; Knowledge Explorer =
  5 notes in a week; Strategic Thinker = 10 journal entries). Seen achievements stored in profile `achievements:`.
- Weekly Boss + Campaigns → Life OS "Quests" tab; empty states until set (stores come later, option A).
- Your Party → People page hero (real people). Inventory → Knowledge "Inventory" tab (real counts).

## Addition 2 (2026-12-07): more pages (design-refs: missing-pieces, knowledge-fog, checkin, chronicle, agent-guild, command-centre, game-moments-2)
The mockups' sidebars add four pages; added to the sidebar in this order: Home, Chat, Check-in, Life OS, Chronicle, Business,
Projects, Calendar, Tasks, People, Knowledge, Automations, Agent Guild, Command Centre, Plugins, Settings.
- Knowledge opens on **Knowledge Fog / Missing Pieces**: pillar "% known" as the map, gaps = lowest pillars and their unanswered
  onboarding questions; "Teach Monosapiens more" asks the next question. Notes/Inbox/Memory/Files/Inventory become tabs.
- **Check-in** page: morning + evening ritual, mood, energy, "What happened today?" (writes the journal), habits (empty), pillar
  reflection (today's XP by pillar), streak, today's progress.
- **Chronicle**: timeline built from the journal, projects, people and activity; "Next chapter" = north star.
- **Agent Guild**: Monosapiens's skills shown as agents (usage from Hermes), detail panel, "Assign task" → chat.
- **Command Centre**: operations board (automations running/paused/failed, approvals, recent activity feed, chats).
- Achievement Vault / Campaigns list / Party / Inventory variants: same data as before, laid out per game-moments-2.

## Addition 3 (2026-12-08): the game kit (decided with the user: "for those that are able to code out go ahead")
Art must be universal: every person's projects, people, ventures and pillar data differ, so no art is made for one
person's content. Two layers:
- **Code kit** (`server/hud/game.css`, loaded last; `MS.reward` in kit.js): ornate gold-corner panels, banner titles,
  gem tabs/buttons, glowing XP bars, rarity classes (.r-rare/.r-epic/.r-legendary), "uncharted" empty states, gold
  sidebar icons, floating reward text. Shared classes are restyled, so every page upgrades at once.
- **Realms** (three.js background in index.html, `setRealm(page)` called by the router): each page has its own nebula
  palette and slowly turning crystals. Ambient motion only, no parallax.
- **Generated art (next, via Codex image generation, user's choice)**: only universal assets: 12 realm backdrops,
  12 pillar islands, ~30 game icons, 4 rarity badge frames + symbols, ~10 agent archetypes (skills map to one by
  keyword), ~9 category covers (user content picks one by tag), 3 boss tiers. Plus one per-user avatar made at setup.
- Rewards (+XP floats) appear only for XP that is really logged; HUD actions don't log XP yet (game-loop decision pending).
