# Installing Monosapiens

Monosapiens installs on a Mac in about 15 minutes, most of it downloading. It runs entirely on your Mac and
starts by itself at login.

- [Before you start](#before-you-start)
- [Install with Monosapiens Setup](#install-with-monosapiens-setup) (recommended)
- [Install from the command line](#install-from-the-command-line)
- [The first time you open it](#the-first-time-you-open-it)
- [Connections and permissions](#connections-and-permissions)
- [What gets installed where](#what-gets-installed-where)
- [Restarting, updating, uninstalling](#restarting-updating-uninstalling)
- [If something goes wrong](#if-something-goes-wrong)

## Before you start

- macOS 14 or later (tested on Apple Silicon), about 5 GB free, and internet during the install.
- An AI to think with, one of: a **Claude** Pro/Max plan, a **ChatGPT** Plus/Pro plan, an API key
  (Anthropic, OpenAI or OpenRouter), or a free **Nous Portal** account.
- Optional, any time later: an ElevenLabs key (spoken replies), a Soniox key (more accurate speech to text),
  a Google account (Calendar, Gmail, Drive), Telegram on your phone.
- Port 8765 (and 8642, 8766, 443, 9443, 9119) free on this Mac.

## Install with Monosapiens Setup

1. **Get the app.** From a checkout of this repo: `app/build.sh` builds `dist/Monosapiens Setup.app`
   (needs the Xcode command-line tools: `xcode-select --install`). The app carries the whole of
   `install/`, `server/` and `profile/`, so it can be copied to any Mac.
2. **Open it.** Double-click. The first time, macOS may say it can't check the developer: right-click the app,
   choose **Open**, then **Open** again.
3. **Welcome.** Optionally paste an ElevenLabs key and voice ID (or skip; add them later). Press **Install**.
4. **Install.** Setup runs each stage and shows progress: checking this Mac, the Python installer (uv),
   Python 3.12, the voice packages, Hermes, the Monosapiens profile, the AI model, starting the agent,
   settings, the voice, the HUD certificate, the speech model, your vault, start-at-login, and a final check.
   The log is `~/Library/Logs/monosapiens-install.log`.
5. **Sign in to an AI.** When asked, choose Claude, ChatGPT, an API key or Nous Portal and finish the sign-in
   in your browser. Setup sets a sensible model for typing and for voice.
6. **The guided pages** (each one skippable; all of them stay on Setup's Ready screen and in Settings):
   1. **AI models**: change the typing or voice model, or add another subscription.
   2. **Google**: Calendar, Gmail and Drive. A picture guide walks you through making your own Google
      "Desktop app" client (about 10 minutes, once); Setup finds the downloaded file and signs you in.
   3. **Telegram**: scan one QR code to create your bot and talk to Monosapiens from your phone.
   4. **Your Mac's apps**: two buttons, **Accessibility** then **Screen Recording**. Each opens its System
      Settings screen; switch on **CuaDriver** there (not in the list? click **+** and choose
      Applications → CuaDriver). The page sees each switch by itself.
   5. **From anywhere**: open your HUD from another computer or your phone, on any wifi. Three buttons:
      **Get Tailscale** (App Store, free), **Open Tailscale** (log in from its menu-bar icon), **Turn on**. You get
      a private address like `https://your-mac.tailnet.ts.net:8443`; install Tailscale on the other device with the
      same login and open it there. The first time, Tailscale may ask you to click **Enable** for HTTPS.
   6. **Preferences**: speech (this Mac or Soniox + key), quiet hours, morning brief, evening check-in,
      desktop alerts, nightly backup.
7. **Open Monosapiens.** Setup copies your **HUD code** to the clipboard and opens the HUD.

## Install from the command line

The same stages without the app (useful on a Mac you reach over SSH):

```bash
git clone https://github.com/twiss-io/monosapiens-app.git ~/src/monosapiens
cd ~/src/monosapiens
install/install.sh                       # asks in the terminal where it needs you
install/install.sh --stage model         # re-run one stage
install/install.sh --manifest            # list the stages
```

`--non-interactive` never prompts; answers come from environment variables: `MS_ELEVENLABS_API_KEY`,
`MS_ELEVENLABS_VOICE_ID`, `MS_MODEL_PROVIDER` + `MS_MODEL` (after you've signed in with `hermes auth`),
`MS_MOVE_OLD_VAULT=1`, `MS_REPLACE_PORT=1`. `MS_DRY_RUN=1` walks the stages without changing anything.
Installing from a git checkout also lets **Update** pull from it.

## The first time you open it

- **Address:** `http://localhost:8765/hud/` on this Mac (Setup opens it). From another device on your network
  use `https://<this-mac>:8766/`, accept the certificate warning once, and add the address under Settings →
  Monosapiens → Access.
- **HUD code:** paste it once per browser. It's in `~/.monosapiens/app/server/.env` (`JARVIS_HUD_TOKEN`).
- **Microphone:** allow it when the browser asks (that permission belongs to your browser).
- **Onboarding** walks the 12 pillars with a few questions each. Talk or type; skip anything.

## Connections and permissions

| What | Where to set it later | Notes |
|---|---|---|
| AI models, subscriptions, API keys, fallbacks | Settings → AI providers; Models & connections | Hermes stores sign-ins in its profile |
| ElevenLabs (spoken replies) | Settings → Models & connections | key in `~/.monosapiens/app/server/.env` |
| Soniox (speech to text) | Settings → API keys → `SONIOX_API_KEY`, then Monosapiens → Speech | audio goes to Soniox while you speak; falls back to Whisper |
| Google | Settings → Models & connections → Connect Google | your own Desktop OAuth client |
| Telegram | Settings → Models & connections → Connect Telegram | |
| Your Mac's apps | Settings → Models & connections → Your Mac's apps | Accessibility + Screen Recording for **CuaDriver** (Hermes's computer-use helper, in /Applications); every action asks first |
| From anywhere | Settings → Models & connections → Use from anywhere, Setup → From anywhere, or `~/.monosapiens/app/install/remote.sh enable` / `disable` / `status` | Tailscale serves the HUD at `https://<mac>.<tailnet>.ts.net:8443` and its dashboard proxy at `:9444` (not 443/9443, which the HUD itself listens on); only your own Tailscale devices can reach it; the name is kept in `~/.monosapiens/remote.json` |
| Your own domain | Settings → Models & connections → Your own domain (Cloudflare), or `~/.monosapiens/app/install/cloudflare.sh get` / `signin` / `enable hud.yourdomain.com` / `disable` / `status` | Each person uses their own Cloudflare account: `signin` opens Cloudflare to pick a domain (`~/.cloudflared/cert.pem`); `enable` creates the tunnel `monosapiens-<mac>`, points `hud.yourdomain.com` (HUD, local 443) and `hud-dash.yourdomain.com` (dashboard proxy, local 9443) at it, and runs it at login (`com.monosapiens.cloudflared`). Public internet: the HUD code is the lock; add Cloudflare Access (an email login) in the Cloudflare dashboard. Name kept in `~/.monosapiens/cloudflare.json` |
| Everything else in Hermes | Settings → Everything in Hermes | models, MCP, channels, skills, plugins, jobs, logs… |

Opening apps and websites needs no permission. Acting inside apps (click, type, read the screen) needs the two
CuaDriver switches. macOS grants these to the app that does the work, so the list shows CuaDriver, not
Monosapiens.

## What gets installed where

| Path | What |
|---|---|
| `~/.monosapiens/app/` | the voice server, HUD, install scripts and profile source (`server/.env` holds keys and the HUD code) |
| `~/.monosapiens/chat/thread.jsonl` | the shared conversation (HUD, voice, Telegram) |
| `~/.hermes/` | Hermes; `profiles/monosapiens/` is the agent (skills, plugin, jobs, memory, sign-ins) |
| `~/monosapiens/` | **your vault**: plain Markdown, opens in Obsidian, nightly git history |
| `/Applications/CuaDriver.app` | the computer-use helper |
| `~/Library/LaunchAgents/` | `com.monosapiens.voice`, `ai.hermes.gateway`, `com.monosapiens.dashboard` |
| `~/Library/Logs/monosapiens-*.log` | install, voice and dashboard logs; Hermes logs in `~/.hermes/profiles/monosapiens/logs/` |

## Restarting, updating, uninstalling

- **After a restart** all three services start at login. Open the HUD again; nothing else to do.
- **Restart by hand:** Settings → System, or `~/.monosapiens/app/install/restart.sh` (`restart.sh voice`
  restarts only the voice server).
- **Update:** a bar says **Update available** once a day's check finds one (from `twiss-io/monosapiens-app`,
  `main`; needs a GitHub sign-in with access). **Update** opens Settings → System → Updates → **Update now**, or `~/.monosapiens/app/install/update.sh`
  (`--check` only reports). It never moves Hermes past the version Monosapiens was tested with.
- **Uninstall:** `~/.monosapiens/app/install/uninstall.sh` (or `install/uninstall.sh` in the repo). It backs up
  first to `~/monosapiens-backup-<date>/` and keeps your vault; `--vault` moves the vault into the backup too,
  `--keep-hermes` leaves Hermes installed.

## If something goes wrong

| Symptom | Fix |
|---|---|
| A stage fails in Setup | **Show install log**; fix what it says; open Setup again: it skips finished stages |
| Chats fail with "the 'anthropic' package is required" | `hermes pm install --extra anthropic && hermes gateway restart` (the installer does this for Claude sign-ins) |
| HUD says Hermes is restarting / doesn't answer | `~/.monosapiens/app/install/restart.sh` |
| "Port 8765 is in use" | another voice server is running; re-run with `MS_REPLACE_PORT=1` or stop it |
| Your Mac's apps stays "not yet" | System Settings → Privacy & Security → Accessibility / Screen Recording: switch on CuaDriver; if it's on but not seen: `tccutil reset Accessibility com.trycua.driver`, `tccutil reset ScreenCapture com.trycua.driver`, then the buttons again |
| Your own domain: the address doesn't open | `cloudflare.sh status`; the domain must be in the Cloudflare account you signed in with; this Mac must be awake; the tunnel's log is `~/Library/Logs/monosapiens-cloudflared.log` |
| From anywhere: the address doesn't open | the other device must be signed in to the same Tailscale; this Mac must be awake; `remote.sh status` says what's missing; "Turn on" again after enabling HTTPS in Tailscale |
| Google sign-in won't finish | make sure the client file is a **Desktop app** client and the consent screen lists you as a test user |
| Check everything | `~/.monosapiens/app/install/check.sh` runs the live checks and prints PASS/FAIL |

More in [TROUBLESHOOTING.md](TROUBLESHOOTING.md) and [known-issues.md](known-issues.md).
