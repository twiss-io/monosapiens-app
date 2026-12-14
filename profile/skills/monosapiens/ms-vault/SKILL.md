---
name: ms-vault
description: "Use before reading or writing the Monosapiens vault. Layout, file formats, rules."
version: 0.1.0
metadata:
  hermes:
    tags: [monosapiens, vault, files]
    related_skills: [ms-capture, ms-pillars]
---
# Monosapiens vault

The vault is the single source of truth. The HUD and you both write it, in these formats: the person
edits tasks, people, projects, notes and pillars directly on the HUD's pages. Always re-read a file
right before changing it, and never write back an older copy (you'd undo their edit).

## Where
`$MONOSAPIENS_VAULT`, default `~/monosapiens`. If `.system/vault.yaml` is missing, run
`python3 $HERMES_HOME/scripts/ms_init_vault.py` (copies the template or tidies an older vault, never overwrites).

The root stays small: `Home.md`, `pillars/`, `library/`, `journal/`, `inbox/`, `raw/`. Monosapiens' own files live in
`.system/`. Never create folders at the root.

## Three layers (an LLM-maintained wiki)
- **raw/**: sources, never edited: `raw/chat/YYYY-MM-DD.md` (every exchange, copied every 15 minutes),
  `raw/imports/` (CVs, recordings, documents), plus `inbox/files/` and `journal/`. Read them; never change them.
- **The wiki**: entries (`library/`) and each pillar's `_overview.md`, `.system/index.md` (every page), `.system/log.md`
  (append-only), `.system/attention.md` (lint). index, overviews, SCHEMA.md and attention are generated: don't edit them, except the
  AI sections through `wiki_note`.
- **The schema**: `.system/SCHEMA.md` (from schema.json).
Every entry cites where it came from in `sources:` (`entity_upsert` adds today's chat by default; give the real
source when it's an import or a file). To answer a question, read `.system/index.md` first, then the pages it points to.

## Layout
- `pillars/00-core/profile.md`: alias, initials, timezone, onboarding state.
- `pillars/00-core/north-star.md`, `current-season.md`: direction and this season's focus.
- `pillars/00-core/tasks.md`: tasks as `- [ ] text #Tag +Project` (add ⭐ for starred; `#Today` puts it on
  today's list). Tick with `[x]`. `+Project-Name` links a task to a project (spaces become `-`).
- `pillars/00-core/projects.md`: `# Projects`, then per project `## Name | todo|doing|done` and `- note` lines.
  Create the file if it's missing. Renaming a project: also rename its `+Tag` on tasks.
- `pillars/00-core/ecosystem.md`: `## Group | subtitle` then `- item` lines (the Business page's list; each business
  should also be an `org` entity).
- `pillars/NN-<pillar>/README.md`: frontmatter `why`, `goals`, `current_state`, `updated` (YYYY-MM-DD).
- `pillars/NN-<pillar>/onboarding.md`: `- Q: ...` with an `  A: ...` line under each.
- `pillars/NN-<pillar>/*.md`: working notes, one topic per file, with an `updated:` field.
- Entities (schema: `schema.json` in the plugin, 19 types): stored once and linked with `[[id]]`. Write them with
  `entity_upsert` / `entity_link`, read them with `entity_get` and `pillar_view`. Pillars come from type, domains and
  links; don't copy an entity into several pillars. Folders, all under `library/` (made when the first entry lands):
  `people/` · `orgs/` · `roles/` · `values/` · `assessments/` · `history/` chapter · `goals/` ·
  `opportunities/` · `habits/` · `events/YYYY/` · `time/` 168-hour budgets · `metrics/` · `health/` conditions ·
  `skills/` · `credentials/` · `resources/` · `content/` · `money/`. Blank forms: `.system/templates/<folder>.md`; projects stay sections of `pillars/00-core/projects.md`
  with `- Org:`, `- People:`, `- Pillar:` lines.
  Every entity can carry `source` (you|ai|import) and `confirmed` (date). File names: lowercase, hyphens.
- `inbox/*.md`: quick notes not yet filed; `inbox/files/`: files the person uploaded on the HUD.
- `.trash/` and `library/people/.trash/`: things deleted on the HUD. Don't read or restore unless asked.
- `journal/YYYY-MM-DD.md`: daily check-ins (a file here also counts for the streak).
- `.system/xp-ledger.jsonl`: written only through `log_event`. Never edit by hand.
- `.cache/`: written by scripts (calendar, noticed). Safe to delete.

## Rules
- Update the pillar README `updated:` date whenever you change that pillar.
- Prefer editing an existing note over creating a near-duplicate.
- Write the person's own words where you can; mark your inferences as such.
