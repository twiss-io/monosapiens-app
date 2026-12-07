# Connect Google: design

Date: 2026-12-07 · Size: small change (one new Setup screen, one helper, two fixes)

## Intent
Each person connects **their own** Google account so Monosapiens can use their Calendar,
Gmail and the rest. Decided by the owner (2026-12-07): "can we do A? since this is all
individual". So every person makes their own Google sign-in client; there is no shared
Monosapiens client.

## Goals
- An optional **Connect Google** card on the Setup app's Ready screen, next to Connect Telegram.
- A guided screen that takes a non-technical person through Google Cloud one step at a time,
  each step with a button that opens the exact page.
- Signing in needs no copy-pasting of codes or URLs.
- When it's done, the HUD calendar card fills and the agent can read mail and calendar.
- The same guide in the terminal (`install/connect-google.sh`) for script users.

## Non-goals
- A shared client, Google's app review, or Workspace-admin setups.
- Outlook or iCloud.
- Accounts with Advanced Protection (their admin must allow the client; we say so and stop).

## Anti-goals
- The client file or the login token never leaves the Mac and is never printed or logged.
- Logins must not expire weekly (the default for apps left in Google's "Testing" mode).

## Approaches considered
| | Approach | Trade-off | Picked |
|---|---|---|---|
| A | Each person makes their own Google client, guided by the app | Works for anyone, no limits; ~10 min once | **Yes** (owner) |
| B | One shared Monosapiens client | One click, but capped at 100 hand-added people and depends on the owner's client | No |
| C | macOS Calendar permission | No Google setup, but calendar only | No |

## Change during planning
The installed Hermes `setup.py` always requests all eight scopes (no `--services`), so screen 1
("what to connect") was dropped: the guide switches on all six APIs and Google's consent screen
lets the person untick any permission (Hermes accepts partial scopes).

## Change after review
Browsers refuse Hermes's return address `http://localhost:1` (port 1 is on every browser's
blocked list). The helper keeps Hermes's own sign-in session and only moves its return address to
a free local port on this Mac (127.0.0.1/::1), via the `redirect_uri` field Hermes's pending-session
file already carries and `--auth-code` reads back. If no port can be opened, a paste box appears.

## The screens (my calls, correctable)
1. **What to connect.** Checkboxes: Calendar (on), Gmail (on), Drive · Docs · Sheets (off),
   Contacts (off). This sets which Google APIs are switched on and which permissions are asked.
2. **Guide, 5 steps**, each a row with one line of instruction and an **Open** button:
   1. Create a project (name it "Monosapiens").
   2. Switch on the APIs: one link that switches on every API picked in screen 1 at once.
   3. Set up the consent screen: app name "Monosapiens", your email, audience **External**.
   4. **Publish the app** (Audience → Publish). This stops the weekly logout. Google will show
      "unverified app" on sign-in; that's expected for your own app.
   5. Create an OAuth client of type **Desktop app** and download its file.
3. **Add the file.** Drag the downloaded `client_secret_….json` in, or the app finds the newest
   one in Downloads and asks "Use this one?".
4. **Sign in with Google.** Opens the browser; a listener on this Mac catches Google's answer
   by itself. The screen explains the "Google hasn't verified this app → Advanced → Go to
   Monosapiens" warning before they see it.
5. **Done.** A live check reads today's events ("Connected: 3 events today") and runs the
   calendar sync once, so the HUD card fills straight away.

Errors map to plain fixes: "access blocked / 403" → back to step 3/4 with that page's button;
"API not enabled" → step 2's button.

## Under the hood
- **Everything goes through Hermes's own Google add-on** (owner, 2026-12-07: "we are connecting
  through hermes right? similar to telegram, we are just showing an extension from our end").
  Our code only guides and relays. `install/connect_google.py`, run with Hermes's own Python
  (like the Telegram helper), with JSON-line output for the app and a plain mode for the terminal:
  - stores the client file: `setup.py --client-secret`;
  - gets the sign-in link: `setup.py --auth-url --services <picked> --format json`;
  - Hermes redirects the browser to `http://localhost:1` after approval. The helper listens on
    that port for that moment only, catches the redirect, shows a "You can close this tab" page,
    and hands the full URL to `setup.py --auth-code`. Nobody copies anything;
  - verifies with `setup.py --check-live`.
  Hermes stores the token and does all Google calls; a Hermes update keeps working for us.
- Token and client file live in the **monosapiens profile** (`~/.hermes/profiles/monosapiens/`),
  not the default profile.
- Installer: add the Google libraries to Hermes's environment (`setup.py --install-deps`).
- Fix `profile/scripts/ms_calendar_sync.py`: look for the Google add-on in the profile, then in
  `~/.hermes/skills`.

## Testing
- Dry run: walk all five screens with fake answers, screenshot each.
- Real: the owner connects their own Google account on this Mac (needs them in the browser).

## Left to the builder
- Exact token-file format Hermes's Google add-on expects (read `_hermes_home.py` / `google_api.py`).
- The API IDs for the one-click "switch on APIs" link.
