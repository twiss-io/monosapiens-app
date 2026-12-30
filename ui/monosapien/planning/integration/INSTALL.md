# Monosapiens cockpit for Mac

This package updates the dashboard and Memory Lane pages on an existing Monosapiens Mac. It contains no account settings or personal records. For the first upgrade to the conversation board, use **Update Monosapiens.command** from the full release first. That update supplies the matching vault service for saved boards, photos and journal entries. A dashboard-only ZIP cannot update the service.

## Open your cockpit

1. Start the Mac server as its usual user and check that your original dashboard opens. New users should run Monosapiens Setup from the same release.
2. Extract the entire ZIP outside the installed app. Keep the extracted folder to restore this version later. Double-click **Open-Cockpit.command** without administrator privileges. The installer verifies both bundled pages, the existing dashboard and the local sign-in requirement before it makes changes.
3. Visit [the new cockpit on this Mac](http://localhost:8765/hud/cockpit/). The [original dashboard](http://localhost:8765/hud/) remains available. Sign in on your own device. Keep the access code and any private links to yourself.
4. To use a phone, use the HTTPS cockpit address printed by the script if one is configured. The script reads saved addresses. It does not enable remote access or check remote connectivity. On the original dashboard, **Settings → Models & connections → Use from anywhere** explains how to set up a connection. Keep the Mac awake.

## Upgrade and restore

- A first installation adds `index.html` and `memory-lane.html` in `~/.monosapiens/app/server/hud/cockpit/`. Running the same installer twice leaves both files unchanged.
- A recognized upgrade preserves the previous pages in `~/.monosapiens/cockpit-versions/`. An unknown or edited page, damaged archive or linked folder stops installation. Preserve any local edits before trying again.
- To undo a change, double-click **Restore-Cockpit.command** from the package that installed this version. It checks both installed files and restores the previous pair. A page first added by that installer is removed. The original dashboard, vault and server remain in place.
- Keep each version’s extracted package to roll back several releases in order. Refresh the browser after a change. A restore is local and works while the server is offline.
- If the installer reports that publication succeeded but the address could not be opened, verify your server is using this checkout. You can still run the restore command. A server update can replace files under its HUD directory.

## Verify the result

In a disposable desktop workspace, type **Take notes** in Overview. Add a learning card, review the room and save. Refresh, ask to **Open my board**, and use the history menu to reopen it. Choose the saved card to visit Learning. Scroll down or choose **Records** to see its entry. In Memory Lane, choose **All rooms** to view the courtyard from above. The phone and remote interfaces retain their own access restrictions.

## Rebuilding both desktop pages

From `ui/monosapien`, run `npm ci --prefix cockpit`, then `node planning/day/build-memory-lane.mjs` to rebuild the room and shared glass styles, followed by `node build.mjs` for the desktop clients. For a release, refresh the two page digests and the combined update manifest against the final bytes and run `node planning/integration/test-release-package.mjs`. The connected board smoke test is `node planning/integration/test-lane-board.mjs --real-vault --photo --all-rooms`. It uses disposable vaults. Set `MONOSAPIENS_TEST_PYTHON` to a Python environment with the server and test dependencies.

## If you also use Windows

The Windows launcher uses a separately provisioned server in `%LOCALAPPDATA%\Monosapiens-Full\app`. Ask the person who set it up to back up the installation and update that server from the same release, preserving the vault, profile, keys and local configuration. The installed `server/pages_api.py` must include the board and study image endpoints. The Mac package only updates pages on the Mac.

Use the matching Windows checkout. In `ui/monosapien`, run `npm ci --prefix cockpit` and `node build.mjs`. Close the desktop client, restart its local server and reopen the app from the launcher. If you moved the checkout, rerun `planning/integration/desktop/install-desktop.ps1` to point the launcher at the updated desktop bridge. Check the board using the steps above. Each installation uses its own vault unless you have set up sharing separately.

Check the name, local date and time. Open Timeline and move to a different day, then return to Today. In a disposable test account, create a note, reload and find it under Notes. To test a conversation, ask for a new task and review **Check vault** and **Tasks** after the reply. Filing can continue in the background. A change reported by the comparison may come from another connected device. Confirm the actual record before relying on it.

## What is connected

| Surface | Data path and behavior |
|---|---|
| Board | Saves the reviewed entries to their pillars. The layout stores links and positions separately via `/api/vault/boards`. |
| Memory Lane | Opens within the desktop cockpit. Its room dashboards use the connected vault. |
| Overview | Reads the current profile, pillars and activity from `/api/life`, alongside tasks, contacts and calendar. Cached events are labeled. |
| Life OS and Chronicle | Profile, focus, directions, questions, goals and journal check-ins use versioned vault documents. Pillar details include measures, linked records, confirmation and forgetting. |
| Capture | Name cards are read locally before review. Contacts, tasks, notes and journal entries use the vault API. Editing supports record version checks. |
| Meetings | A recording, text export or summary can be reviewed before filing. Approved audio goes to `/api/vault/upload`, then the returned path is included in an inbox note. These are separate writes. An uploaded recording can remain if the note fails. The recorder accepts a supplied transcript. |
| Conversation | Typed turns use `/api/chat` and `/api/thread`. Voice input and playback use `/ws`. The default conversation is `monosapiens-main`. Voice transmits after the user starts listening. Closing stops the local stream. |
| Review | A request shown on screen can be denied or allowed once. Typed requests use the chat approval endpoint. Voice requests use the current socket. The agent’s own permission settings still apply. |
| Planning | Changes to calendars, projects, tasks and schedules depend on your connected services. Follow-up dates stored on task tags do not fire reminders. |
| Library | Edit and move notes, browse folders, upload files and manage memory. Card phone and email details live in the contact notes. |
| Settings and agents | Review system status, usage, agent capabilities and settings. Connected providers support model choices, backups, skills and automation controls. Credential entry, authorisation, restarts and installing updates stay in the original signed-in dashboard. |

## Boundaries

The original dashboard and connected agent remain responsible for authentication, transcription services, models, tools and external actions. A contact’s draft can open WhatsApp or email for review. Sending and reservation confirmation remain separate actions. An offline presentation has separate storage.


This package is for testing. Validate a physical Mac installation, sign-in, upgrade, rollback and your connected providers before general release.
