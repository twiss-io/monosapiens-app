# HUD app pages: everything Hermes's interface does, in Monosapiens

Date: 2026-12-07. Status: draft for approval.

## Intent

A person who installs Monosapiens should never need Hermes's own interface (its web dashboard or desktop app). Hermes stays installed as the invisible engine (a background service); the HUD is the only app. Today only Home, Chat, Plugins and Settings work; Projects and Knowledge open a blank Hermes dashboard frame, Business, People and Automations do nothing, and Life OS, Calendar and Tasks are small pop-up panels.

The user's words: "if we dont have hermes on the computer, we should have all the interface hermes have on this hud right?", "it should be able to do both right add in those pages itself (CRUD) or through the chat instead", "i want everything that hermes has but in our version instead … take for example ElevenLabs they are one whole page itself", and on approving the sitemap: "make sure whatever hermes in terms of in their ui we should potentially have it as well if ne need it".

## Goals

1. **Real app layout** like ElevenLabs: the sidebar stays; each item swaps the whole main area to its own page with a header (title, tabs, search, primary "New …" action), a list or grid, and a friendly empty state that offers both "Add" and "Ask Monosapiens".
2. **Both ways to change things**: every life page has create / edit / delete in the page itself, and anything said in chat lands in the same place. Page and chat edit the same files, so they can never disagree.
3. **Parity with Hermes's interface** where it's useful to a person (see the coverage table). Anything left out is listed as left out, with why.
4. The chat bar stays at the bottom of every page, so "ask instead of click" is always one step away.

## Non-goals

- No rewrite into a web framework. The HUD stays plain HTML/JS served by the voice server.
- No Hermes developer pages: Docs, raw Logs streaming of every subsystem, Git, local model hosting, peer/kanban fleets, desktop-plugin halves. (Settings → System shows health and recent errors instead.)
- No multi-user or team features.

## Anti-goals (would make this a failure even if it works)

- A page edit and a chat edit that disagree, or Monosapiens later "fixing" a page edit back.
- A page that silently fails: every save shows success or a plain reason.
- Losing the HUD's look: pages use the existing glass/gold style (the Plugins and Chat pages are the reference).
- Secrets on screen: keys and tokens are write-only in the UI (shown as "Saved").

## Constraints

- **Storage = the vault** at `~/monosapiens` (path from `server.yaml` `life.vault`), in the formats `profile/skills/monosapiens/ms-vault/SKILL.md` defines. Pages must read and write exactly those formats.
- **Rule change**: ms-vault currently says "The HUD reads it; only you write it." This becomes "The HUD and you both write it, in these formats; re-read a file before editing it." All skills that write the vault must re-read before writing (no cached copies).
- **Hermes access, no dashboard**: the always-running Hermes API server (127.0.0.1:8642/p/monosapiens) already serves sessions (`/api/sessions` list/create/get/patch/delete/messages) and jobs (`/api/jobs` list/create/get/patch/delete/pause/resume/run), `/v1/skills`, `/v1/toolsets`, `/v1/models`. Everything else goes through Hermes's own Python via the existing helper pattern (`install/hermes_admin.py`, `install/models.py`), which calls the same functions Hermes's dashboard uses.
- All `/api/*` routes stay behind the HUD token. New write routes validate input (no line breaks into files, ids matched to `[A-Za-z0-9._:/@-]`, file names derived from names safely, never a path from the client).
- Pure helpers get unit tests first (pattern: `tests/server`, `tests/install`, `tests/profile`).

## Approaches considered

