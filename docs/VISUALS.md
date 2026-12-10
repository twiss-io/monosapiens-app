# Changing how Monosapiens looks

For a builder restyling the **web HUD** (the dashboard, `server/hud/` on `main`) or the **Unity app**
(`unity/` on `v1-unity`, Unity 6000.3.30f1). Both are front ends only: they draw what the backend sends.

## Ground rule for both

**Don't change what the backend sends to make a screen easier.** Both front ends (and the agent) read the
same API. If a screen needs new data, add a field and keep the old ones. The endpoints are listed in
[ARCHITECTURE.md](ARCHITECTURE.md); `server/pages_api.py` and `server/server.py` serve them.

## Web HUD

### Where things are (`server/hud/`)

| File | What it holds |
|---|---|
| `index.html` | The shell: header, sidebar, Home (the pillar ring, cards, chat bar, dock), the boot sequence, the 3D background (three.js), icons (`ic()`), the base styles and theme variables (`:root`) |
| `redesign.css` | The page look: cards (`.mCard`), page layouts (`.loGrid3`, `.stGrid`…), lists, pills |
| `game.css` | The game layer: gold buttons (`.btn.gold`, `.onbBtn`), active tabs and pills, glows, level-up moments |
| `kit.js` | The page kit every page uses: `MS.route`, `MS.page` (title + tabs), `MS.api` (server calls), `MS.toast`, `MS.confirm`, `MS.empty`, `MS.when`, `MS.esc` |
| `look.js` | Appearance settings (accent, text size, reduce motion, stars, clock) applied as `data-*` attributes on `<html>` |
| `pages/*.js` | One file per page: `lifeos.js` (Life OS and pillar pages), `settings.js`, `chat.js`, `people.js`… Each calls `MS.route("name", { mount(el, params) {…} })` |
| `assets/` | The avatar and other images |

## Unity app

### Where things are (`unity/Assets/Monosapiens/`)

| Path | What it holds |
|---|---|
| `Resources/Theme.uss` | Theme variables (`--gold`, `--gold-hi`, `--gold-lo`, `--txt`, `--dim`, `--line`, `--rim`, rarity colours) and base styles; also the `.frame` the whole app is drawn in |
| `Resources/Styles/*.uss` | One stylesheet per page (`lifeos.uss`, `settings.uss`, `home.uss`…), all loaded at start |
| `Resources/Art/` | Painted art (≈180 PNGs): pillar emblems `em-*`, icons `ic-*`, scenes and islands, agent portraits, level badges, rank frames, ribbons, cards |
| `Resources/Fonts/` | Inter Regular and SemiBold |
| `Resources/PanelSettings.asset` | Scaling: a fixed **1672×941** design frame, scale mode **Expand** so it always fits the window |
| `Scripts/UI/Ui.cs` | The building blocks: `Ui.Card`, `Ui.Head`, `Ui.Row`, `Ui.Col`, `Ui.L` (label), `Ui.Tag`, `Ui.Btn`, `Ui.Primary`, `Ui.Bar`, `Ui.Field`, `Ui.Note`, `Ui.Empty`… (USS can't do gradients, glows or ornate corners, so those are drawn here and in `Svg.cs`) |
| `Scripts/UI/Art.cs` | Which art file each pillar, icon, level and rank uses (`Art.Emblem`, `Art.PillarIcon`, `Art.LevelBadge`…) |
| `Scripts/Pages/*.cs` | One class per page (`LifeOsPage`, `SettingsPage` + `SettingsMore`, `HomePage`…) |
| `Scripts/App.cs` | The shell: header, sidebar, dock, routing, sign-in |
| `Scripts/Core/` | `Api` (server calls), `LifeState` (the shared snapshot, `LifeState.Short()` pillar names), `Live` (the live connection), `Demo` |
| `Editor/Setup.cs` | Project setup and the Mac build (`BuildMac`) |
