# Monosapiens cockpit for Mac

This package adds a desktop and mobile view to the [existing Mac server](https://github.com/twiss-io/monosapiens-app/commit/9e441d84755f0601f164a20e4d10f9ebeeb692a9). It uses that Mac’s vault and sessions. It contains no account settings or personal records.

## Open your cockpit

1. Start the Mac server as its usual user and check that your original dashboard opens. For a new server, follow [the Mac setup guide](https://github.com/twiss-io/monosapiens-app/blob/9e441d84755f0601f164a20e4d10f9ebeeb692a9/docs/INSTALL.md).
2. Extract the entire ZIP outside the installed app. Keep the extracted folder to restore this version later. Double-click **Open-Cockpit.command** without administrator privileges. The installer checks the bundled page, the existing dashboard and the local sign-in requirement before it writes a page.
3. Visit [the new cockpit on this Mac](http://localhost:8765/hud/cockpit/). The [original dashboard](http://localhost:8765/hud/) remains available. Sign in on your own device. Keep the access code and any private links to yourself.
4. To use a phone, use the HTTPS cockpit address printed by the script if one is configured. The script reads saved addresses. It does not enable remote access or check remote connectivity. On the original dashboard, **Settings → Models & connections → Use from anywhere** explains how to set up a connection. Keep the Mac awake.

## Upgrade and restore

- A first installation adds `~/.monosapiens/app/server/hud/cockpit/index.html`. Running the same installer twice leaves the page unchanged.
- A recognized upgrade preserves the previous page outside the served folder in `~/.monosapiens/cockpit-versions/`. Only the verified 18 December 2026 package and pages saved by this installer are recognized. An unknown or edited page, damaged archive or linked folder stops the installation. Preserve local edits and review them before trying again.
- To undo a change, double-click **Restore-Cockpit.command** from the package that installed the current page. An upgrade restores the verified previous page. A first installation removes only the matching cockpit page. The command checks that the page still matches. The original dashboard, vault and server remain in place.
- Keep each version’s extracted package to roll back several releases in order. Refresh the browser after a change. A restore is local and works while the server is offline.
- If the installer reports that publication succeeded but the address could not be opened, verify your server is using this checkout. You can still run the restore command. A server update can replace files under its HUD directory.

## Verify the result

Check the name, local date and time. Open Timeline and move to a different day, then return to Today. In a disposable test account, create a note, reload and find it under Notes. To test a conversation, ask for a new task and review **Check vault** and **Tasks** after the reply. Filing can continue in the background. A change reported by the comparison may come from another connected device. Confirm the actual record before relying on it.

## What is connected

| Surface | Data path and behavior |
|---|---|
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
