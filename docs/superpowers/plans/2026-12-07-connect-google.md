# Connect Google Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guided, optional "Connect Google" step in Monosapiens Setup (and the terminal installer) that connects each person's own Google account through Hermes's google-workspace add-on, so the HUD calendar fills and the agent can use Gmail, Calendar, Drive, Docs, Sheets and Contacts.

**Architecture:** Hermes does all Google work: its `google-workspace` skill stores the client file, makes the sign-in link, exchanges the code, keeps the token and makes every API call. We add (1) the installer pieces Hermes needs in the monosapiens profile, (2) a helper `install/connect_google.py` that drives Hermes's `setup.py` and catches Google's redirect on `localhost:1` so nobody pastes anything, and (3) a SwiftUI guide screen in the Setup app, modelled on the Telegram screen.

**Tech Stack:** Bash (install.sh), Python 3 run on Hermes's own interpreter (same pattern as `install/connect-telegram.sh`), SwiftUI (app/MonosapiensSetup.swift, built by app/build.sh), pytest for helper unit tests.

**Spec:** `docs/superpowers/specs/2026-12-07-connect-google-design.md`

## Global Constraints

- Everything Google goes through Hermes's google-workspace add-on: our code guides and relays only (owner, 2026-12-07).
- Client file and token live in the monosapiens profile: `~/.hermes/profiles/monosapiens/` (`google_client_secret.json`, `google_token.json`), written by Hermes's `setup.py` with `HERMES_HOME` set to that profile.
- The client file, the auth code and the token are never printed, logged or sent anywhere but Google.
- Logins must not expire weekly: the guide includes "Publish app" before sign-in.
- Optional: skipping Google never blocks or fails the install.
- Copy follows the Setup app's voice: short plain sentences, no jargon ("sign-in client", not "OAuth client", except where Google's own page uses the term and the person must find it).

### Deviation from the spec (found while planning)
The installed Hermes `setup.py` has no `--services`/`--format json`: it always asks for all eight scopes (Gmail read/send/modify, Calendar, Drive, Contacts read, Sheets, Docs). So the spec's screen 1 ("what to connect") is dropped. The guide switches on all six APIs with one link, and Google's consent screen lets the person untick anything; Hermes accepts partial scopes (`OAUTHLIB_RELAX_TOKEN_SCOPE`).

## Review Focus

1. **Port 1 can't be opened** (another app has it, or the Mac blocks it): the screen must fall back to a paste box ("copy the address from the browser bar") and finish through the same `--auth-code` path.
2. **A different machine on the network hits port 1**: macOS only allows port 1 on all interfaces, so the listener must answer only `127.0.0.1`/`::1` peers and only a request whose `state` matches Hermes's pending session.
3. **Wrong file dropped** (a "web" client, a random JSON, a Desktop client from another project already in use): Hermes rejects non-client files; the screen shows its message and stays on the file step.
4. **Person stops halfway and comes back later**: re-opening Connect Google with a valid token goes straight to "Connected"; with a stored client file but no token it starts at sign-in.
5. **Google says "access blocked" or "API not enabled"** after sign-in: the error maps to the guide step that fixes it, with that step's Open button.

---

### Task 1: Hermes Google add-on ready in the monosapiens profile

**Files:**
- Modify: `install/install.sh` (stage_profile, after the profile install; `title` unchanged)
- Modify: `profile/scripts/ms_calendar_sync.py:12-17`

