# Monosapiens

**A private AI chief of staff for your whole life, running on your own Mac.**

You talk to it by voice, typing or Telegram, about anything: a meeting, a workout, money, a goal, a person.
It files what matters into a vault of plain files on your Mac, links each fact to everything it touches, and
shows your life as **12 pillars** that feed each other. It remembers, notices what's slipping, opens your apps
and websites, and gets better at working with you.

Built on [Hermes Agent](https://github.com/NousResearch/hermes-agent) (Nous Research), the open-source agent
that does the thinking, tools, memory and scheduling.

> **Install:** download or build **Monosapiens Setup.app** and double-click it. See **[docs/INSTALL.md](docs/INSTALL.md)**.

## Guides

| Guide | For |
|---|---|
| **[Install guide](docs/INSTALL.md)** | Installing with Monosapiens Setup or the command line, permissions, updating, uninstalling, troubleshooting |
| **[Developer guide](docs/DEVELOPER.md)** | The whole backend: what Monosapiens is, user stories, architecture, flow diagrams, data model, API, agent, jobs, settings, things to know |
| **[Visuals guide](docs/VISUALS.md)** | Builders restyling the web HUD (dashboard) or the Unity app: where everything is |
| [How Monosapiens works](docs/how-monosapiens-works.html) | The whole system explained, page by page |
| [Pillar map](docs/pillar-map.html) | The 12 pillars, what each keeps and how they connect |
| [Architecture](docs/ARCHITECTURE.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Known issues](docs/known-issues.md) | Endpoints and protocols; fixes |

---

## What's what

Monosapiens is a few separate pieces. One **backend** does all the work; the **front ends** are just screens on
top of it, and you can use any of them, or several at once: they share the same conversation, memory and vault.

| Piece | What it is | Where it lives | How you run it |
|---|---|---|---|
| **Backend** | The engine. **Hermes Agent** (the AI: model, tools, memory, scheduled jobs) with the **Monosapiens profile** (its personality, 9 skills, the plugin with 12 tools), the **voice server** (FastAPI: speech in and out, the settings and data API, live updates), and **your vault** (plain Markdown files). | `server/`, `profile/`; installed to `~/.monosapiens/app`, `~/.hermes`, `~/monosapiens` | Runs by itself in the background and starts at login (three launchd services). Nothing to open. |
| **Web HUD** (the "dashboard") | The main app: Home, Chat, Life OS and the 12 pillar pages, Chronicle, Business, Projects, Calendar, Tasks, People, Knowledge, Automations, Plugins, Agent Guild, Settings. Plain HTML/JS, no build step. | `server/hud/` on **`main`** | Served by the voice server: open `http://localhost:8765/hud/` (or `https://<this-mac>:8766/` from another device) and enter your HUD code. |
| **Unity app** | A native Mac app with the same screens in a game-style look (Unity 6, UI Toolkit). Optional; a second front end on the same backend. | `unity/` on the **`v1-unity`** branch only (`v1-unity` = `main` + `unity/`) | Build `unity/` with Unity 6000.3 (`Monosapiens.EditorTools.Setup.BuildMac`) → `unity/Builds/Monosapiens.app`, then open it. Needs the backend running. |
| **Hermes dashboard** | Hermes's own settings pages (models, keys, MCP, channels, skills, plugins, jobs, logs…). | part of Hermes | Settings → Everything in Hermes in either front end opens it (through the HUD's :9443 proxy). |
| **Monosapiens Setup** | The installer app: installs the backend, signs you in to an AI, and walks you through Google, Telegram, your Mac's apps and your preferences. | `app/` → `dist/Monosapiens Setup.app` | Double-click to install; open it again any time to change connections. |
| **Telegram** | Talk to Monosapiens from your phone. | your Telegram bot (set up in Setup) | Message your bot. Same conversation as the HUD. |
| Extras | Push-to-talk client (Windows/Linux, wake word) and a GPU speech worker for another machine on your network. | `client/`, `worker/` | Optional. |

So: install the backend once (Setup does it), then use the web HUD, the Unity app, voice and Telegram as you
like. They're interchangeable views of one Monosapiens.

## What it does

