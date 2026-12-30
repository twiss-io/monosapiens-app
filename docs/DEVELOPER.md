# Monosapiens developer guide

Everything a developer needs to understand, run and change the Monosapiens backend: what it is, who it's for,
how the pieces fit, how each flow works, the data model, the API, the agent, background jobs, settings,
install and update, and the things that bite.

- [1. What Monosapiens is](#1-what-monosapiens-is)
- [2. User stories](#2-user-stories)
- [3. Architecture](#3-architecture)
- [4. Flows](#4-flows)
- [5. The data model](#5-the-data-model)
- [6. The vault on disk](#6-the-vault-on-disk)
- [7. The agent (Hermes profile)](#7-the-agent-hermes-profile)
- [8. Background jobs](#8-background-jobs)
- [9. The voice server and its API](#9-the-voice-server-and-its-api)
- [10. Settings](#10-settings)
- [11. Install, update, uninstall](#11-install-update-uninstall)
- [12. Working on the code](#12-working-on-the-code)
- [13. Things to know](#13-things-to-know)

---

## 1. What Monosapiens is

A **private AI chief of staff for a whole life**, running on the person's own Mac. They talk to it (voice,
typing, Telegram) about anything; it files what matters into a **vault** of plain Markdown files, links every
fact to everything it touches, and shows their life as **12 pillars** that feed each other. It remembers,
notices what's slipping, works while they sleep, uses their Mac's apps, and learns how to work with them.

Three ideas carry the design:

1. **The vault is the memory.** Facts live in typed entries (people, organisations, goals, events, money…),
   each stored once, as files the person owns and can open in Obsidian. The AI writes them through a schema
   that refuses bad data, every write cites its source, and guesses wait for the person's ✓.
2. **Pillars are lenses, not folders.** An entry isn't filed "in" a pillar; code computes which pillars it
   touches (from its type, its domains, its links, a time or a cost) and shows why. A gym session with a
   friend lands in Health, People and Time at once.
3. **Hermes does the thinking.** [Hermes Agent](https://github.com/NousResearch/hermes-agent) provides the model
   connection, tools, memory, sessions, approvals, scheduling and channels. Monosapiens is a Hermes **profile**
   (personality, skills, a plugin with 13 tools, jobs) plus a **voice server** that serves the HUD and the API.

### The 12 pillars

Each pillar gives something to the next, and the twelfth closes the loop:

```mermaid
flowchart LR
  F[01 Faith & Inner Compass] -- direction --> I[02 Identity & Life Vision]
  I -- clarity --> H[03 Health & Longevity]
  H -- capacity --> T[04 Time & Energy]
  T -- allocation --> P[05 People & Relationships]
  P -- access --> L[06 Learning & Development]
  L -- skill --> C[07 Career & Profession]
  C -- credibility --> B[08 Branding & Authority]
  B -- visibility --> W[09 Work & Opportunity]
  W -- opportunity --> M[10 Finance & Wealth]
  M -- resources --> S[11 Lifestyle & Fulfilment]
  S -- fulfilment --> G[12 Legacy & Stewardship]
  G -- meaning --> F
```

Each pillar has 5 **domains** (60 in all, e.g. `health.movement`, `people.family`), a purpose, what it keeps,
its measures, and onboarding questions that say which entries their answers create. All of it is data in
`server/schema.json` (`pillar_model`, `domains`).

---

## 2. User stories

**Capturing life**
- As a person, I tell Monosapiens "lunch with Xavier went well, I paid S$32" and it files an event with Xavier,
  the cost and the time, so it shows in People, Finance and Time, and tells me where it put it.
- As a person, I mention a new colleague and their company; it creates both and links them, and asks before
  assuming anything it inferred.
- As a person, I see "Monosapiens' guess: is this right?" on an entry and press ✓ or ✗.
- As a person, I say "forget that, it was a test" and everything it filed from that is gone and stays gone.

**Seeing my life**
- As a person, I open a pillar and see what it's for, its five domains, its measures (hours this week against
  my 168-hour budget, people I'm overdue to see, money per month), every entry in it and why, and the pillars
  it's connected to.
- As a person, I see "% known" per pillar rise as I answer onboarding questions, and XP and levels as I live.
- As a person, I ask "how's my health pillar?" and it opens the page on my screen and talks me through it.

**While I'm away**
- As a person, I wake to a morning brief on Telegram (if I turned it on) and a "Noticed" list of what needs me.
- As a person, I know that at night it filed anything chat missed, refreshed the summary of each pillar,
  listed contradictions, and saved my vault's history.
- As a person, I set quiet hours and nothing reaches my phone during them.

**Doing things**
- As a person, I say "open Google" or "open my Downloads" and it does.
- As a person, I ask it to file something in Notes or fill a form in Safari; it asks me before each action.
- As a person, I approve or deny a risky command from the HUD's Approvals card.

**Owning it**
- As a person, every file is mine, on my Mac; I can download the whole vault as a zip.
- As a person, I install with one app, update with one button, and uninstall with one command, and my data is
  backed up first.

**As a developer**
- As a developer, I change the schema in one file and the server, the agent's tools and the HUD all follow.
- As a developer, I restyle either front end without touching the backend (see [VISUALS.md](VISUALS.md)).
- As a developer, I run 196 tests and a live 79-check script to know nothing broke.

---

## 3. Architecture

```mermaid
flowchart TB
  subgraph Front ends
    HUD[Web HUD<br/>server/hud, browser]
    U[Unity app<br/>v1-unity branch]
    PTT[Push-to-talk client]
    TG[Telegram on the phone]
  end

  subgraph Mac["The person's Mac"]
    VS["Voice server (FastAPI)<br/>:8765 http/ws · :8766 + :443 https HUD · :9443 dashboard proxy"]
    subgraph Hermes["Hermes Agent"]
      GW["Gateway + API server<br/>127.0.0.1:8642 /p/monosapiens"]
      PROF["Profile 'monosapiens'<br/>SOUL.md · 10 skills · plugin (13 tools) · jobs · memory · sign-ins"]
      CRON[Scheduler]
      DASH["Dashboard :9119"]
    end
    V[("Vault ~/monosapiens<br/>Markdown + git history")]
    TH[("Shared thread<br/>~/.monosapiens/chat/thread.jsonl")]
    CUA["CuaDriver.app<br/>(computer use)"]
  end

  AI[(AI provider<br/>Claude / ChatGPT / …)]
  EXT[(ElevenLabs · Soniox · Google · Telegram)]

  HUD -- "HTTPS + /ws (HUD code)" --> VS
  U -- "HTTP + /ws (HUD code)" --> VS
  PTT --> VS
  TG --> GW
  VS -- "sessions, runs, jobs API (API key)" --> GW
  VS -- "reads/writes" --> V
  VS -- "proxy (HUD code)" --> DASH
  GW --- PROF
  CRON --- PROF
  PROF -- "plugin tools write through the schema" --> V
  PROF -- "pre/post turn hooks" --> TH
  VS -- "records exchanges" --> TH
  PROF -- "computer_use" --> CUA
  GW --> AI
  VS --> EXT
```

**Processes and services** (launchd agents, all start at login):

| Label | What | Restart behaviour |
|---|---|---|
| `com.monosapiens.voice` | The voice server: `~/.monosapiens/app/server/server.py` | `KeepAlive` |
| `ai.hermes.gateway` | Hermes gateway + API server (all profiles, multiplexed at `/p/<profile>`) | revived only after a crash (`SuccessfulExit=false`); `restart.sh` handles clean restarts |
| `com.monosapiens.dashboard` | Watchdog for Hermes's dashboard daemon (port 9119) | `StartInterval 300` |

**Code map**

| Path | Role |
|---|---|
| `server/server.py` | FastAPI app: voice pipeline (STT → Hermes → TTS), `/ws`, settings, connections, providers, updates, backup, the dashboard proxy, caches |
| `server/pages_api.py` | The data API for pages: vault, entities, pillars, chats, automations, memory, MCP, plugins, calendar |
| `server/entities.py` + `schema.json` | The entity model: load, index, links both ways, pillars with reasons, measures, validated writes |
| `server/wiki.py` | The wiki layer: raw transcripts, `.system/` index, SCHEMA.md, pillar overviews, lint → attention.md, log.md |
| `server/forget.py` | Forgetting: delete, unlink, blank words, record, block re-filing |
| `server/life.py` | The game snapshot: pillars' % known, XP, levels, streaks, the XP ledger |
| `server/vault_api.py` | File-level vault helpers: notes, people cards, tasks, projects, safe writes with versions |
| `server/app_settings.py` | Monosapiens's own settings: the catalog, defaults, validation, comment-preserving YAML writes, quiet hours |
| `server/connections.py` | Keys, Telegram/Google status, origin checks for writes |
| `server/stt_soniox.py` | Soniox streaming speech-to-text |
| `server/swr.py` | `Stale`: stale-while-refresh caches for slow Hermes CLI lookups |
| `profile/` | The Hermes profile: `SOUL.md`, `skills/monosapiens/*`, `plugins/monosapiens/*` (tools + vendored copies of entities/wiki/forget/life), `cron/jobs.json`, `scripts/`, `vault-template/` |
| `install/` | `install.sh` (stages), `update.sh`, `uninstall.sh`, `restart.sh`, `check.sh`, helpers for models, providers, Google, Telegram, computer use |
| `app/` | Monosapiens Setup (SwiftUI) |

---

## 4. Flows

### 4.1 A voice turn

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (HUD)
  participant VS as Voice server
  participant STT as Whisper (local) / Soniox
  participant H as Hermes (API server)
  participant P as Monosapiens plugin
  participant T as ElevenLabs
  B->>VS: ws {type:start}
  loop while speaking
    B->>VS: PCM 16 kHz chunks
    VS->>STT: audio (Soniox streams live, Whisper re-transcribes the buffer)
    STT-->>VS: partial text
    VS-->>B: partial_transcript
  end
  B->>VS: ws {type:stop}
  VS->>STT: finish → final transcript (Soniox failure → Whisper on the same audio)
  VS-->>B: transcript
  VS->>H: run in the voice session (+ voice instructions, optional state brief)
  H->>P: pre_llm_call: today's date, active habits, quiet hours, the shared thread
  H-->>VS: SSE: text deltas, tool events, approval requests
  VS-->>B: agent_status / approval_request / summon_panel
  VS->>T: each finished sentence → speech
  T-->>VS: audio
  VS-->>B: audio frames (played as they arrive, barge-in cancels)
  VS->>VS: append exchange to thread.jsonl, XP ledger change → life_changed
  VS-->>B: done (+ timing)
```

Typed chat (`POST /api/chat`) is the same from step 9 without speech. Telegram goes straight to Hermes; the
plugin's hooks put phone messages into the same thread, so it's **one conversation** across HUD, voice and phone.

### 4.2 Capturing a fact: the filer

Filing is not the chat model's job. After every message (HUD, voice, Telegram) the plugin's `pre_llm_call` hook
starts the **filer** (`profile/plugins/monosapiens/filer.py`) in a background thread, so the reply isn't slowed.

```mermaid
flowchart LR
  S["'Had lunch with my cousin Ben,<br/>25 dollars. He starts at DBS'"] --> X["extract.py: one focused model call<br/>forced tool file_entries (schema from schema.json)<br/>+ the question being answered + known names"]
  X --> O["entries · notes · questions"]
  O --> W["write in passes, link targets first<br/>(schema-checked; forgotten things skipped;<br/>a refused field dropped, the entry kept)"]
  W --> V[("org DBS · person Ben · event Lunch<br/>note on Ben's page<br/>onboarding answer on its line")]
  O --> Q[".system/filer.json"]
  Q --> N["next turn starts with [Filing]:<br/>what was filed (pillars, guesses)<br/>and what to ask: 'Which currency?'"]
```

- The extractor (`server/extract.py`, vendored into the plugin) builds its instructions and output format from
  `schema.json`, and returns typed **entries** (with domains for every pillar they touch), **notes** for anything
  without a type, and **questions** instead of guesses (currency, which person…).
- It runs through Hermes's own `call_llm`, i.e. the person's sign-in; with Claude it files with Sonnet 5.5
  (`filer_model` in the prefs overrides). The background thread runs in a copy of the turn's context, because
  the multiplexed gateway keeps each profile's credentials in context variables.
- **Accuracy is measured**, not assumed: `tools/extract-eval/run.sh [model]` scores it against
  `tests/extract/cases.json` (35 real-life cases: multi-fact messages, ambiguity, money, onboarding answers).
  Baseline on the current schema: Sonnet 5.5 and Haiku 5.5 both 98–100%.
- The chat agent doesn't file what was just said; it uses the entity tools only to correct, link or confirm.

### 4.3 How pillars are computed

```mermaid
flowchart TB
  E[An entry] --> T1[its type<br/>person → People; money → Finance]
  E --> T2[a field value<br/>org kind employer → Career + Work]
  E --> T3[its domains<br/>health.movement → Health]
  E --> T4[a time or cost<br/>duration_min → Time; cost → Finance]
  E --> T5["what it links to (carried)<br/>serves a value → Faith; role → Identity; with a person → People"]
  E --> T6[explicit pillars]
  T1 & T2 & T3 & T4 & T5 & T6 --> PS["pillars + why[]<br/>(unconfirmed AI guesses are shown but don't count)"]
  PS --> M[measures<br/>hours by pillar · budget · overdue people · money per month]
  PS --> PG[pillar page + connected pillars]
```

### 4.4 While the person is away

```mermaid
gantt
  dateFormat HH:mm
  axisFormat %H:%M
  title A day of background jobs
  section Every 15 min
  ms-calendar-sync (script)   :00:00, 15m
  ms-wiki (script)            :00:00, 15m
  section Morning
  ms-morning-brief (agent, opt-in)   :07:30, 10m
  section Evening
  ms-evening-checkin (agent, opt-in) :21:30, 10m
  ms-nightly-sweep (agent)           :23:30, 15m
  ms-noticed (script)                :23:50, 5m
  ms-backup (script)                 :23:55, 3m
```

- **ms-wiki** exports new thread rows to `raw/chat/YYYY-MM-DD.md`, regenerates `.system/index.md`, `.system/SCHEMA.md` and each
  pillar's `_overview.md` (keeping the AI block), and lints into `.system/attention.md`. No model calls; silent when
  nothing changed.
- **ms-nightly-sweep** (agent, skill `ms-sweep`): reads the last 26 hours of memory, the thread and chat
  sessions; files what chat missed; writes each pillar's "What we know" and the contradictions list with
  `wiki_note`; tidies memory into pointers; answers `[SILENT]` when nothing changed.
- **ms-noticed** fills the HUD's "Noticed" card. **ms-backup** commits the vault (and pushes if switched on).
- During quiet hours the plugin tells scheduled agent turns to answer `[SILENT]` unless urgent.

### 4.5 Forgetting

```mermaid
sequenceDiagram
  participant Pn as Person
  participant A as Agent
  participant F as forget.py
  participant V as Vault
  Pn->>A: "forget that, it was a test"
  A->>A: entity_get: what did that file?
  A->>F: forget(entities, fields, quotes, what)
  F->>V: delete entries, remove links to them from other entries
  F->>V: take single facts off entries that stay
  F->>V: blank the words in raw/chat, the thread and the XP log
  F->>V: append .system/forgotten.jsonl (names + fields, never the words)
  A->>A: memory tool: remove it from Hermes's own memory
  Note over A,V: Later (e.g. the nightly sweep reads chat history):<br/>entity_upsert / entity_link refuse anything in forgotten.jsonl
```

The HUD's **Forget** button on an entry calls `POST /api/entities/{type}/{id}/forget` (same code).

### 4.6 Using the Mac's apps

```mermaid
flowchart LR
  Q[Ask] --> O{Open or act?}
  O -- "open a site, app or file" --> TERM["terminal: open …<br/>(no permission)"]
  O -- "Notes, Reminders, Messages, Find My, Maps" --> SK[Apple skills]
  O -- "Gmail, Calendar, Drive" --> GS[google-workspace skill]
  O -- "click / type / read the screen" --> CU[computer_use]
  CU --> AP{approval}
  AP -- allow --> CD[CuaDriver.app<br/>Accessibility + Screen Recording]
  AP -- deny --> X[not done]
```

Hermes leaves `computer_use` out of the API server's toolset; the installer adds it
(`platform_toolsets.api_server: [hermes-api-server, computer_use]`) so the HUD and voice have it.

### 4.6b Using it from anywhere (Tailscale)

`install/remote.sh enable` asks Tailscale (installed and logged in by the person) to serve the HUD's two TLS ports
at this Mac's tailnet name: `https://<mac>.<tailnet>.ts.net:8443` → `https+insecure://127.0.0.1:443`, and `:9444` → the
Hermes-dashboard proxy (not 443/9443 themselves: Tailscale's listener there takes the ports from the voice server at
its next restart). Tailscale holds a real certificate for the name, so the microphone works with no warning.
Only devices on the person's tailnet can reach it. The name goes into `~/.monosapiens/remote.json`; the voice server
reads it at start and adds it to the WebSocket origin list and to `connections.write_allowed` (https only, that exact
name), since Tailscale forwards the request and the Host header can name this Mac instead. The HUD access code still
applies. `remote.sh disable` (and uninstall) stops serving and deletes the file. The Mac must be awake.

### 4.6c Your own domain (Cloudflare Tunnel)

For computers that can't run Tailscale. Each person uses their own Cloudflare account and a domain in it; nothing is
shared between installs. `install/cloudflare.sh get` downloads cloudflared to `~/.monosapiens/bin` (refused unless
signed by Cloudflare's Developer ID, team `68WVV388M8`); `signin` runs `cloudflared tunnel login`, which opens
Cloudflare to pick the domain and leaves `~/.cloudflared/cert.pem`; `enable HOST` creates (or reuses) the tunnel
`monosapiens-<LocalHostName>`, routes `HOST` and its sibling `<first-label>-dash.<rest>` (same certificate level as
HOST, so Universal SSL covers it) to it with `--overwrite-dns`, writes `~/.monosapiens/cloudflare/config.yml`
(HOST → `https://127.0.0.1:443`, the dash name → `:9443`, both `noTLSVerify`, self-signed here) and the LaunchAgent
`com.monosapiens.cloudflared`. HOST must have a subdomain (`hud.example.com`, not `example.com`).

The tunnel connects out, so no port is taken and nothing clashes with the voice server. Both names go into
`~/.monosapiens/cloudflare.json`; the server adds them to the WebSocket origins and to `write_allowed` (https, default
port only). In the HUD, `DASH_PROXY` becomes `https://<first-label>-dash.<rest>` on a port-less name with 3+ labels,
and `msSetCode` sets the code's cookie for the parent domain so the dashboard name receives it too. Unlike Tailscale
this is on the public internet: the HUD code is the only lock Monosapiens adds, so the card points to Cloudflare
Access (an email login) in the person's Zero Trust dashboard. `disable` and uninstall stop the tunnel and forget the
name; the tunnel and DNS records stay in the person's Cloudflare account.

### 4.7 Changing a setting

```mermaid
flowchart LR
  UI[Settings → Monosapiens] -->|PUT /api/settings/app| VAL[app_settings.coerce<br/>type, range, enum, time]
  VAL --> W[line-based write to server.yaml<br/>comments kept; read back before saving]
  W --> CFG[CFG updated live<br/>or 'needs a restart']
  W -->|notify.* / backup.*| PR[monosapiens-prefs.json<br/>in the profile]
  PR --> PL[plugin: quiet hours each turn]
  PR --> BK[ms_backup.py: auto / push]
```

Hermes's own settings are edited in Hermes's dashboard, reached through the token-gated proxy on :9443.

### 4.8 Install and update

```mermaid
flowchart TB
  S[Monosapiens Setup] --> C[copy install/ server/ profile/ → ~/.monosapiens/app]
  C --> ST[install.sh stages:<br/>preflight · uv · python · packages · hermes · profile · model · gateway ·<br/>config · voice · certs · whisper · vault · service · verify]
  ST --> SI[Sign in to an AI]
  SI --> GD[Guided pages: AI models · Google · Telegram · Mac apps · From anywhere · Preferences]
  GD --> OPEN[Open the HUD]
  DC[Daily check: update.sh --check<br/>fetch twiss-io/monosapiens-app main] --> NB[HUD bar: Update available<br/>+ one desktop alert]
  NB --> UP
  UP[Settings → Update now] --> J["launchd job: update.sh"]
  J --> G1[fast-forward the source to the Twiss repo's main]
  G1 --> G2[rsync into ~/.monosapiens/app]
  G2 --> G3{Hermes older than<br/>install/hermes-version?}
  G3 -- "yes, and that's the latest" --> HU[hermes update]
  G3 -- no --> PF
  HU --> PF[install.sh --stage profile; packages if requirements changed]
  PF --> RS[restart.sh → check]
```

---

## 5. The data model

`server/schema.json` is the single source of truth. The server (`entities.py`), the agent's tools (a vendored
copy in the plugin) and the HUD all read it.

**19 entry types**: `person`, `org`, `role`, `value`, `assessment`, `chapter`, `goal`, `project`,
`opportunity`, `habit`, `event`, `time_budget`, `metric`, `condition`, `skill`, `credential`, `resource`,
`content`, `money`.

**Fields every type takes**: `domains[]` (pillar.area), `pillars[]` (rarely needed), `serves[]` (values it
serves), `source` (`you` | `ai` | `import`), `confirmed` (date the person confirmed an AI guess), `updated`,
`sources[]` (citations: `[[raw/chat/YYYY-MM-DD]]`, `inbox/`, `journal/`).

```mermaid
erDiagram
  PERSON }o--o{ ORG : orgs
  ORG }o--o| ORG : parent
  ROLE }o--o| ORG : at
  ROLE }o--o{ PERSON : with
  EVENT }o--o{ PERSON : with
  EVENT }o--o| ORG : org
  EVENT }o--o| PROJECT : project
  EVENT }o--o| HABIT : habit
  EVENT }o--o| GOAL : goal
  EVENT }o--o{ SKILL : skills
  PROJECT }o--o| ORG : org
  PROJECT }o--o{ PERSON : people
  PROJECT }o--o| GOAL : goal
  GOAL }o--o| METRIC : measured_by
  HABIT }o--o| GOAL : goal
  OPPORTUNITY }o--o| ORG : org
  MONEY }o--o| ORG : org
  MONEY }o--o| PERSON : person
  CREDENTIAL }o--o| SKILL : skill
  CREDENTIAL }o--o| ORG : issuer
  SKILL }o--o{ CHAPTER : from
  ANY_ENTRY }o--o{ VALUE : serves
```

The main links; every link field is in `schema.json` → `types.<type>.fields` (`kind: link|links`, `to`). Any entry can `serve` values, which carries it into Faith.

**Index (`entities.Index`)**: loads every entry, resolves links both ways (`links`, `backlinks`), records
`problems` (links to nothing), computes `pillars` with `why`, and marks `unconfirmed` (`source: ai` without
`confirmed`). Unconfirmed entries are shown but don't count toward numbers.

**Measures**: hours by pillar and by time category this week vs the `time_budget`; people overdue by their
catch-up cadence; money per month by kind; counts per pillar.

**Game (`life.py`)**: per pillar **% known** = onboarding answers + the pillar card + notes/entries + freshness
(placeholder answers like "mock"/"inferred" don't count); **XP** from the ledger `.system/xp-ledger.jsonl`
(events: capture, meeting, task_done, milestone…); levels and a 9-day streak.

---

## 6. The vault on disk

```
~/monosapiens/
  Home.md                 the one page to open; explains the folders
  pillars/
    00-core/              tasks.md, projects.md (## Name | status sections), north-star.md, current-season.md, profile
    01-faith … 12-legacy/ each: README (the pillar card), onboarding.md (questions + answers), _overview.md (wiki page,
                          lists every entry tagged to the pillar), notes.md and other notes
  library/                every entry, one folder per type, made when the first entry lands:
                          people/ orgs/ roles/ values/ goals/ habits/ events/YYYY/ money/ skills/ credentials/ …
  journal/ inbox/         daily journal; anything dropped in
  raw/chat/YYYY-MM-DD.md  what was said, by day (never edited except [forgotten]); raw/imports/
  .system/                vault.yaml (structure: 2), index.md SCHEMA.md attention.md log.md (the wiki's generated
                          pages), templates/<type>.md, xp-ledger.jsonl, forgotten.jsonl, raw-state.json, filer.json
```

Entries are stored once, in `library/`, and reach every pillar they touch through tags and links, so pillar folders
never hold copies. Vaults made before December 2026 (structure 1, everything at the root) are moved into this layout
by `profile/scripts/ms_migrate_vault.py`, which install and update run; it backs the vault up first and never
deletes anything.

An entry is a Markdown file with YAML-ish frontmatter (`key: value`, lists as `["[[link]]", …]`) and a body for
the story. Writes are atomic (temp file + rename) and versioned where the HUD edits (compare-and-swap; a stale
edit gets 409 "Updated elsewhere").

---

## 7. The agent (Hermes profile)

| Part | What it does |
|---|---|
| `SOUL.md` | Who Monosapiens is, the pillar loop, the vault rules, the HUD, the Mac's apps, voice style, boundaries |
| Skills (`skills/monosapiens/`, locked by Hermes's curator so self-improvement can't rewrite them) | `ms-capture` (what to keep, routing to types, take-backs), `ms-people` (cadence, what to know), `ms-pillars` (coaching), `ms-onboarding` (the framework order), `ms-vault` (layout and rules), `ms-sweep` (the nightly pass), `ms-rhythms` (brief, check-in), `ms-calendar`, `ms-xp` |
| `skills/personal/ms-learned` | Where Hermes's own learning goes (lessons about working with this person), outside the product skills |
| Also installed | Hermes's Apple Notes, Reminders, iMessage, Find My, Maps, computer-use and google-workspace skills (its other bundled skills are opted out) |
| Plugin tools | `people_search`, `entity_get`, `entity_upsert`, `entity_link`, `pillar_view`, `wiki_note`, `forget`, `log_event`, `life_status`, `hud_open`, `hud_close`, `hud_display`, `hud_dismiss` |
| Plugin hooks | `pre_llm_call`: today's date and time, active habits, quiet hours, and the shared thread for HUD/voice/Telegram turns; `post_llm_call`: records Telegram exchanges in the thread |
| Profile config | `tools.tool_search.enabled: off` (plugin tools always visible), `platform_toolsets.api_server` adds `computer_use`, approvals mode (manual / smart / off) |

---

## 8. Background jobs

All in `profile/cron/jobs.json`, run by Hermes's scheduler. Scripts (`no_agent`) cost no model calls.

| Job | When | Kind | Does |
|---|---|---|---|
| `ms-calendar-sync` | every 15 min | script | Google Calendar → `.cache/calendar-today.json`; quietly skips without Google |
| `ms-wiki` | every 15 min | script | raw transcripts, index, SCHEMA, overviews, lint |
| `ms-nightly-sweep` | 23:30 | agent | file what chat missed, wiki synthesis, contradictions, memory tidy |
| `ms-noticed` | 23:50 | script | the HUD's Noticed card |
| `ms-backup` | 23:55 | script | commit the vault; push if `backup.push` |
| `ms-morning-brief` | 07:30 | agent, off by default | the day ahead, to Telegram or the HUD |
| `ms-evening-checkin` | 21:30 | agent, off by default | a short look back |

---

## 9. The voice server and its API

Every `/api/*` route needs the HUD code (cookie `jarvis_token` or header `x-jarvis-token`); writes must also
come from the HUD's own origin (or no origin, e.g. scripts). `/ws` takes the code as `?token=`.

| Area | Routes |
|---|---|
| Life and game | `GET /api/life`, `GET /api/usage`, `GET /api/sources` |
| Entities and pillars | `GET /api/entities`, `GET /api/entities/{name}`, `POST /api/entities/{type}/{id}/confirm`, `POST /api/entities/{type}/{id}/forget`, `GET /api/pillars/measures`, `GET /api/pillars/{pid}`, `GET /api/pillars/{pid}/entities` |
| Vault | `/api/vault/pillars[/{pid}]`, `/api/vault/people[/{pid}]`, `/api/vault/tasks[/{tid}]`, `/api/vault/projects[/{pid}]`, `/api/vault/business`, `/api/vault/notes[/{folder}/{name}[/move]]`, `/api/vault/journal[/{day}]`, `/api/vault/doc/{name}`, `/api/vault/files`, `POST /api/vault/upload`, `GET /api/vault/export` (zip + entities.json) |
| Chat | `POST /api/chat` (the main conversation), `GET /api/thread`, `/api/chats[/{sid}[/messages|/send]]` (separate chats), `/api/chat/approvals[/{aid}]` |
| Agent | `/api/automations[/{jid}[/{pause|resume|run}]]`, `/api/memory`, `/api/mcp[/{name}]`, `/api/plugins[/toggle]`, `/api/skills/hub[/install|/{name}]`, `/api/connectors[/{app}/connect|disconnect|rename]` |
| Calendar | `GET/POST /api/calendar`, `PUT/DELETE /api/calendar/{eid}` |
| Settings | `GET/PUT /api/settings/app`, `GET/PUT /api/settings/keys`, `GET/PUT /api/settings/approvals`, `GET /api/providers`, `POST /api/providers/{pid}/key`, `DELETE /api/providers/{pid}/accounts/{target}`, `PUT /api/providers/fallbacks` |
| Connections | `GET /api/connections`, `POST /api/connections/models`, `/elevenlabs`, `/apps`, `/telegram-copy`, `/open-setup` |
| System | `GET /api/system`, `POST /api/system/restart`, `GET/POST /api/update`, `GET/POST /api/backup`, `GET /api/notify/now`, `GET /api/hud/look`, `GET /api/machines`, `POST /api/summon` (the plugin's HUD panels) |

**WebSocket `/ws`**: client → `start`, binary audio, `stop`, `stop_run`, `approval_decision`; server →
`status`, `partial_transcript`, `transcript`, `run_started`, `agent_status`, `approval_request`,
`approval_closed`, audio frames, `summon_panel`, `dismiss_panels`, `open_view`, `close_view`, `life_changed`,
`done`, `error`.

**Caches**: slow Hermes CLI lookups (models, providers, Google status, computer-use status, plugins, pillar
percentages) are `Stale` caches: answered instantly from the last result and refreshed in the background, so
Settings opens in milliseconds. `?refresh=1` asks for a background refresh.

---

## 10. Settings

| Where | What | Stored in |
|---|---|---|
| Settings → Everything in Hermes | every Hermes setting (dashboard via :9443) | `~/.hermes/profiles/monosapiens/config.yaml`, `.env`, `auth.json` |
| Settings → Monosapiens | voice replies, speech (Whisper/Soniox), notifications and quiet hours, backup, appearance, access, vault, usage costs, fallback model | `~/.monosapiens/app/server/config/server.yaml` (catalog in `app_settings.py`) |
| Settings → AI providers / Models & connections / API keys | accounts, models, fallbacks, ElevenLabs, Google, Telegram, Mac apps, extra keys | Hermes's profile; `server/.env` for the voice server's own keys (ElevenLabs, Soniox) |
| Never editable from the app | the HUD code, Hermes's address and ports, certificates | on purpose |

---

## 11. Install, update, uninstall

See [INSTALL.md](INSTALL.md) for the person's view. For a developer:

- `install/install.sh` is idempotent: every stage checks what's done. `--stage NAME`, `--json`,
  `--non-interactive`, `--manifest`, `MS_DRY_RUN=1`. Setup runs it stage by stage.
- `install/hermes-version` pins the Hermes version this code was tested with; `update.sh` never moves past it
  (Hermes can only update to its newest release, so a newer upstream waits for a pin bump).
- `install/update.sh --check` reports versions; without flags it updates (run as its own launchd job from the
  HUD so it survives the restart; progress in `~/.monosapiens/update.json`).
- `install/uninstall.sh [--vault] [--keep-hermes] [--yes]` backs up to `~/monosapiens-backup-<date>/` first.
- `install/check.sh`: 79 live checks.

---

## 12. Working on the code

```bash
git clone https://github.com/twiss-io/monosapiens-app.git ~/src/monosapiens && cd ~/src/monosapiens

# tests (196): use the installed server's Python + pytest
python -m pytest -q tests

# try a change on the running install
rsync -a --exclude .venv --exclude .env --exclude config/server.yaml --exclude certs --exclude logs \
      server/ ~/.monosapiens/app/server/
rsync -a profile/ ~/.monosapiens/app/profile/ && ~/.monosapiens/app/install/install.sh --stage profile --non-interactive
~/.monosapiens/app/install/restart.sh            # or: restart.sh voice
~/.monosapiens/app/install/check.sh              # live checks
node tools/hud-shots/shots.js                    # screenshots of every HUD page
```

- **Schema change**: edit `server/schema.json`, then copy `server/entities.py`, `wiki.py`, `forget.py`,
  `life.py` and `schema.json` into `profile/plugins/monosapiens/` (the plugin runs inside Hermes and can't
  import from the server). Reinstall the profile.
- **A new agent tool**: schema in `profile/plugins/monosapiens/schemas.py`, handler in `tools.py`; the count
  appears in `install.sh`'s message and `check.sh`.
- **A new setting**: one row in `app_settings.CATALOG` (+ a default in `DEFAULTS`); the Settings page renders
  it; read it from `CFG` in the server.
- **A new job**: add it to `profile/cron/jobs.json` with a fixed 12-hex id and, if it should run, add the id to
  the resume list in `install.sh`'s profile stage.
- Test data: never chat in the main conversation to test; use a separate chat (`POST /api/chats`) and delete it,
  or a demo vault. The nightly sweep reads chat history.
- Commit to `main`; merge `main` into `v1-unity` so the Unity branch has the same backend.

---

## 13. Things to know

**Hermes**
- A fresh Claude sign-in needs Hermes's `anthropic` extra (`hermes pm install --extra anthropic`); the
  installer does it, but a provider added later through Hermes's own tools may need the same.
- `hermes gateway restart` does a clean exit, which launchd doesn't revive (`SuccessfulExit=false`): use
  `install/restart.sh`, which starts it if needed and waits until it answers.
- Hermes updates add its bundled skills to every profile unless the profile opted out; Monosapiens's installer
  opts out and copies only the skills it wants.
- Hermes's own database refuses outside deletes of sessions with history (a trigger whose message talks about
  "an older Hermes"); delete chats through the API (`DELETE /api/chats/{sid}`), not with SQL.
- `hermes chat --source <custom>` fails with a misleading "couldn't start the model connection"; plain
  `hermes chat` works.
- `computer_use` needs `/Applications/CuaDriver.app` (macOS attributes the permissions to that copy);
  `install/computer-use.sh ensure` keeps it in step with Hermes's pinned version and turns off its telemetry.

- A Hermes conversation keeps the instructions (SOUL.md, skills it loaded) it started with, and follows its own
  earlier messages. After an update that changes the agent's behaviour, the ongoing Main conversation can keep
  the old behaviour; a new chat (or a fresh install) gets the new one.

**Data**
- The nightly sweep reads the whole chat history, so anything said in the main chat can be filed. Tests belong
  in separate chats; take-backs go through `forget`.
- `entities.py`, `wiki.py`, `forget.py`, `life.py` and `schema.json` exist twice (server and plugin); they must
  stay identical.
- The vault's git history is local unless `backup.push` is on and the vault has a remote.

**Security and privacy**
- The HUD code guards every API and the dashboard proxy; Hermes and its dashboard listen on loopback only.
  Don't port-forward any of it.
- Keys are passed through stdin or `.env` files (mode 600), never on command lines or in logs.
- With Soniox on, audio goes to Soniox; with ElevenLabs on, reply text goes to ElevenLabs. Everything else stays
  on the Mac except calls to the chosen AI provider.

**Open items**
- `install/update.sh` clones and pulls from `JohannsenLum/monosapiens`; point `ORIGIN_URL` at
  `twiss-io/monosapiens-app` if that's the official source.
- The test fixtures use real first names; swap them for made-up ones before the repo is shared more widely.
- Google needs each person to create their own Desktop OAuth client (Setup's picture guide walks them through it).
