# HUD App Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every sidebar item of the Monosapiens HUD opens a full page that can create, read, update and delete its data, covering what Hermes's own interface offers, so nobody needs Hermes's UI.

**Architecture:** The HUD becomes an app shell: sidebar + header + chat bar stay; a hash router (`#/tasks`) swaps the main area between Home (today's HUD) and page modules in `server/hud/pages/*.js` built from a shared page kit (`server/hud/kit.js`). Life data is read and written by a tested pure module `server/vault_api.py` (same file formats the Monosapiens skills use, compare-and-swap writes); Hermes features go through the Hermes API server proxy or the `install/hermes_admin.py` helper. New routes live in `server/pages_api.py` (a FastAPI `APIRouter`) so `server.py` doesn't grow.

**Tech Stack:** Python 3 + FastAPI (voice server), plain HTML/CSS/JS (no build step), pytest, Hermes 0.23.6 (API server on 127.0.0.1:8642/p/monosapiens; CLI `~/.local/bin/hermes -p monosapiens`).

**Spec:** `docs/superpowers/specs/2026-12-07-hud-app-pages-design.md`

## Global Constraints

- Storage is the vault at `life.vault` in `server.yaml` (today `~/monosapiens`), in the formats of `profile/skills/monosapiens/ms-vault/SKILL.md`.
- Every HUD vault write is compare-and-swap: client sends the `version` it read; server returns **409** `{"ok":false,"message":"Updated elsewhere; reloaded."}` if the file changed. Writes are atomic (temp file + `os.replace`) under `fcntl.flock` on `<file>.lock`.
- File names are derived on the server (`slug()`), never taken from the client as a path; all text written into a line-based file is single-line (reject `\n`/`\r`); ids match `[A-Za-z0-9._:/@+-]{1,120}`.
- All `/api/*` stay behind the HUD token (existing middleware). Secrets are write-only in the UI.
- Keep the existing look: glass cards, gold accents, `Outfit`/`Inter`; the Plugins and Chat pages are the reference.
- Every save shows success or a plain reason (toast); no silent failure.
- Main chat = the shared HUD/voice/Telegram conversation (`~/.monosapiens/chat/thread.jsonl`); renamable, not deletable. Other chats are separate Hermes sessions in the same profile; they get Main's recent context but are not written into Main.
- Connectors need Nous Portal; show "Sign in to Nous Portal" when it's missing instead of a dead Connect.
- Calendar: create/delete via google-workspace `google_api.py calendar create|delete`; edit = delete + create (restore the original if create fails); without Google, offer Connect Google.
- No commits unless the user asks (user's standing instruction). Commit steps below are "stage only".
- Deploy after each stage: copy to `~/.monosapiens/app` (server/, install/, profile/), copy changed plugin/skill files into `~/.hermes/profiles/monosapiens/`, `launchctl kickstart -k gui/$(id -u)/com.monosapiens.voice`.

## Review Focus

1. A task line with unusual content (emoji, `#` inside text, `[x]` typed by hand, trailing spaces, CRLF) must round-trip unchanged except for the edit made → tests in Task 1.
2. Two people with the same name, or a name with `/`, `..`, accents → distinct safe file names, never outside `05-people/people/` → tests in Task 2.
3. A page left open while the agent edits the same file → the save is refused with 409 and the page reloads, not overwritten → tests in Task 1 (CAS) and Task 3 (route).
4. Hermes not running (gateway restarting) → pages show "Hermes is restarting, try again" instead of a blank list → tests in Task 6 (sessions) and Task 7 (jobs).
5. Deleting Main or deleting the chat currently open → Main refused; deleting the open chat switches to Main → tests in Task 6.

---

## File structure

| File | Responsibility |
|---|---|
| `server/vault_api.py` (new) | Pure read/parse/serialize for every vault file type + `read_versioned` / `write_cas`; no FastAPI |
| `server/pages_api.py` (new) | `APIRouter` with all page routes (vault, chats, automations, calendar, knowledge, connectors, system); thin, calls helpers |
| `install/hermes_admin.py` (extend) | + connectors, webhooks, mcp, hub skills, memory read/write via Hermes's MemoryStore |
| `install/gcal.py` + `install/gcal.sh` (new) | Calendar list/create/delete through google-workspace's `google_api.py` with Hermes's Python |
| `server/hud/kit.js` (new) | Router, page header/tabs/search, list+grid, empty state, drawer form, confirm, toast, `api()` with CAS + 409 handling |
| `server/hud/pages/*.js` (new) | One module per page: tasks, people, chat, automations, calendar, business, projects, lifeos, knowledge, plugins, settings |
| `server/hud/index.html` (modify) | Shell CSS, `#page` container, sidebar `href`s, load kit + pages; Home unchanged |
| `profile/skills/monosapiens/ms-vault/SKILL.md` (+ ms-capture, ms-people) | Rule change (HUD writes too; re-read before writing), projects format, `+Project` tag |
| `tests/server/test_vault_api.py`, `tests/server/test_pages_api.py`, `tests/install/test_hermes_admin.py`, `tests/install/test_gcal.py` | Tests |

---

## Stage 1: shell, Tasks, People

### Task 1: Vault core + tasks

**Files:** Create `server/vault_api.py`; Test `tests/server/test_vault_api.py`

**Interfaces — Produces:**
- `version_of(path: Path) -> str` (`"<mtime_ns>-<size>"`, `"0"` if missing)
- `read_versioned(path: Path) -> tuple[str, str]` (text, version)
- `write_cas(path: Path, text: str, expected: str) -> str` (new version; raises `Conflict` if `version_of(path) != expected`)
- `class Conflict(Exception)`
- `parse_tasks(text) -> list[dict]` each `{"id": int line_no, "text", "done": bool, "star": bool, "tags": [str], "project": str|""}`
- `add_task(text, title, tags=(), project="", star=False) -> str`, `update_task(text, id, **fields) -> str`, `delete_task(text, id) -> str`
- `single_line(s: str) -> str` (raises `ValueError` on `\n`/`\r`; strips)

- [ ] **Step 1: Write failing tests**

```python
def test_tasks_round_trip_and_edit(tmp_path):
    src = "# Tasks\n\n- [ ] Call bank #Finance ⭐\n- [x] Gym #Health +Fitness\nnotes line\n"
    ts = va.parse_tasks(src)
    assert [(t["text"], t["done"], t["star"], t["tags"], t["project"]) for t in ts] == [
        ("Call bank", False, True, ["Finance"], ""), ("Gym", True, False, ["Health"], "Fitness")]
    out = va.update_task(src, ts[0]["id"], done=True)
    assert out.splitlines()[2] == "- [x] Call bank #Finance ⭐" and out.endswith("notes line\n")
    assert va.parse_tasks(va.add_task(src, "Pay rent", tags=["Finance"]))[-1]["text"] == "Pay rent"
    assert "Gym" not in va.delete_task(src, ts[1]["id"])

def test_task_text_with_hash_emoji_and_crlf_survives():
    src = "- [ ] Book table for 2 🍣 at #1 spot #Food\r\n"
    t = va.parse_tasks(src)[0]
    assert t["text"] == "Book table for 2 🍣 at #1 spot" and t["tags"] == ["Food"]
    assert va.update_task(src, t["id"], star=True).startswith("- [ ] Book table for 2 🍣 at #1 spot #Food ⭐")

def test_cas_refuses_stale_write(tmp_path):
    f = tmp_path / "tasks.md"; f.write_text("a\n")
    _, v = va.read_versioned(f)
    f.write_text("changed by agent\n")
    with pytest.raises(va.Conflict):
        va.write_cas(f, "page edit\n", v)
    assert f.read_text() == "changed by agent\n"

def test_single_line_rejects_breaks():
    with pytest.raises(ValueError): va.single_line("a\nb")
```

- [ ] **Step 2:** `python3 -m pytest tests/server/test_vault_api.py -q` → FAIL (module missing)
- [ ] **Step 3:** Implement in `server/vault_api.py`. Task line regex: `^- \[( |x|X)\] (.*)$`; trailing tokens parsed right-to-left: `⭐`, `#Tag`, `+Project`; the rest (rstrip) is `text`. A `#` followed by a digit inside the text is not a tag (only trailing `#Word` tokens are). Serialize as `- [x] text #Tag +Project ⭐`. Preserve every non-task line and the file's line endings (`\r\n` kept if present). `id` = 0-based line index.
- [ ] **Step 4:** tests PASS
- [ ] **Step 5:** stage: `git add server/vault_api.py tests/server/test_vault_api.py`

### Task 2: People

**Files:** Modify `server/vault_api.py`; Test `tests/server/test_vault_api.py`

**Interfaces — Produces:**
- `slug(name: str) -> str` (lowercase ascii, `[a-z0-9-]`, accents folded, max 60, `"person"` if empty)
- `person_path(folder: Path, name: str) -> Path` (inside `folder`; `-2`, `-3` suffix if taken)
- `parse_person(text) -> dict` `{"name","circle","last_met","updated","notes": str (body after frontmatter, minus the "# Name" line)}`
- `render_person(p: dict, today: date) -> str` (frontmatter in template order `type,name,circle,last_met,updated` + `# Name` + body; `updated` = today)
- `list_people(folder: Path) -> list[dict]` (skip `_template.md`; each has `"id"` = file stem, `"version"`)

- [ ] **Step 1: Failing tests**

```python
def test_person_file_names_are_safe_and_unique(tmp_path):
    (tmp_path / "sarah-lee.md").write_text("x")
    assert va.person_path(tmp_path, "Sarah Lee").name == "sarah-lee-2.md"
    assert va.person_path(tmp_path, "../../etc/passwd").parent == tmp_path
    assert va.slug("José Ñúñez") == "jose-nunez"

def test_person_round_trip():
    p = {"name": "Sarah Lee", "circle": "work", "last_met": "2026-12-01", "notes": "## Notes from meetings\n- Likes sushi\n"}
    out = va.render_person(p, date(2026, 12, 7))
    back = va.parse_person(out)
    assert back["name"] == "Sarah Lee" and back["updated"] == "2026-12-07" and "Likes sushi" in back["notes"]
```

- [ ] **Step 2:** FAIL → **Step 3:** implement (frontmatter via the existing `life._front` style: simple `key: value` lines; `name`/`circle` must pass `single_line`) → **Step 4:** PASS → **Step 5:** stage

### Task 3: Pages router + tasks/people routes

**Files:** Create `server/pages_api.py`; Modify `server/server.py` (include router after `app` is created, pass `vault_dir()` and `CFG`); Test `tests/server/test_pages_api.py` (FastAPI `TestClient`, router mounted on a bare app with a tmp vault)

**Interfaces — Consumes:** Task 1–2. **Produces** routes (JSON; every list response includes `"version"` for its file; writes take `"version"` and return the new one):
- `GET /api/vault/tasks` → `{"tasks":[...], "version"}`
- `POST /api/vault/tasks` `{title,tags?,project?,star?,version}`; `PATCH /api/vault/tasks/{id}` `{done?,star?,title?,tags?,project?,version}`; `DELETE /api/vault/tasks/{id}?version=`
- `GET /api/vault/people` → `{"people":[{id,name,circle,last_met,updated,version}]}`; `GET /api/vault/people/{id}` → full person + version
- `POST /api/vault/people` `{name,circle?,last_met?,notes?}` → `{id}`; `PUT /api/vault/people/{id}` `{...,version}`; `DELETE /api/vault/people/{id}?version=` (moves file to `05-people/people/.trash/`, recoverable)
- 409 on `Conflict`, 400 on `ValueError`, 404 on unknown id
- `make_router(vault_dir: Callable[[], Path]) -> APIRouter`

- [ ] **Step 1: Failing tests** — `test_task_crud_via_api`, `test_stale_version_gets_409_and_file_untouched`, `test_person_create_edit_delete_moves_to_trash`, `test_person_id_with_dots_is_404_not_traversal` (`GET /api/vault/people/..%2F..%2Fx` → 404)
- [ ] **Step 2:** FAIL → **Step 3:** implement; after each write call `life.log_event`? **No** — XP stays agent-owned; pages only edit data. Also bump the pillar README `updated:` for people writes (rule in ms-vault) via `vault_api.touch_updated(readme_path, today)` (add + test). → **Step 4:** PASS → **Step 5:** stage

### Task 4: App shell + page kit

**Files:** Create `server/hud/kit.js`; Modify `server/hud/index.html`

**Interfaces — Produces (global `window.MS`):**
- `MS.route(name, {title, icon, mount(el, params), unmount?})` — registers a page
- `MS.go(path)`; hash router on `#/<name>[/<param>]`; `#/` or empty = Home
- `MS.api(method, url, body?)` → `{ok, status, data}`; on 409 shows toast "Updated elsewhere; reloaded." and resolves `{ok:false, conflict:true}`; on network error toast "Monosapiens isn't reachable".
- `MS.page(el, {title, subtitle, tabs:[{id,label,count?}], search:true, actions:[{label,primary,onClick}]})` → `{body, setTab, onSearch(fn), setCount(id,n)}`
- `MS.list(el, items, {render(item), empty:{title, text, addLabel, onAdd, askText}})` — empty state has **Add** and **Ask Monosapiens** (fills the chat bar with `askText` and focuses it)
- `MS.drawer({title, fields:[{id,label,type:"text"|"textarea"|"date"|"select"|"tags",options?,value?}], onSave(values) -> Promise<bool>, onDelete?})`
- `MS.confirm(text) -> Promise<bool>`, `MS.toast(text, bad?)`
- `MS.poll(fn, ms)` — runs while the page is mounted and the tab is visible

Shell behaviour: body class `paged` when not Home; CSS hides `#left,#centre,#right,#links,#holoStage` and shows `#page` at `grid-column:2/5; grid-row:2`; header, sidebar, `#chatRow`, `#dock` stay. Sidebar buttons become `onclick="MS.go('/tasks')"` etc. and get `.on` from the router. Existing overlays (`#plugPage`, `#chatPage`, sheets) remain for now; Tasks 15–16 replace the Plugins/Chat overlays with pages.

- [ ] **Step 1:** Add `#page` + CSS; load `kit.js` before the main script and `pages/*.js` after; syntax check: extract all `<script>` blocks + kit + pages and run `node --check` on each.
- [ ] **Step 2:** Manual check with Playwright: `#/tasks` hides Home and shows the page frame; back button returns Home; reload on `#/tasks` stays there.
- [ ] **Step 3:** stage

### Task 5: Tasks page + People page

**Files:** Create `server/hud/pages/tasks.js`, `server/hud/pages/people.js`

- Tasks: tabs All · Today (untagged-date tasks stay in All; "Today" = starred or tagged `#Today`) · Starred · Done; search; tag chips filter; row = checkbox (PATCH done), title (click → drawer edit), tags, project, star toggle, delete in drawer. "New task" drawer: title, tags, project (select from projects once Task 11 exists; free text until then), star.
- People: tabs All + one per circle found; grid of cards (initials avatar, name, circle, last met); click → drawer (name, circle, last met date, notes textarea); "New person". Delete in drawer with confirm.
- Both poll every 5 s (`MS.poll`) so chat edits appear; badge `#taskBadge` = open tasks.
- [ ] **Step 1:** Build both pages. **Step 2:** Playwright: create, edit, tick, delete a task; create, edit, delete a person; then make an edit from chat ("add a task to buy milk") and see it appear within 5 s. **Step 3:** Run `python3 -m pytest tests -q` → all pass. **Step 4:** stage + deploy (Global Constraints).

**Stage 1 ships here.**

---

## Stage 2: Chat sessions, Automations

### Task 6: Chat sessions API

**Files:** Modify `server/pages_api.py`, `server/server.py` (expose `HERMES` client to the router); Test `tests/server/test_pages_api.py`

**Interfaces — Produces:**
- `GET /api/chats` → `{"main":{"id":"main","title":<from server.yaml chat.main_title, default "Main">}, "chats":[{id,title,updated,messages}]}` — Hermes `/api/sessions` filtered to `source=="api_server"` sessions created by the HUD (title prefix not required; exclude voice/typing pinned sessions recorded in `logs/hermes_sessions.json`)
- `POST /api/chats` `{title?}` → `{id}` (Hermes `POST /api/sessions`, pinned to the typing model like `/api/chat`)
- `PATCH /api/chats/{id}` `{title}` (id `main` → writes `chat.main_title`); `DELETE /api/chats/{id}` (`main` → 400 "Main can't be deleted")
- `GET /api/chats/{id}/messages` → `[{role, content, ts}]` (Hermes `/api/sessions/{id}/messages`, user/assistant only; `main` → thread rows)
- `POST /api/chats/{id}/send` `{input}` → like `/api/chat` but into that session; `main` → existing `/api/chat` path (recorded + shared)
- Hermes unreachable → 503 `{"message":"Hermes is restarting, try again in a moment."}`
- Test with a fake Hermes client object (`list_sessions`, `create`, `rename`, `delete`, `messages`, `send`) injected into `make_router`.
- [ ] Steps: failing tests `test_main_cannot_be_deleted`, `test_rename_main_saves_title`, `test_hermes_down_is_503`, `test_chats_excludes_voice_sessions` → implement → PASS → stage

### Task 7: Automations API

**Files:** Modify `server/pages_api.py`, `install/hermes_admin.py`; Test `tests/server/test_pages_api.py`, `tests/install/test_hermes_admin.py`

**Interfaces — Produces:**
- `schedule_from(preset: dict) -> str` in `vault_api.py` (pure): `{"kind":"daily","time":"07:30"}` → `"30 7 * * *"`; `weekdays` → `"m h * * 1-5"`; `every` `{"minutes":15}` → `"*/15 * * * *"`; `weekly` `{"day":"mon","time":"09:00"}` → `"0 9 * * 1"`; `{"kind":"cron","expr":...}` → validated 5-field expr; else `ValueError`
- `GET /api/automations` → jobs (Hermes `/api/jobs`) mapped to `{id,name,prompt,schedule,schedule_words,deliver,enabled,state,next_run_at,last_run_at,last_status,last_error}`
- `POST /api/automations` `{name,prompt,preset,deliver:"local"|"telegram",skills?}`; `PATCH /api/automations/{id}`; `POST .../{id}/pause|resume|run`; `DELETE /api/automations/{id}`
- `GET /api/automations/{id}/runs` (Hermes dashboard runs function via helper, newest 20)
- Webhooks via helper: `hermes_admin.py webhooks list|add NAME PROMPT|remove NAME` → `GET/POST/DELETE /api/webhooks`
- [ ] Steps: failing tests `test_schedule_presets`, `test_bad_cron_rejected`, `test_jobs_down_is_503` → implement → PASS → stage

### Task 8: Chat page + Automations page

**Files:** Create `server/hud/pages/chat.js`, `server/hud/pages/automations.js`; Modify `index.html` (Chat sidebar → `MS.go('/chat')`; remove `#chatPage` overlay, keep its render helpers only if reused)

- Chat: left column list (Main pinned with ★, then chats by last activity; search); right: thread + composer. "New chat". Rename (inline), delete (confirm; deleting the open chat switches to Main). Main shows labels 🖥/🎙/📱 as today; other chats show plain bubbles. Poll the open thread every 4 s.
- Automations: tabs Scheduled · Webhooks · History. Card per job: name, plain schedule, deliver target, next run, last result (✓/✗ + error), switch (pause/resume), Run now, edit drawer (name, what to do = prompt textarea, schedule picker = preset select + time/day/minutes inputs or expert cron, deliver select, skills multiselect from `/api/plugins` skills). Webhooks: list, add (name + prompt), remove, copy URL.
- [ ] Playwright: new chat, send, rename, delete; create a daily automation, pause, resume, run now, delete. Full pytest. Stage + deploy. **Stage 2 ships.**

---

## Stage 3: Calendar, Business, Projects

### Task 9: Calendar helper + API

**Files:** Create `install/gcal.py`, `install/gcal.sh`; Modify `server/pages_api.py`; Test `tests/install/test_gcal.py`

**Interfaces — Produces:**
- `gcal.sh list FROM TO` → `{"events":[{id,title,start,end,all_day,location}]}`; `create JSON` → `{"ok":true,"id"}`; `delete ID` → `{"ok":true}`; `{"ok":false,"connected":false}` when Google isn't authorised
- Pure `event_args(ev: dict) -> list[str]` building `google_api.py calendar create` args (title, start, end ISO, all-day, location, description); test it
- `GET /api/calendar?from=&to=`; `POST /api/calendar`; `PUT /api/calendar/{id}` (delete+create; on create failure re-create original, return 502 with reason); `DELETE /api/calendar/{id}`
- Read `google_api.py calendar create --help` first and match its flags exactly.
- [ ] Steps: failing `test_event_args_timed_and_all_day` → implement → PASS → stage

### Task 10: Business (ecosystem) + Projects data

**Files:** Modify `server/vault_api.py`, `server/pages_api.py`; Test `tests/server/test_vault_api.py`

**Interfaces — Produces:**
- `parse_ecosystem(text) -> list[{"id": i, "name", "subtitle", "items":[str]}]` (`## Group | subtitle` then `- item`), `render_ecosystem(groups) -> str` (keeps any text before the first `##`)
- `parse_projects(text) -> list[{"id": i, "name", "status": "todo"|"doing"|"done", "notes":[str]}]` from `00-core/projects.md` (`## Name | status` + `- note`), `render_projects(list) -> str` (header `# Projects`)
- Routes: `GET/PUT /api/vault/business` (whole list + version), `GET /api/vault/projects`, `POST`, `PATCH /{id}` (name, status, notes), `DELETE /{id}`; projects include `tasks` = tasks whose `project` matches (from Task 1)
- [ ] Steps: failing `test_ecosystem_round_trip_keeps_preamble`, `test_projects_status_values`, `test_project_rename_retags_tasks` (renaming a project rewrites `+Old` to `+New` in tasks.md under CAS of both files) → implement → PASS → stage

### Task 11: Calendar, Business, Projects pages

**Files:** Create `server/hud/pages/calendar.js`, `business.js`, `projects.js`

- Calendar: Day · Week · Month tabs; events from `/api/calendar`; click empty slot → new event drawer (title, date, start, end, all-day, location); click event → edit/delete. Not connected → empty state "Connect Google" (opens Setup `--screen google` via `/api/connections/open-setup`).
- Business: one card per venture (name, subtitle, items as chips); add/edit/delete venture; add/remove items inline. Home's Ecosystem card keeps reading the same file.
- Projects: three columns To do · Doing · Done; drag or "Move to…" menu; card shows notes count and open-task count; drawer: name, status, notes, linked tasks (add task here → `+Project` tag).
- Task page project field becomes a select of projects.
- [ ] Playwright for each; full pytest; stage + deploy. **Stage 3 ships.**

---

## Stage 4: Life OS, Knowledge, Plugins additions, Settings

### Task 12: Life OS + Knowledge data

**Files:** Modify `server/vault_api.py`, `server/pages_api.py`, `install/hermes_admin.py`; Tests

**Interfaces — Produces:**
- `parse_pillar_readme(text) -> {"why","goals":[str],"current_state","updated", "body"}`; `render_pillar_readme(d, today) -> str`
- `parse_onboarding(text) -> [{"q","a"}]`; `set_answer(text, index, answer) -> str`
- Routes: `GET /api/vault/pillars` (12 with pct from `life.snapshot`), `GET/PUT /api/vault/pillars/{id}` (README fields + onboarding answers), `GET/PUT /api/vault/core/{north-star|current-season|profile}` (markdown body + version), `GET /api/vault/journal?month=`, `GET/PUT /api/vault/journal/{YYYY-MM-DD}`
- Notes: `GET /api/vault/notes?pillar=` (all `NN-*/*.md` except README/onboarding, plus `inbox/*.md`), `GET/PUT/DELETE /api/vault/notes/{pillar}/{slug}`, `POST /api/vault/notes` `{pillar|"inbox", title, body}`, `POST /api/vault/notes/{pillar}/{slug}/move` `{to}` (file from inbox to a pillar)
- Files: `GET /api/vault/files?dir=` (dir must resolve inside the vault), `POST /api/vault/upload` (multipart, max 25 MB, saved to `inbox/files/`, name via `slug` + original extension)
- Memory via helper `hermes_admin.py memory list|add|replace|remove` using Hermes `MemoryStore` (targets `memory` = MEMORY.md, `user` = USER.md; entries split by `"\n§\n"`): `GET /api/memory`, `POST /api/memory` `{target, content}`, `PUT /api/memory` `{target, old, content}`, `DELETE /api/memory` `{target, old}`
- [ ] Steps: failing tests `test_pillar_readme_round_trip`, `test_onboarding_answer_set`, `test_note_paths_stay_inside_vault`, `test_upload_name_is_slugged`, `test_memory_rows_split_on_delimiter` → implement → PASS → stage

### Task 13: Life OS + Knowledge pages

**Files:** Create `server/hud/pages/lifeos.js`, `server/hud/pages/knowledge.js`; Modify `index.html` (Life OS/Knowledge sidebar → pages; Home pillar cards open `#/lifeos/<id>`)

- Life OS: tabs Pillars · North star · Season · Journal. Pillars grid (12 cards with % known, level); pillar page: why, goals (list editor), current state, onboarding Q&A (answer inline), notes in that pillar. North star / Season: markdown editor (textarea + preview). Journal: month calendar of entries, open/edit a day.
- Knowledge: tabs Notes · Inbox · Memory · Files. Notes: list by pillar + editor; Inbox: captures with "File to…" pillar select and delete; Memory: two lists (About you · Notes Monosapiens keeps) with add/edit/forget; Files: browser + Upload button.
- [ ] Playwright; full pytest; stage + deploy.

### Task 14: Plugins additions (connectors, hub skills, MCP, channels)

**Files:** Modify `install/hermes_admin.py`, `server/pages_api.py`; Test `tests/install/test_hermes_admin.py`

**Interfaces — Produces (helper subcommands, all `--json`, each wrapping `hermes -p monosapiens …`):**
- `connectors list` → parse `hermes connectors list` lines `name  status` → `[{id, connected: bool}]` (pure `parse_connectors(text)`, tested); `connectors accounts`; `connectors connect APP [ALIAS]` (starts the browser sign-in; returns immediately with `{"ok":true,"started":true}`); `connectors rename APP OLD NEW`; `connectors disconnect APP ACCOUNT`
- `nous_signed_in() -> bool` from `hermes auth list` (provider `nous`)
- `skills search Q`, `skills install ID`, `skills uninstall NAME` (hub)
- `mcp list|add NAME --url URL|remove NAME`
- Routes: `GET /api/connectors` (`{nous: bool, connectors:[...]}`), `POST /api/connectors/{app}/connect`, `.../rename`, `.../disconnect`; `GET /api/skills/hub?q=`, `POST /api/skills/hub/install`, `DELETE /api/skills/hub/{name}`; `GET/POST/DELETE /api/mcp`
- Before coding: run `hermes connectors connect --help`, `hermes connectors accounts`, `hermes skills search --help`, `hermes mcp add --help` and match flags exactly; confirm what `connect` prints without Nous Portal and map it to `{"ok":false,"needs":"nous"}`.
- [ ] Steps: failing `test_parse_connectors`, `test_connect_without_nous_says_so` (fake runner) → implement → PASS → stage

### Task 15: Plugins page (full page) + Settings page

**Files:** Create `server/hud/pages/plugins.js`, `server/hud/pages/settings.js`; Modify `index.html` (remove `#plugPage` overlay and the Connections sheet; move their render code into the modules); Modify `server/pages_api.py` + `install/hermes_admin.py` for System/Usage/Profile

- Plugins tabs: Connections (existing card set, moved) · Connectors (search, grid of 54 with status; Connect / accounts list with Rename / Disconnect; Nous banner when signed out → opens Setup `--screen models`) · Skills (existing + "Browse hub" search/install/remove) · Tools · Add-ons · MCP (list/add/remove) · Schedules moves to Automations (remove from Plugins).
- Settings tabs: Models (typing + voice; existing) · Voice (ElevenLabs; existing) · Keys (write-only: ElevenLabs, other provider keys from Hermes `.env` names, shown as Saved/Not set) · Profile (`00-core/profile.md`: alias, initials, timezone) · Usage (`/api/usage` + Hermes `insights` totals) · System (status of Hermes gateway, Telegram, voice server, vault path, recent errors = last 20 lines of `errors.log` with secrets redacted; Restart Hermes / Restart voice buttons with confirm).
- Routes: `GET /api/system` (`hermes gateway status` parse + file checks), `POST /api/system/restart` `{what:"hermes"|"voice"}`, `GET/PUT /api/settings/keys` (names only out; values in), `GET/PUT /api/vault/core/profile` (Task 12).
- Tests: `test_system_redacts_tokens` (pure `redact(line)` replaces `\d{8,10}:[A-Za-z0-9_-]{30,}` and `sk-[A-Za-z0-9]{20,}` with `<secret>`), `test_keys_never_returned`.
- [ ] Playwright for both; full pytest; stage + deploy.

### Task 16: Agent side + sweep

**Files:** Modify `profile/skills/monosapiens/ms-vault/SKILL.md`, `ms-capture/SKILL.md`, `ms-people/SKILL.md`; Modify `server/hud/index.html` (remove dead `openView` iframe links, `#viewer` if unused, the 9443 dashboard proxy start in `server.py` only if nothing uses it)

- ms-vault: replace "The HUD reads it; only you write it." with "The HUD and you both write it, in these formats. Always re-read a file right before changing it; never write back an older copy." Add `00-core/projects.md` format and the `+Project` task tag. ms-capture: file tasks with `+Project` when a project is named. ms-people: same card format the HUD writes.
- Copy skills into `~/.hermes/profiles/monosapiens/skills/monosapiens/` and the plugin dir; restart Hermes.
- End-to-end: in Telegram "add a task to renew passport +Admin" → appears on Tasks page; on the Tasks page tick it → ask in chat "what's left on my list?" → not listed.
- [ ] Full pytest; final Playwright pass over every sidebar item (no blank page, no console errors); stage + deploy.

---

## Self-review notes

- Spec coverage: every sitemap row maps to Tasks 5, 8, 11, 13, 15; builder-check answers 1–5 map to Tasks 9, 7, 1/3, 12, 10; Main/separate chats → Task 6; connectors + Nous → Task 14; rule change → Task 16.
- Left out by the spec and not built: Hermes Docs, Profiles, raw Logs.
