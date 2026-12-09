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
`$MONOSAPIENS_VAULT`, default `~/monosapiens`. If `vault.yaml` is missing, run
`python3 $HERMES_HOME/scripts/ms_init_vault.py` (copies the template, never overwrites).

## Layout
- `00-core/profile.md`: alias, initials, timezone, onboarding state.
- `00-core/north-star.md`, `current-season.md`: direction and this season's focus.
- `00-core/tasks.md`: tasks as `- [ ] text #Tag +Project` (add ⭐ for starred; `#Today` puts it on
  today's list). Tick with `[x]`. `+Project-Name` links a task to a project (spaces become `-`).
- `00-core/projects.md`: `# Projects`, then per project `## Name | todo|doing|done` and `- note` lines.
  Create the file if it's missing. Renaming a project: also rename its `+Tag` on tasks.
- `00-core/ecosystem.md`: `## Group | subtitle` then `- item` lines (the Business page's list; each business
  should also be an `org` entity).
- `NN-<pillar>/README.md`: frontmatter `why`, `goals`, `current_state`, `updated` (YYYY-MM-DD).
- `NN-<pillar>/onboarding.md`: `- Q: ...` with an `  A: ...` line under each.
- `NN-<pillar>/*.md`: working notes, one topic per file, with an `updated:` field.
- Entities (schema: `schema.json` in the plugin): people, orgs, projects, money and goals, each stored once
  and linked with `[[id]]`. Write them with `entity_upsert` / `entity_link`, read them with `entity_get`
  and `pillar_view`. Pillars come from type and links; don't copy an entity into several pillars.
  - `05-people/people/<name>.md`: person (`type, name, circle, orgs, role, last_met, updated`).
  - `orgs/<name>.md`: org (`kind, parent, my_role, since, status`).
  - `money/<name>.md`: money (`kind, amount, currency, frequency, org, person`).
  - `goals/<name>.md`: goal (`target, deadline, status, pillars`).
  - projects stay sections of `00-core/projects.md` with `- Org:`, `- People:`, `- Pillar:` lines.
  Every entity can carry `source` (you|ai|import) and `confirmed` (date). File names: lowercase, hyphens.
- `inbox/*.md`: quick notes not yet filed; `inbox/files/`: files the person uploaded on the HUD.
- `.trash/` and `05-people/people/.trash/`: things deleted on the HUD. Don't read or restore unless asked.
- `journal/YYYY-MM-DD.md`: daily check-ins (a file here also counts for the streak).
- `.system/xp-ledger.jsonl`: written only through `log_event`. Never edit by hand.
- `.cache/`: written by scripts (calendar, noticed). Safe to delete.

## Rules
- Update the pillar README `updated:` date whenever you change that pillar.
- Prefer editing an existing note over creating a near-duplicate.
- Write the person's own words where you can; mark your inferences as such.
