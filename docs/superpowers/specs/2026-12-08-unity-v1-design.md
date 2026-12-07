# Monosapiens v1 in Unity: design

Date: 2026-12-08. Branch `v1-unity` (from tag `v0`), Unity project in `unity/`.

## Decision
The user set the goal: "rebuild the whole v0 into unity v1 (for all the effects, animations, features, user experience
and interface go ahead and recommend and do it up for me)". The feasibility study (2026-12-08-unity-v1-feasibility.md)
recommended deepening the web HUD instead; the user chose Unity. This design keeps the study's risks in check:

- **Backend unchanged.** Hermes + vault + the Python server (FastAPI :8765) stay exactly as in v0. Unity is a new client
  of the same 80 HTTP endpoints and the `/ws` WebSocket. The web HUD keeps working as a fallback; both can run at once.
- **macOS native first** (Apple silicon). Not WebGL: WebGL has no IME and a weak audio path (voice). WebGL support is
  installed for later experiments only.
- **Auth:** the app asks once for the HUD code (the same one the web HUD uses), stores it in PlayerPrefs, and sends
  `x-jarvis-token` on every request. Native requests send no Origin, which the server already allows.

## Architecture (Assets/Monosapiens)
- `Core/Api.cs` — HTTP client (UnityWebRequest, async/await), JSON via Newtonsoft (com.unity.nuget.newtonsoft-json).
  Same error shape as the web `MS.api`: `{ok, data, message, conflict}`; 409 → conflict toast.
- `Core/Live.cs` — `/ws` client (System.Net.WebSockets). Events: life_changed, open_view, close_view, summon_panel,
  dismiss_panels, transcript, partial_transcript, agent_status, approval_request, status, error, done.
- `Core/Router.cs` — named pages with params (`projects/2`), mount/unmount, sidebar highlight, realm switch.
- `UI/` — UI Toolkit. One shell (`Shell.uxml`): header (brand, greeting, XP, streak, bell, avatar), sidebar, page host,
  shared chat bar + model switcher, bottom dock. `Theme.uss` ports the v0 game kit (gold-corner panels, banner titles,
  gem buttons/tabs, glowing XP bars, rarity, uncharted empty states). PanelSettings: Scale With Screen Size at the
  v0 reference 1672×941 (same fit-to-window behaviour, letterboxed).
- `Pages/` — one C# class per page, building VisualElements in code (Home, Chat, Life OS, Chronicle, Business,
  Projects, Calendar, Tasks, People, Knowledge, Automations, Plugins, Agent Guild, Settings) with the same data and
  actions as v0's pages/*.js, plus Check-in and Command Centre from the mockups.
- `Overlays/` — onboarding (6 steps), level-up, achievement unlocked, new connection, drawer (edit forms), confirm,
  toast. Tweened with a small in-house tween helper (no paid assets).
- `World/` — the 3D layer behind the UI, rendered by a URP camera with bloom: per-page realms (nebula colours, gold
  dust particles, floating crystals), the avatar core with orbiting rings, pillar islands on Life OS, level-up burst.
  Ambient motion only, no parallax (user preference).
- `Voice/` — push-to-talk: Microphone → PCM to `/ws`, TTS audio playback. Built after the pages.

## What Unity adds over v0 (the "game" layer)
Real-time 3D realms with bloom and particles, cinematic level-up / achievement moments with camera moves and bursts,
3D pillar islands and avatar core, animated page transitions, hover/press feedback on every control, sound effects
(UI clicks, XP gain, level-up) — all universal (no per-user content art).

## Build & verify
`unity build` (macOS, arm64) → `unity/Builds/Monosapiens.app`. Verification by running the Editor and capturing play
mode through the Unity CLI/MCP, against the demo vault only (never the real vault), with writes checked the same way
as v0 tests.

## Order
1. Core (Api, Live, Router), shell, theme, world background → build runs and shows the shell with live data.
2. Pages, in sidebar order, each verified against the running server.
3. Overlays and game moments. 4. Voice. 5. Polish: sounds, transitions, performance, packaging.