- **One conversation, everywhere.** The HUD in your browser, voice (push to talk), and Telegram on your phone
  share one conversation and one memory.
- **The 12 pillars.** Faith & Inner Compass, Identity & Life Vision, Health & Longevity, Time & Energy,
  People & Relationships, Learning & Development, Career & Profession, Branding & Authority, Work &
  Opportunity, Finance & Wealth, Lifestyle & Fulfilment, Legacy & Stewardship. Each gives something to the
  next (direction → clarity → capacity → …), and each has 5 domains, measures and onboarding questions.
- **A structured vault.** 19 kinds of entry (people, organisations, roles, values, goals, projects, events,
  habits, money, skills…), each stored once and linked. A pillar is a lens: an entry lands in every pillar it
  touches, with the reason shown ("via Twiss", "domain: Movement", "60 min → Time"). Guesses wait for your ✓.
- **A wiki that maintains itself.** Raw chat transcripts, an index, a write-up per pillar, a list of things
  needing your attention, and a log, kept up every 15 minutes and summarised nightly.
- **It works while you're away.** A nightly sweep files what chat missed, a nightly review fills "Noticed",
  calendar sync, a nightly vault backup, and an optional morning brief and evening check-in.
- **"Forget that".** Tests, jokes and wrong facts come back out: entries deleted, words blanked from
  transcripts, and never filed again unless you say it again.
- **Your Mac's apps.** It opens apps and websites for you; with two macOS switches it can act inside them
  (Mail, Notes, Safari…). Every action asks first. Apple Notes, Reminders, Messages, Find My and Maps have
  their own skills; Gmail, Calendar and Drive go through Google.
- **From anywhere.** Open your HUD from another computer or your phone on any wifi, privately through
  Tailscale (only your own devices can reach it; nothing goes on the public internet), or at your own address
  like `hud.yourdomain.com` through your own Cloudflare account (nothing to install on the other computer).
- **Voice.** Speech to text on your Mac (Whisper) or streamed to Soniox; spoken replies with ElevenLabs.
- **Every setting in one place.** All of Hermes (models, keys, MCP servers, channels, skills, plugins,
  scheduled jobs…) through its dashboard, plus Monosapiens' own: voice, speech, notifications and quiet
  hours, backup and export, appearance, AI providers, connections, usage, updates.
- **A game.** XP, levels and streaks per pillar, quests and achievements.

## How it fits together

```
 Web HUD (browser)  ──┐                                   ┌── Hermes Agent (127.0.0.1:8642, profile "monosapiens")
 Unity app (v1-unity) ┼─► voice server (FastAPI, :8765,  ─┤     model, tools, memory, skills, scheduled jobs
 push-to-talk client ─┘    HUD on https :8766 / :443)      │     + the Monosapiens plugin (12 tools)
                            STT · TTS · settings · proxy   └── Hermes dashboard (:9119, via the :9443 proxy)
 Telegram ────────────────────────────────────────────────► Hermes gateway
                                   │
                                   ▼
                    ~/monosapiens  (the vault: plain Markdown, git history)
```

Everything runs on your Mac and starts at login (three launchd services). The only cloud calls are your
AI provider, and optionally ElevenLabs (voice), Soniox (speech), Google and Telegram.

Restyling the web HUD or the Unity app: **[docs/VISUALS.md](docs/VISUALS.md)**.

More: [how Monosapiens works](docs/how-monosapiens-works.html) · [pillar map](docs/pillar-map.html) ·
[architecture](docs/ARCHITECTURE.md) · [known issues](docs/known-issues.md)

## Install

The short version (details, the command-line route, uninstalling: **[docs/INSTALL.md](docs/INSTALL.md)**):

1. Get the code and build the installer (needs the Xcode command-line tools: `xcode-select --install`):

   ```sh
   git clone https://github.com/twiss-io/monosapiens-app.git ~/src/monosapiens   # first time only
   cd ~/src/monosapiens
   git pull
   bash app/build.sh          # → dist/Monosapiens Setup.app
   open dist                  # shows the app in Finder
   ```

