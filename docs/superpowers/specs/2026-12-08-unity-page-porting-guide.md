# Porting a v0 page to the Unity v1 client

Read first: `2026-12-08-unity-v1-design.md`. The Unity project is `unity/`; code in `unity/Assets/Monosapiens/Scripts`.

## The contract
- One page = one file `Scripts/Pages/<Name>Page.cs`, class `<Name>Page : Page` in namespace `Monosapiens`
  (class names are already registered in `Pages.cs`; the placeholder lines live in `Pages/Stubs.cs` — do **not**
  edit Stubs.cs, Pages.cs, App.cs, Theme.uss or anything in Core/UI/Overlays; the integrator removes the stub).
- Page styles go in their own sheet `Resources/Styles/<name>.uss` (loaded automatically). Prefix every class
  with the page name (e.g. `.tk-row`) so pages can't clash. Reuse the shared classes from `Resources/Theme.uss`.
- The v0 page (`server/hud/pages/<name>.js`) is the spec for data and behaviour: same endpoints, same request
  bodies, same version/`expect` conflict handling, same empty states. The mockups in `docs/design-refs/*.png`
  are the spec for the look (layout exactly per the mockup, user rule). Pages are built in code (no UXML).
- Example to copy: `Scripts/Pages/HomePage.cs` (+ the Home section of Theme.uss).

## API you have
- `Page`: `Root` (mount into it), `P` / `Param(i)` (route params, `projects/2` → P[0]="2"), `Alive` (check after every
  await), `Refresh()` (override: called when the server says the vault/XP changed), `Poll(async fn, ms)`.
- `Api.Get/Post/Put/Patch/Delete(path, body)` → `ApiResult { ok, data (JToken = whole JSON body), message, conflict,
  status, this["key"] }`. Bodies: `new JObject { ["x"] = ... }`. Encode path parts with `Api.Q(s)`. Never throws.
- `Router.Go("people/" + id)`, `Router.Reload()`, `App.Ask(text)` (puts a prompt in the shared chat bar),
  `App.ChatOverride` (Chat page only), `LifeState.Data` (the /api/life snapshot), `LifeState.Pillar("05")`.
- `Ui`: `E(cls, kids)`, `L(text, cls)` (rich text off — safe for user data), `Row`, `Col`, `Grow()`, `Scroll(cls)`,
  `Card(cls, kids)` + `Ui.Put(card, kids)` (adds before the gold corners — always use Put to add to a card later),
  `Head(icon, title, right, sub)`, `Ic(name, size, cls)`, `Btn(text, onClick, cls, icon)`, `Primary(...)`,
  `Pill(text, on, onClick)` + `SetOn`, `Tag(text, "gold"|"ok"|"bad")`, `Bar(pct, width)` + `SetBar`, `Stat`,
  `Empty(title, text, icon, action, onAction)`, `Note`, `Avatar(size, initials or null for the user's avatar)`,
  `Initials(name)`, `Field(value, placeholder, multiline)`, `Labeled(label, field, help)`, `When(iso)`.
  `Pages.Title(icon, title, sub, rightControls...)`, `Pages.Tabs(list, current, onPick, out select)`, `Pages.Loading()`.
  `Ring(size, pct)` (progress ring), `Icon` names = the v0 icon set (`Resources/icons.json`).
- Overlays: `Drawer.Open(title, List<DrawerField>, onSave(dict) → Task<bool>, onDelete, deleteLabel, deleteConfirm,
  extra)`; `DrawerField { id, label, value, type: text|textarea|select|toggle, placeholder, help, rows, options }`;
  `Confirm.Ask(text)` → Task<bool>; `Toasts.Show(text, bad)`.
- Game feel: `Sfx.Play("tick"|"xp"|"reply"|"connect"|"alert"|"achievement"|"levelup")`, `World.Pulse(strength, hex)`,
  `Moments.ShowAchievement`, `Moments.Achievements(ctx)` / `Moments.Context()`. Add hover/press feedback via USS
  (`transition-property: scale, translate, border-color; transition-duration: 0.15s;` + `:hover`).
- Gfx: `Gfx.Bg(el, tex)`, `Gfx.Grad(a, b, vertical, mid)`, `Gfx.Glow()`, `Gfx.Hex("#ffd18a")`, `Gfx.Panel`, `Gfx.GoldBtn`.

## UI Toolkit limits (USS is not CSS)
No gradients (use `Gfx.Grad` textures), no box-shadow (use a sibling with `Gfx.Glow()` + `-unity-background-image-tint-color`),
no `:first-child/:last-child/:nth-child`, no `calc()`, no `grid` (use flex rows/cols with fixed widths), no `gap`
(use margins), no `vh/vw`. Supported: flex, absolute positioning, `%`/`px`, border-radius, `overflow: hidden`,
`:hover :active :focus :checked`, transitions, `rotate/scale/translate`, `-unity-font-style: bold`, `white-space: nowrap`,
`-unity-text-overflow-position` + `text-overflow: ellipsis`, `letter-spacing`, CSS variables. Text inherits colour/size/align.
Rows inside a scroll must not shrink (`.mrow` already has `flex-shrink: 0`). The page area is ~1470×700 px.
Animations: `el.schedule.Execute(() => ...).Every(16)` or USS transitions; drag & drop via `PointerDownEvent/MoveEvent/UpEvent`
with `el.CapturePointer(id)`.

## C# / Unity notes
Unity 6.3, C# 9, Newtonsoft (`JObject/JArray/JToken`, cast with `(string)x["k"]`, `(int?)`, `(bool?)`). Use
`async void` for click handlers and `async Task` for loads; after every `await` check `if (!Alive) return;`.
Don't block the main thread. Don't use `System.Threading.Tasks.Task.Run` for UI work.

## Hard rule: every control works
Every button, tab, chip, card, row, toggle and "View All →" link must do something real: navigate (Router.Go), open a
Drawer, call the API, App.Ask a prompt, filter/sort, or open a Moment. No decorative or dead buttons. If there is no
backend for an action, App.Ask a precise prompt to Monosapiens instead (it can do it via Hermes) — never a no-op.
Every clickable element gets hover + press feedback (USS :hover/:active) and `Sfx.Play("tick")`.
Mockups for v1 live in docs/design-refs/v1/ (names describe the screen).
