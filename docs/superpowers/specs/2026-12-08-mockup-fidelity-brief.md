# Mockup-fidelity pass: brief for page agents

The user's words: "here are the references again, make no mistakes". Their standing rule: **mockups mean exact**:
reproduce each mockup's layout, panel placement, proportions, hierarchy, iconography and art. Use ambient motion only,
no parallax. Our current pages are functional but look generic ("so different from what you created"). Your job is to make
your pages look like their mockups while keeping every feature working.

## Read first
- `docs/superpowers/specs/2026-12-08-unity-page-porting-guide.md`: the API, USS limits and the hard rule that every control works.
- Your mockups in `docs/design-refs/v1/` (open the JPGs and study them closely). Your current page `.cs` and `.uss`.
- `Scripts/UI/Art.cs`: painted art. Use it wherever the mockup shows painted art (islands, agent portraits, campaign
  covers, chests, boss, scenes, painted 3D icons). Files land in `Resources/Art/` (names below). If a texture is missing
  at runtime, `Art.*` returns null and `Art.Img` shows nothing, so the layout must still hold.

## Art available (Resources/Art/<name>.png)
- Islands (transparent, 1024²): `island-01-faith`, `-02-identity`, `-03-health`, `-04-time`, `-05-people`, `-06-learning`,
  `-07-career`, `-08-brand`, `-09-work`, `-10-finance`, `-11-lifestyle`, `-12-legacy` (use `Art.Island(pillarId)`).
- `bg-cloudsea` (1536×1024): purple cloud sea, moon, mountains. This is the World Map backdrop.
- Painted icons (transparent, 512²): `ic-faith … ic-legacy` (`Art.PillarIcon(id)`), and `ic-document ic-playbook ic-skill
  ic-credential ic-company ic-tool ic-agent ic-resource ic-xp ic-streak ic-gift ic-badge` (`Art.Icon(name)`).
- Agent portraits (768², chibi, coloured aura): `agent-archivist scribe coach gamemaster scheduler guide diplomat ritualist
  researcher strategist finance health` (use `Art.Agent(skillName)`).
- Scenes: `cover-city cover-summit cover-runner cover-tower` (1024×640, `Art.Cover(title)`), `boss-golem` (1024²),
  `ritual-sunrise` (1024×512), `banner-castle` (1536×512), `chest-gold chest-purple` (transparent 768²),
  `chest-inventory` (transparent 1024×640), `hero-hiker` (768×1024), `holo-globe` (1024×640), `stack-crystal`,
  `shield-flame` (transparent 512²).
- The user's character avatar: `Ui.Avatar(size)` (it is `Resources/avatar.jpg`, a portrait in a circle).

## Rules
1. Only edit the files you own (listed in your task). Don't touch App.cs, Theme.uss, Core/, UI/, Overlays/, Pages.cs, or
   other pages. If you need a shared helper, write it as a private method in your page.
2. **You cannot compile or run Unity** (one project; the integrator builds). So write conservative, valid C# 9 for Unity 6
   UI Toolkit. Reuse only APIs that already appear in this codebase (grep for an example before using anything new). No
   `gap`, `grid`, `calc()`, `box-shadow`, gradients, `:first-child`/`:nth-child` or `vh`. Use absolute positioning for radial
   layouts (islands, orbits, hub nodes), in % of the stage so it scales. Glow comes from `Gfx.Glow()` siblings.
3. Keep every existing data path (endpoints, version/expect handling, drawers, App.Ask prompts, Router.Go targets).
   Layout changes must not drop a feature. Every visible control does something real (porting guide, hard rule).
4. Real data first, mock second: where the mockup shows content our backend lacks (habits, energy, insights, KPIs), show a
   tasteful demo value when `Demo.On`, marked as demo like other mocks, or derive it from real data. Never show a blank
   panel where the mockup shows content.
5. Text: our brand is **Monosapiens** with the tagline "Your life, gamified." Never "Jem OS", "Axcel Partners" or "AP".
   Those are the designer's placeholders. Names and companies come from the vault or demo data.
6. Target window 1672×941. The page area is about 1470×700 between the header and chat bar. Everything must fit without
   clipping (scroll inside a panel if a list is long). Match the mockup's column widths proportionally.
7. When done, report: files changed, which mockup elements you matched, anything you could not match and why, and any
   API you were unsure compiles (the integrator checks those first).
