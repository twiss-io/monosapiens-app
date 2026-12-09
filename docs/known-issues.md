# Known issues

Found on 2026-12-09 while testing the web HUD with the real vault (the 12-pillar import, then filing "A Life So Far"
through the Chat page). Fixed issues are listed at the bottom with the commit that fixed them.

## Open

### Home page

1. **AI Noticed is out of date.** It says Faith & Inner Compass is "0% known and has never been updated" with "5
   onboarding questions left", but Faith is 82% known and all 5 questions are answered. The card reads
   `<vault>/.cache/noticed.json`, which `profile/scripts/ms_noticed.py` writes on a schedule. Nothing refreshes it
   when the vault changes (HUD edits, imports, agent filing). Fix: regenerate it when the vault changes (as the
   pillar-percent cache does), or compute the notices on request in `life.py`.
2. **Ecosystem Overview text overflows its card.** Long business lines, such as "SP FinTech: Instagram page…" and
   "Supercane: … MCP backend", run out of the left column and across the pillar map. Fix: wrap or clamp the item
   text inside the card, and show the full line on hover.
3. **The gold button label is cut off** ("Yes, let…") in the Monosapiens card at 1600px wide. The two buttons
   don't fit side by side. Fix: shorter labels, or let the row wrap.
4. **The achievement pop-up blocks the chat bar.** "Achievement Unlocked" covers the page and catches clicks on
   Send. Escape doesn't close it. Fix: close it on Escape and on a click outside, and don't let it block the chat
   bar.
5. **The welcome tour reappears.** The onboarding overlay showed again on later loads after Skip, while
   `profile.md` says `onboarding: in-progress`. Check what Skip should write and what the overlay checks before
   showing.

### Approvals

6. **Topic chats still can't show approvals.** The fix below covers Main (`/api/chat`) only. Chats started from
   the Chat page's "+" go through `/api/chats/{id}/send` (`hermes.send`). They have the same gap: a risky step
   waits for an approval nobody sees until Hermes times out (about 5 minutes). Fix: give that route the same
   run-status watcher.
7. **The workaround depends on Hermes internals.** Typed chats are handed to Hermes's always-on bot. Its stream
   reports a placeholder run id, and `execute_code` approvals go to a messaging notifier that an HTTP client can't
   receive. The server finds the real run in the profile's `state.db` (`session_admissions`) and reads the
   approval from `GET /v1/runs/{id}` (`pending_controls`). A Hermes upgrade that changes that table or the status
   shape breaks it silently: cards stop appearing. Worth an upstream report, and a test that runs against a real
   Hermes.
8. **Unity ignores `approval_closed`.** When an approval is answered elsewhere (web Chat page, Home), the Unity
   pop-up stays open, and answering it then does nothing. Fix: close `Moments.Approval` on `approval_closed` with
   a matching `approval_id` or `run_id` (`jarvis-v1`, `Scripts/App.cs` live events).
9. **The v0-game-ui branch has the old chat page.** `jarvis-v0game` (branch `v0-game-ui`) has its own
   `pages/chat.js` without the approval cards. Port the change before that branch goes live.

12. **A process that reads the HUD code can still approve.** Approvals must now come from the HUD page (a
    browser Origin on the HUD's host) or from a socket holding the HUD code. Both stop the agent calling the
    endpoints directly. But the code sits in `~/.monosapiens/app/server/.env`, readable by anything running as
    you, and a script can fake an Origin header. An agent that first gets a command approved to read that file
    could then approve its own later steps. A full fix needs proof that a person is present that the agent can't
    read: for example a session secret held only in the browser, or answering only from the Unity app, which
    keeps it in memory. Smart mode's reviewer should also refuse commands that read `.env` files.

### Agent behaviour

10. **The agent repeats an old failure instead of retrying.** After a timed-out approval, the next message ("Here's
    a write-up…") got "Nothing has been filed yet… please confirm", from memory, with no new attempt. It wrote
    only after an explicit "go ahead". Consider a line in the profile's SOUL/skills: after a timed-out or rejected
    approval, retry when the person repeats the request.

### Tooling

11. **Running `pytest` at the repo root fails.** It collects `server/scripts/ws_e2e_test.py`, which is a script,
    not a test, and errors. `pytest tests` works (153 passed). Fix: add `testpaths = tests` to the pytest config,
    or rename the script.

## Fixed

- **Agents could answer their own approvals** (security review, 2026-12-09). A voice socket with no Origin header
  was accepted without the HUD code, so any local process could receive approval requests and answer them. Every
  socket now needs the code (the push-to-talk client and e2e script send it from `JARVIS_HUD_TOKEN`).
  `/api/chat/approvals/{id}` only accepts answers from the HUD page, never from a script. See open item 12 for
  what remains.

- **Typed-chat approvals never reached the HUD** (the turn sat on "thinking…" until Hermes gave up). `/api/chat`
  now watches the run's status and records waiting approvals (`server/chat_approvals.py`). The Chat page shows an
  Approve / Reject card with "Show what it will run". The request is pushed to open HUDs (Home Approvals list,
  Unity pop-up) and can be answered from any of them (`GET/POST /api/chat/approvals`).
- **The Home Monosapiens card went out of date.** It showed the last 3 exchanges from page load and skipped
  anything sent from the Chat page. It now follows Main from every source (Chat page, Home, voice, Telegram),
  without duplicates, and catches up when you come back to Home. The gold button answers the agent's latest
  question ("Yes, go ahead") when there is one.