- **A. Extend the HUD (chosen).** App shell around the existing HUD; Home is today's screen; each page its own JS file under `server/hud/pages/`. Keeps the design, ships page by page. Cost: careful structure so one 1,600-line file doesn't grow into 5,000.
- **B. Rebuild in React or similar.** Cleaner long term; a full rewrite of a working, carefully designed screen, and nothing new to use for a long time. Rejected.
- **C. Life pages only, Hermes dashboard for the rest.** Least work; fails the goal (needs Hermes's UI, looks like another app). Rejected.

The user approved A and this sitemap ("sure looks good").

## Sitemap and what each page does

| Page | Tabs / sections | Create / edit / delete | Hermes pages covered |
|---|---|---|---|
| **Home** | Today's HUD, unchanged | (as today) | |
| **Chat** | Conversations list (left), thread (right); search | New chat, rename, delete, switch. The shared HUD+voice+Telegram conversation is pinned at the top as **Main** (can be renamed, not deleted). Separate chats are extra conversations in the same profile | Chat, Sessions |
| **Life OS** | Pillars grid · North star · Current season · Journal | Edit pillar why/goals/current state, answer onboarding questions, edit north star and season, write/edit a journal entry | Profile Builder |
| **Business** | Your ventures (from `00-core/ecosystem.md`) | Add/edit/remove a venture and its items | |
| **Projects** | Board: To do · Doing · Done | Add/edit/move/delete projects; link tasks to a project | |
| **Calendar** | Day · Week · Month | View synced Google events; add/edit/delete events (written to Google through Hermes's google-workspace skill); "Connect Google" when not linked | |
| **Tasks** | All · Today · Starred · Done; filter by tag/project | Add, tick, untick, edit, star, delete | |
| **People** | All · by circle; card view | Add, edit (circle, last met, notes), delete | |
| **Knowledge** | Notes · Inbox · Memory · Files | Notes: add/edit/delete markdown notes per pillar; Inbox: file or delete captures; Memory: view/edit/forget what Monosapiens remembers; Files: browse and upload into the vault | Files, Memory |
| **Automations** | Scheduled · Webhooks · History | Create (plain-language schedule + what to do + where to deliver), edit, pause/resume, run now, delete; webhooks create/delete; run history with results | Cron, Webhooks |
| **Plugins** | Connections · Connectors · Skills · Tools · Add-ons · MCP | (exists) plus: **Connectors**: all of Hermes's app connectors (54 today: Notion, Linear, Jira, Asana, Airtable, ClickUp, Calendly …) with search, status, Connect (opens the app's sign-in in the browser), Rename, Disconnect, multiple accounts per app; install/remove skills from the hub; add/remove MCP servers; channels (Telegram etc.) and pairing codes | Plugins, Skills, MCP, Channels, Pairing, Connectors |
| **Settings** | Models · Voice · Keys · Profile · Usage · System | Models (typing/voice; exists), voice and ElevenLabs (exists), API keys (write-only), your profile (name, timezone), usage and cost, system health (Hermes, gateway, voice server status, recent errors), restart services | Models, Config, Env, Profiles, Analytics, Logs, System |

Hermes pages deliberately not mirrored: **Docs** (link out instead), **Profiles** (Monosapiens is one profile; switching profiles is a developer feature), raw **Logs** (System shows recent errors only).

## Chats and memory

- **Main** is the one conversation shared by the HUD, voice and Telegram (built 2026-12-07: `~/.monosapiens/chat/thread.jsonl` + the plugin's `pre_llm_call` hook).
- **Separate chats** are extra Hermes sessions in the same Monosapiens profile, so they share everything the profile knows: long-term memory, the vault, skills. They also receive Main's recent context (the same hook already covers HUD sessions), so "as I said this morning" works in a topic chat. Their own messages are **not** written into Main, so topic chats don't clutter it or Telegram.
- User's words: "it should be pinned as mains, while the user should be able to start seperate chats (in the same profile right so it has the same shared memory, being able to edit/rename etc as well".

## Connectors

- Source: `hermes connectors list | accounts | connect <app> [--alias] | rename | disconnect` (Hermes 0.23.6), which "connect the app accounts Hermes uses through Nous Portal". The HUD runs on the same Mac, so Connect can start the browser sign-in directly.
- They depend on a **Nous Portal** sign-in. The person is signed in to Claude and ChatGPT only today, so the Connectors tab must detect that and offer "Sign in to Nous Portal" first (via Setup's subscription sign-in), not a dead Connect button. Builder: confirm how `connect` behaves without Nous Portal before designing that state.
- User's words: "we should also have the plugin page to show all hermes connectors as well and possbily allow the user to connect to them".

## New vault formats (none exist yet)

- **Projects**: `00-core/projects.md`, one section per project: `## Name | status` (status ∈ todo, doing, done) then optional `- note` lines. Tasks link to a project with a `+ProjectName` tag in `tasks.md` (`- [ ] text #Tag +Project`). Proposed; builder may refine but must document it in ms-vault.
- **Calendar events created by hand when Google isn't connected**: not supported; the Calendar page asks to connect Google first. (Your call, below.)
- **Knowledge notes**: existing rule, `NN-<pillar>/*.md` with `updated:`; general notes go to `inbox/` until filed.

## Shape of the build

- **Shell**: sidebar + main area router (`#/people`, `#/tasks/…`) so the browser back button and reloads keep your place. Home = current HUD markup, mounted as a page. Shared page kit: header, tabs, search, list/grid toggle, empty state, form drawer for create/edit, confirm dialog for delete, toast.
- **Server**: `server/vault_api.py` (pure read/write of each vault file type, unit-tested) + thin routes in `server.py` under `/api/vault/...`; Hermes features via the Hermes API proxy or `install/hermes_admin.py` (extended).
- **Agent side**: update ms-vault (rule change + projects format) and teach the relevant skills about projects; the agent keeps writing the same files.
- **Live refresh**: pages re-read on focus and every few seconds while open (cheap: local files), so a chat edit shows up on an open page.

## Order (each step usable on its own)

1. Shell + page kit, **Tasks**, **People**
2. **Chat** with sessions, **Automations**
3. **Calendar**, **Business**, **Projects**
4. **Life OS**, **Knowledge**, **Settings** (full), Plugins additions (hub skills, MCP, channels)

## Answers to the builder check (2026-12-07)

1. **Calendar writes are direct, not via chat.** The google-workspace add-on's `scripts/google_api.py` has `calendar list | create | delete` subcommands. Call them through a helper (same pattern as `install/hermes_admin.py`). There is no update: **edit = delete + create**, presented as one edit; if the create fails after the delete, re-create the original and show the error.
2. **Automations API.** Jobs: Hermes API server `/api/jobs` (list/create/get/patch/delete/pause/resume/run). Read the job schema from Hermes's `api_server.py` `_handle_create_job` before building the form. Webhooks: `hermes webhook subscribe|list|remove|test` (CLI via the helper). Schedules: preset pickers (daily at, weekdays at, every N minutes, weekly on) that produce a cron expression, plus a free-form cron field for experts. "Deliver to": local (HUD only) or Telegram home chat; those are the delivery targets in use today.
3. **Concurrency.** Every vault write from the HUD is compare-and-swap: the page sends the file's version (mtime + size, or a hash) it read; the server refuses with 409 if it changed, and the page reloads and says "Updated elsewhere; reloaded." Server writes are atomic (temp file + rename) under a per-file lock (`fcntl.flock`). The agent keeps re-reading before writing (ms-vault rule change).
4. **Memory tab** = Hermes's built-in memory files in the profile (`~/.hermes/profiles/monosapiens/memories/`, empty today). Show, edit and delete entries; read Hermes's memory module for the exact file format first.
5. **No migration.** The old Projects link pointed at Hermes's dashboard (`/kanban`), which was never running, so there's no project data anywhere; `projects.md` starts empty.

## Left to the builder

Visual details within the existing style; file split; polling intervals; exact form fields beyond those named; how hub skill search is presented.

## Calls made on the user's behalf (check these)

- Separate chats get Main's recent context but don't write into Main (keeps Main and Telegram uncluttered).
- Calendar events are created in Google (through Hermes), not stored locally; without Google the page only offers to connect it.
- Profiles, Docs and raw Logs are left out.
- Projects use the new `projects.md` + `+Project` task tag format above.
