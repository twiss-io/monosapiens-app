# Changing how Monosapiens looks

For a builder restyling the **web HUD** (the dashboard, on `main`) or the **Unity app** (on `v1-unity`).
Both are front ends only: they draw what the backend sends and send back what you do. You can change every
pixel without touching the backend, the agent or the vault.

- [Ground rules for both](#ground-rules-for-both)
- [Web HUD](#web-hud)
- [Unity app](#unity-app)
- [Changing both the same way](#changing-both-the-same-way)
- [Before you push](#before-you-push)

## Ground rules for both

1. **Don't change what the backend sends to make a screen easier.** Both front ends (and the agent) read the
   same API. If a screen needs new data, add a field and keep the old ones. The endpoints are listed in
   [ARCHITECTURE.md](ARCHITECTURE.md); `server/pages_api.py` and `server/server.py` serve them.
2. **Real data only.** An empty state says what to do ("Tell Monosapiens…"); never fill a card with made-up
   rows. (The Unity app's Demo data switch is for product videos and is off by default.)
3. **Pillar names:** use the short names (Faith, Identity, Health, Time, People, Learning, Career, Brand, Work,
   Finance, Lifestyle, Legacy) on small labels; the full titles ("Faith & Inner Compass"…) come from the server.
   Several titles start with the same word, so never shorten by taking the first word.
4. **Every page must fit** 1440×900 (a 13" MacBook) and wider windows, and scroll instead of overlapping.
5. **Keep it calm.** Motion is decoration: respect Reduce motion (web) and keep animations off the data.

## Web HUD

Plain HTML, CSS and JavaScript. No framework, no build step: edit, reload.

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

### Colours and type

- Theme variables live in `:root` at the top of `index.html` (`--gold1`, `--gold2`, `--gold`, `--txt`, `--dim`,
  `--line`, `--glass`…) and `redesign.css` (`--goldTxt`, `--glow`). Prefer them to hex values.
- The Appearance **accent colours** (gold, violet, teal, rose) are `html[data-accent=…]` blocks near the end
  of `index.html`'s styles; each sets the variables plus `--acGrad`, `--acNav`, `--acBorder`, `--acBar` for the
  gold buttons, active nav, tabs and progress bars. A new accent = one more block + its name in `ACCENTS` in
  `server/app_settings.py`.
- Fonts: Inter (body) and Outfit (titles), loaded in `index.html`'s `<head>`.

### Try a change

```bash
# edit server/hud/… in the repo, then copy it into the running app and reload the browser
rsync -a server/hud/ ~/.monosapiens/app/server/hud/
```

The HUD page is never cached, so a reload shows the change; no restart. (A change to `server/*.py` does need
`~/.monosapiens/app/install/restart.sh voice`.)

### See every page

```bash
cd tools/hud-shots && npm install          # once; uses your Google Chrome
node shots.js                              # every page → tools/hud-shots/out/*.png, plus any page errors
node shots.js /lifeos/05 /settings/app     # just these
LOOK='{"accent":"teal","text_size":"large","starfield":false}' node shots.js /   # an Appearance setting, unsaved
```

Read the printed errors: a page that throws or gets a 404 shows up there before it shows on screen.

## Unity app

Unity **6000.3.30f1**, UI Toolkit (USS styles + C# that builds the screens). Branch **`v1-unity`**, folder
`unity/`.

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

### Try a change

1. Open `unity/` in Unity 6000.3.30f1 (Unity Hub, or `unity open unity/`).
2. Edit a `.uss` file or a page's `.cs`; press Play. The backend must be running (it is, after install): the
   app talks to `http://localhost:8765` with your HUD code (asked once, kept in PlayerPrefs).
3. Build the Mac app: menu **Monosapiens → Build Mac app**, or headless:
   `unity run unity/ -- -executeMethod Monosapiens.EditorTools.Setup.BuildMac` → `unity/Builds/Monosapiens.app`.
4. Check the 16:10 case: a MacBook window is taller than the 16:9 design frame; pages get the extra height and
   must not crop at the sides.

### Art

Replace a PNG in `Resources/Art/` with the same name and size to restyle it everywhere (pillar emblems are
`em-<pillar>.png` for faith, identity, health, time, people, learning, career, brand, work, finance, lifestyle,
legacy). New art: add the file, then map it in `Art.cs`. Keep the import settings Unity gives (sprite, no
compression artefacts on gradients). Design references for the current look are in `docs/design-refs/v1/`.

### Product video and self-test

- `Monosapiens.app/Contents/MacOS/Monosapiens -demotour` plays a scripted tour of every screen (turns on
  demo data for the run).
- `-selftest <dir>` drives every control and saves screenshots; it ticks a task, so **use it only with a demo
  vault**, never your real one.

## Changing both the same way

The two front ends are styled separately, so a brand change is made twice. Map them like this:

| Web HUD | Unity |
|---|---|
| `:root` in `index.html` (`--gold1`, `--gold2`, `--txt`, `--dim`, `--line`) | `:root` in `Theme.uss` (`--gold-hi`, `--gold`/`--gold-lo`, `--txt`, `--dim`, `--line`) |
| `.btn.gold`, `.mPill.on` (`game.css`) | `.primary`, `.pill.on` (`Theme.uss`) + gradients in `Ui.cs` |
| `.mCard` (`redesign.css`) | `Ui.Card` (`Ui.cs`) + `.card` |
| `ic("name")` line icons in `index.html` | `Ui.Ic("name")` line icons, `Art.Painted` for big painted ones |
| `server/hud/assets/avatar.jpg` | `Resources/avatar.jpg` |

## Before you push

- Web: `node tools/hud-shots/shots.js` with no errors printed, and look at the PNGs.
- Unity: it builds, Play shows no console errors, and Home, Life OS, a pillar page and Settings look right
  at 1440×900 and at a 16:10 size.
- Both: empty states read well on a brand-new install (nothing in the vault yet).
- Run the tests if you touched anything under `server/`: `python -m pytest -q tests`.
- Commit the web HUD to `main`. Commit Unity changes to `v1-unity` (merge `main` into it first so it has the
  latest backend).