2. Double-click **Monosapiens Setup** (if macOS can't check it: right-click → **Open** → **Open**). It installs Python, Hermes, the Monosapiens profile, the voice server
   and the vault, then signs you in to an AI (Claude, ChatGPT, an API key, or Nous Portal's free tier).
3. Follow the guided pages: AI models → Google → Telegram → Your Mac's apps → From anywhere → Preferences (all skippable).
4. **Open Monosapiens** (`https://localhost:8766/`), paste the HUD code it copied for you, and onboard.

Requirements: macOS 14 or later (Apple Silicon tested), ~5 GB free, an internet connection during install.

**Rebuilding after a change, or trying another branch.** Setup carries the files of whatever is checked out when
you build it:

```sh
cd ~/src/monosapiens
git fetch
git checkout <branch>      # e.g. main, or a feature branch to try
git pull
bash app/build.sh          # then open dist/Monosapiens Setup.app and run it again
```

Running Setup over an existing install updates it in place; your vault and sign-ins stay. For a clean start,
uninstall first (`bash install/uninstall.sh`, which backs up and keeps your vault; see
[docs/INSTALL.md](docs/INSTALL.md)). Note that **Update now** in the HUD always follows `main`, so while you are
testing another branch, rebuild Setup from that branch instead.

## Updating

Monosapiens checks the Twiss repo for a new version once a day. When there is one, the HUD shows a small
**Update available** bar (and one desktop alert, if alerts are on); nothing installs by itself. Pushing to
`main` on `twiss-io/monosapiens-app` is what reaches people. The Mac needs a GitHub sign-in with access to the
repo (it's private).

Settings → System → **Update now**: pulls the new Monosapiens, moves Hermes to the version this release was
tested with (`install/hermes-version`), refreshes the profile, restarts and checks. Or run
`~/.monosapiens/app/install/update.sh`.

## Repo layout

```
app/             Monosapiens Setup (SwiftUI) and its build script → dist/
install/         install.sh (stages), update.sh, uninstall.sh, restart.sh, and the helpers Setup and
                 Settings call (models, providers, Google, Telegram, computer use)
server/          voice server: FastAPI, speech, the settings API, the entity model (entities.py,
                 schema.json), the wiki (wiki.py), forget (forget.py); server/hud/ is the web HUD
profile/         the Hermes profile: SOUL.md, 9 skills, the plugin (12 tools), scheduled jobs,
                 scripts, and the vault template
tests/           pytest: server/ and profile/
docs/            install guide, visuals guide, explainers, architecture, troubleshooting
tools/hud-shots/ screenshot every HUD page of the running app (checks visual changes)
client/ worker/  optional push-to-talk client and GPU speech worker
```

Branches: `main` (backend + web HUD + Setup) · `v1-unity` (`main` plus the Unity app in `unity/`).

## Development

```bash
cd server && uv venv && uv pip install -r requirements.txt pytest   # or reuse ~/.monosapiens/app/server/.venv
python -m pytest -q ../tests                                         # 196 tests
rsync server/ install/ profile/ into ~/.monosapiens/app/, then install/restart.sh   # try a change live
```

The vault schema lives in `server/schema.json`; `server/entities.py`, `wiki.py` and `forget.py` are copied into
`profile/plugins/monosapiens/` so the agent's tools and the server agree. Keep the copies identical.

## Security and privacy

- The vault, chat history and keys stay on your Mac. Keys live in `.env` files readable only by you and are
  never printed or logged.
- The HUD and every API are gated by the HUD code; writes must come from the HUD's own page. Hermes and its
  dashboard listen on loopback only. Don't expose the ports to the internet.
- The agent asks before risky commands, before acting inside an app, and before sending anything to
  anyone; it never types passwords or pays.
- Quiet hours hold messages to your phone; "forget that" removes things for good.

## Credits

Built on [Hermes Agent](https://github.com/NousResearch/hermes-agent) by Nous Research; computer use through
[Cua Driver](https://github.com/trycua/cua). Speech by [faster-whisper](https://github.com/SYSTRAN/faster-whisper)
/ [RealtimeSTT](https://github.com/KoljaB/RealtimeSTT) and [Soniox](https://soniox.com); voice by
[ElevenLabs](https://elevenlabs.io). Grew out of a J.A.R.V.I.S voice HUD for Hermes. See [LICENSE](LICENSE).
