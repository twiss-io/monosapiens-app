# Installing Monosapiens

Already installed? [Pair an iPhone or Android phone and test spoken replies](PAIR-PHONE.md).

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

## Refresh the dashboard on an existing Mac

After updating your Git checkout, leave the local server running and double-click **Update Dashboard.command** in the **app** folder. It checks the bundled page against the current commit, keeps a backup of a recognised previous dashboard and opens [Overview](http://localhost:8765/hud/cockpit/). If you need to undo that update, run `bash "app/Update Dashboard.command" --restore` in the same checkout before switching versions. It leaves the original dashboard, services and personal vault alone. Rebuild Setup separately to change the installer itself.

Look for **Start here** or **Getting to know you** on Overview. You can also [open guided onboarding](http://localhost:8765/hud/cockpit/?open=meet) directly. Completed profiles and reminders set to Tomorrow stay quiet.

Tap the waveform to start voice chat. After a pause of about 1.3 seconds, the app sends that turn, mutes the microphone during playback and listens again after a spoken reply. Choose **End chat** to stop. To send each turn manually, turn off **Hands-free voice chat** in Profile. Speaking requires a server voice or an installed English browser voice. **Text only** keeps the response silent.

## Install with Monosapiens Setup

1. **Get the app.** From a checkout of this repo: `app/build.sh` builds `dist/Monosapiens Setup.app`
   (needs the Xcode command-line tools: `xcode-select --install`). The app carries the whole of
   `install/`, `server/` and `profile/` folders. The build also copies the original portrait from
   `ui/monosapien/cockpit/public/figure/F-home.png` into the app’s resources.
2. **Open it.** Double-click. The first time, macOS may say it can't check the developer: right-click the app,
   choose **Open**, then **Open** again.
3. **Start installation.** Choose **Install Monosapiens**. If you already have an ElevenLabs API key and
   voice ID, you can enter them under **Custom voice (optional)** before starting.
4. **Watch progress.** The percentage counts completed steps. Some downloads take longer than others.
   Expand **Technical details** to see individual steps or **Show install log** to open
   `~/Library/Logs/monosapiens-install.log`.
5. **Choose your AI.** If prompted, connect ChatGPT, Claude, an API key or Nous Portal. Follow any
   browser prompts, return to Setup, review the models for typing and voice, then choose **Continue**.
6. **Open Monosapiens.** When **You’re all set.** appears, choose **Open Monosapiens**. Setup copies
   your private access code if available and opens your dashboard. Paste the code there only if requested.
   To see or copy the code again, reopen Setup and expand **Private access code**.
7. **Optional connections.** Reopen Setup at any time. Expand **Connections & preferences** to choose a
   page directly, or select **Guide me through setup**. Each of the following pages can be skipped.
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

- Setup opens `http://localhost:8765/hud/cockpit/` when `server/hud/cockpit/index.html` is installed.
  Otherwise it opens `http://localhost:8765/hud/` on this Mac. From another device on your network
  use `https://<this-mac>:8766/`, accept the certificate warning once, and add the address under Settings →
  Monosapiens → Access.
- Keep the **private access code** (also called the HUD code) secret. Find it in Setup or in
  `~/.monosapiens/app/server/.env` (`JARVIS_HUD_TOKEN`).
- You can type your first goal. To speak instead, allow microphone access in your browser when prompted.
- The dashboard guides you through your own goals. You can come back to the other pillars later.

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
| Setup pauses | Expand **Technical details**, check the failed step or **Show install log**, then select **Try again**. Completed steps are kept in this window. If setup failed before loading any steps, it retries from the beginning. |
| Chats fail with "the 'anthropic' package is required" | `hermes pm install --extra anthropic && hermes gateway restart` (the installer does this for Claude sign-ins) |
| HUD says Hermes is restarting / doesn't answer | `~/.monosapiens/app/install/restart.sh` |
| An existing folder blocks the vault | Check the folder path under **Technical details**. Move it yourself, or allow Setup to rename it with a timestamp on this attempt. Then select **Try again**. |
| Port 8765 is in use | Identify the app under **Technical details** and close it yourself. Setup can also stop it and unload old voice services with your permission for one attempt. Save your work first. |
| Your Mac's apps stays "not yet" | System Settings → Privacy & Security → Accessibility / Screen Recording: switch on CuaDriver; if it's on but not seen: `tccutil reset Accessibility com.trycua.driver`, `tccutil reset ScreenCapture com.trycua.driver`, then the buttons again |
| Your own domain: the address doesn't open | `cloudflare.sh status`; the domain must be in the Cloudflare account you signed in with; this Mac must be awake; the tunnel's log is `~/Library/Logs/monosapiens-cloudflared.log` |
| From anywhere: the address doesn't open | the other device must be signed in to the same Tailscale; this Mac must be awake; `remote.sh status` says what's missing; "Turn on" again after enabling HTTPS in Tailscale |
| Google sign-in won't finish | make sure the client file is a **Desktop app** client and the consent screen lists you as a test user |
| Check everything | `~/.monosapiens/app/install/check.sh` runs the live checks and prints PASS/FAIL |

More in [TROUBLESHOOTING.md](TROUBLESHOOTING.md) and [known-issues.md](known-issues.md).