**Interfaces:**
- Produces: `$HOME/.hermes/profiles/monosapiens/skills/productivity/google-workspace/` (a copy of Hermes's bundled `~/.hermes/hermes-agent/skills/productivity/google-workspace/`), Google libraries installed in Hermes's dependency environment.

- [ ] **Step 1: Check the current failure**

Run: `hermes -p monosapiens skills list | grep -c google-workspace`
Expected: `0`

- [ ] **Step 2: In stage_profile, copy the bundled skill and install its libraries**

`rsync -a --delete "$HERMES_AGENT/skills/productivity/google-workspace/" "$PROFILE_HOME/skills/productivity/google-workspace/"` (only that one skill: the profile deliberately carries no other bundled skills), then run Hermes's own `setup.py --install-deps` with Hermes's Python, `HERMES_HOME=$PROFILE_HOME`, via the same python-resolution lines as `connect-telegram.sh` (factor them into `install/hermes-python.sh`, sourced by both, exporting `HERMES_PY` and `HERMES_AGENT`). A failed deps install logs a warning and does not fail the stage (Google is optional). Dry run unchanged.

- [ ] **Step 3: ms_calendar_sync.py looks in the profile first, then Hermes's bundled copy**

`api` = first existing of `home/skills/productivity/google-workspace/scripts/google_api.py` and `Path.home()/".hermes/hermes-agent/skills/productivity/google-workspace/scripts/google_api.py"`. Exit message unchanged when neither exists. Copy the edited script into `~/.hermes/profiles/monosapiens/scripts/`.

- [ ] **Step 4: Run the stage for real and verify**

Run: `bash install/install.sh --stage profile` then `hermes -p monosapiens skills list | grep -c google-workspace`
Expected: `1`; and `"$HERMES_PY" -I -c 'import hermes_bootstrap, pm; pm.ensure_import("google"); print("ok")'` (with the agent dir on sys.path as in the helper) prints `ok`.

- [ ] **Step 5: Commit** (only when the owner asks for commits)

---

### Task 2: Helper `connect_google.py`

**Files:**
- Create: `install/connect_google.py`, `install/connect-google.sh`
- Test: `tests/install/test_connect_google.py`

**Interfaces:**
- Consumes: `install/hermes-python.sh` (Task 1); Hermes `setup.py` at `$PROFILE_HOME/skills/productivity/google-workspace/scripts/setup.py`, flags `--check`, `--check-live`, `--client-secret PATH`, `--auth-url`, `--auth-code URL`; its stdout lines `OK: Client secret saved…`, `ERROR: …`, `LIVE_CHECK_OK…`, `LIVE_CHECK_FAILED…`; pending file `google_oauth_pending.json` with `state`.
- Produces (CLI, all print JSON lines `{"event": ..., ...}` when `--json`, plain text otherwise):
  - `connect-google.sh status [--json]` → `{"event":"status","state":"connected"|"has_client"|"new"}`
  - `connect-google.sh find-file [--json]` → `{"event":"file","path":...}` or `{"event":"file","path":null}`
  - `connect-google.sh store PATH [--json]` → `{"event":"stored"}` or `{"event":"error","message":...,"step":3|5|null}`
  - `connect-google.sh sign-in [--json]` → `{"event":"open","url":...}`, then `{"event":"paste_needed"}` if port 1 is unavailable (reads one line on stdin: the pasted address), then `{"event":"done","today":N}` or `{"event":"error","message":...,"step":...}`
- Pure functions (unit-tested, no Hermes needed):
  - `newest_client_file(folder: Path) -> Path | None` — newest `client_secret*.json` whose JSON has an `"installed"` key.
  - `callback_url(request_line: str, peer_ip: str, expected_state: str) -> str | None` — returns `http://localhost:1` + path when the peer is `127.0.0.1`/`::1`/`::ffff:127.0.0.1`, the path has `code=` and `state` matches; else `None`.
  - `error_step(message: str) -> int | None` — `access_denied`/`403`/`blocked` → `4`; `has not been used`/`is disabled`/`accessNotConfigured` → `2`; `invalid_client`/`not a Google OAuth client` → `5`; else `None`.

- [ ] **Step 1: Write the failing tests**

```python
def test_newest_client_file_skips_web_clients(tmp_path):
    (tmp_path / "client_secret_old.json").write_text('{"installed": {}}')
    (tmp_path / "client_secret_web.json").write_text('{"web": {}}')   # newer, wrong type
    os.utime(tmp_path / "client_secret_old.json", (1, 1))
    assert newest_client_file(tmp_path).name == "client_secret_old.json"

def test_newest_client_file_none(tmp_path):
    assert newest_client_file(tmp_path) is None

def test_callback_accepts_loopback_with_matching_state():
    line = "GET /?state=abc&code=4/xyz&scope=a%20b HTTP/1.1"
    assert callback_url(line, "127.0.0.1", "abc") == "http://localhost:1/?state=abc&code=4/xyz&scope=a%20b"

def test_callback_rejects_other_hosts_and_wrong_state():
    line = "GET /?state=abc&code=4/xyz HTTP/1.1"
    assert callback_url(line, "192.168.1.20", "abc") is None
    assert callback_url(line, "127.0.0.1", "other") is None
    assert callback_url("GET /favicon.ico HTTP/1.1", "127.0.0.1", "abc") is None

def test_error_step():
    assert error_step("Error 403: access_denied") == 4
    assert error_step("Gmail API has not been used in project 12") == 2
    assert error_step("ERROR: Not a Google OAuth client secret file") == 5
    assert error_step("timeout") is None
```

Import the module by path (`importlib.util.spec_from_file_location`) so tests run on plain `python3 -m pytest` without Hermes.

- [ ] **Step 2: Run them to verify they fail**

Run: `python3 -m pytest tests/install/test_connect_google.py -q`
Expected: FAIL (module/functions missing)

- [ ] **Step 3: Implement the helper**

Same shape as `connect_telegram.py` (sys.argv[1] = Hermes agent dir; `HERMES_HOME` set to the profile before any Hermes import; `import hermes_bootstrap`). Run `setup.py` in-process with `runpy.run_path` under redirected stdout and a patched `sys.argv`, catching `SystemExit` → `(code, output)`; never echo its output when it could contain secrets (`store`, `--auth-code`): pass through only lines starting with `OK:`/`ERROR:`/`LIVE_CHECK`. `sign-in`: run `--auth-url`, read `state` from the pending file, try to listen on `0.0.0.0:1` and `[::]:1` (5-minute timeout), emit `open`; on the first request where `callback_url` returns a URL, answer with a small "Monosapiens is connected. You can close this tab." page, close the sockets, run `--auth-code <url>`, then `--check-live`, then the calendar sync script once (`profile/scripts/ms_calendar_sync.py` via the profile's copy) and count today's events from `~/monosapiens/.cache/calendar-today.json` for `today`. If binding fails, emit `paste_needed` and read the address from stdin instead. `connect-google.sh` mirrors `connect-telegram.sh`, sourcing `install/hermes-python.sh`.

- [ ] **Step 4: Run the tests**

Run: `python3 -m pytest tests/install/test_connect_google.py -q`
Expected: 5 passed

- [ ] **Step 5: Smoke-test against Hermes without signing in**

Run: `install/connect-google.sh status --json` → `{"event": "status", "state": "new"}`; `install/connect-google.sh store /etc/hosts --json` → an `error` event, nothing written to the profile. Paste fallback: support `MS_GOOGLE_NO_LISTEN=1` (skip binding, as if port 1 were taken); with a stored test client, `MS_GOOGLE_NO_LISTEN=1 install/connect-google.sh sign-in --json </dev/null` → `open`, then `paste_needed`, then an `error` event (empty paste), and the process exits.

- [ ] **Step 6: Commit** (only when the owner asks)

---

### Task 3: Setup app "Connect Google" screen

**Files:**
- Modify: `app/MonosapiensSetup.swift` (Installer: Google state + process handling; new `GoogleView`; card on `DoneView`; `RootView` case; `MS_AUTOGOOGLE=1` test hook like `MS_AUTOTELEGRAM`)

**Interfaces:**
- Consumes: the `connect-google.sh` commands and events from Task 2, run with `hermesEnv` from `appDir/install/`.
- Produces: `Installer.Phase.google`; `@Published var gStatus: GoogleStatus` with cases `.guide, .file, .signingIn, .paste, .done, .failed`; `func connectGoogle()`, `func storeGoogleFile(_ url: URL)`, `func signInGoogle()`, `func submitGooglePaste()`, `func leaveGoogle()`.

- [ ] **Step 1: Card on the Ready screen**

Same style as the Telegram card, above it: "Connect Google (optional)" / "Calendar, Gmail and Drive. About 10 minutes, once." When connected: "Google connected" / "N events today". `connectGoogle()` first runs `status`: `connected` → `.done`; `has_client` → `.signingIn` path; `new` → `.guide`.

- [ ] **Step 2: Guide screen (`.guide`)**

Title "Connect Google", subtitle "You make your own private Google sign-in for Monosapiens. Google asks for this once." Five numbered rows, each one line plus an **Open** button; ticking a row's checkbox is only for the person's own tracking:
1. "Create a project named Monosapiens." → `https://console.cloud.google.com/projectcreate`
2. "Switch on Gmail, Calendar, Drive, Docs, Sheets and Contacts." → `https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,docs.googleapis.com,sheets.googleapis.com,people.googleapis.com`
3. "Set up the sign-in screen: app name Monosapiens, your email, audience External." → `https://console.cloud.google.com/auth/branding`
4. "Publish it, so you don't get logged out every week." → `https://console.cloud.google.com/auth/audience`
5. "Create a client: type Desktop app. Download its file." → `https://console.cloud.google.com/auth/clients/create`
Button "I have the file" → `.file`.

- [ ] **Step 3: File screen (`.file`)**

Drop zone accepting a `.json` file URL (`onDrop(of: [.fileURL])`), plus "Choose file…" (`NSOpenPanel`, json only). On appear, run `find-file`; if found, show "Found client_secret_…json in Downloads. Use it?" with a Use button. Any choice calls `store`; `stored` → `signInGoogle()`; `error` → message under the drop zone, plus "Open step N" when `step` is set.

- [ ] **Step 4: Sign-in (`.signingIn`, `.paste`)**

Before opening the browser, show: "Google will warn that it hasn't verified this app. That's your own app: click Advanced, then Go to Monosapiens." `sign-in` runs as a long-lived process (stdin kept open); `open` → `NSWorkspace.open(url)` and a "Waiting for Google…" spinner with "Open the sign-in page again"; `paste_needed` → `.paste` with a field "Paste the address from your browser's address bar" that writes one line to the process's stdin; `done` → `.done` showing "Connected. N events today."; `error` → `.failed` with the message, "Open step N" when set, and "Try again".

- [ ] **Step 5: Dry run walks every screen**

In `dryRun`, fake events: `status new` → guide; "I have the file" → file with a found file; Use → signing in for 3 s → done with 3 events. `MS_AUTOGOOGLE=1` on the Ready screen opens it after 2 s.

- [ ] **Step 6: Build and screenshot**

Run: `bash app/build.sh` → `Built: …`; launch with `MS_DRY_RUN=1 MS_AUTOSTART=1 MS_AUTOSIGNIN=chatgpt MS_AUTOGOOGLE=1` and capture the window every 3 s (`screencapture -l`, window id from `CGWindowListCopyWindowInfo`) as done for Telegram.
Expected: guide, file, signing-in and done screens all fit the 520×640 window with nothing clipped.

- [ ] **Step 7: Commit** (only when the owner asks)

---

### Task 4: Terminal path, docs, live check

**Files:**
- Modify: `install/install.sh` (end-of-install offers: Google after the Telegram offer)
- Modify: `docs/how-it-works.html`, `docs/installer.html` (Connect Google + Telegram sections; Google moves from "Still to do" to built); republish artifacts `fedc05a5-ad58-42a3-8386-01aca7fd05ee` and `fb3ab8eb-0f77-4354-8ad4-88283d2b09e0`
- Modify: `docs/superpowers/specs/2026-12-07-connect-google-design.md` (record the screen-1 deviation)

- [ ] **Step 1: Terminal offer**

Interactive installs ask "Connect Google (Calendar, Gmail, Drive)? About 10 minutes. [y/N]"; yes prints the five steps with their links, asks for the file path (Enter = the `find-file` suggestion), runs `store`, then `sign-in`. Run: `bash -n install/install.sh` → no output.

- [ ] **Step 2: Copy new files into the installed app and rebuild**

`cp install/{connect-google.sh,connect_google.py,hermes-python.sh,connect-telegram.sh,install.sh} ~/.monosapiens/app/install/`; `bash app/build.sh`.

- [ ] **Step 3: Live check with the owner**

The owner connects their own Google account from the rebuilt app. Then: `install/connect-google.sh status --json` → `connected`; `~/monosapiens/.cache/calendar-today.json` exists; the HUD calendar card shows today's events; ask the agent by voice "what's on my calendar today?" and it answers from Google.

- [ ] **Step 4: Docs and artifacts updated, then commit** (only when the owner asks)
