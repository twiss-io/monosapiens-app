"""server/vault_api.py: the vault files the HUD pages read and write."""
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import vault_api as va  # noqa: E402


def test_tasks_round_trip_and_edit():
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
    out = va.update_task(src, t["id"], star=True)
    assert out == "- [ ] Book table for 2 🍣 at #1 spot #Food ⭐\r\n"


def test_add_task_to_empty_file_and_unknown_id():
    assert va.parse_tasks(va.add_task("", "First"))[0]["text"] == "First"
    with pytest.raises(KeyError):
        va.update_task("- [ ] a\n", 5, done=True)


def test_cas_refuses_stale_write(tmp_path):
    f = tmp_path / "tasks.md"
    f.write_text("a\n")
    _, v = va.read_versioned(f)
    f.write_text("changed by agent, longer\n")
    with pytest.raises(va.Conflict):
        va.write_cas(f, "page edit\n", v)
    assert f.read_text() == "changed by agent, longer\n"
    _, v2 = va.read_versioned(f)
    new = va.write_cas(f, "page edit\n", v2)
    assert f.read_text() == "page edit\n" and new == va.version_of(f)


def test_cas_creates_missing_file(tmp_path):
    f = tmp_path / "sub" / "projects.md"
    assert va.read_versioned(f) == ("", "0")
    va.write_cas(f, "# Projects\n", "0")
    assert f.read_text() == "# Projects\n"


def test_single_line_rejects_breaks():
    with pytest.raises(ValueError):
        va.single_line("a\nb")
    assert va.single_line("  hi  ") == "hi"


def test_person_file_names_are_safe_and_unique(tmp_path):
    (tmp_path / "sarah-lee.md").write_text("x")
    assert va.person_path(tmp_path, "Sarah Lee").name == "sarah-lee-2.md"
    assert va.person_path(tmp_path, "../../etc/passwd").parent == tmp_path
    assert va.slug("José Ñúñez") == "jose-nunez"
    assert va.slug("!!!") == "person"


def test_person_round_trip():
    p = {"name": "Sarah Lee", "circle": "work", "last_met": "2026-12-01",
         "notes": "## Notes from meetings\n- Likes sushi\n"}
    out = va.render_person(p, date(2026, 12, 7))
    assert out.startswith("---\ntype: person\nname: Sarah Lee\ncircle: work\nlast_met: 2026-12-01\nupdated: 2026-12-07\n---\n# Sarah Lee\n")
    back = va.parse_person(out)
    assert back["name"] == "Sarah Lee" and back["updated"] == "2026-12-07" and "Likes sushi" in back["notes"]
    assert not back["notes"].startswith("# Sarah")


def test_person_name_must_be_one_line():
    with pytest.raises(ValueError):
        va.render_person({"name": "A\nB"}, date(2026, 12, 7))


def test_list_people_skips_template(tmp_path):
    (tmp_path / "_template.md").write_text("---\ntype: person\nname: \n---\n")
    (tmp_path / "bo.md").write_text(va.render_person({"name": "Bo", "circle": "family"}, date(2026, 12, 7)))
    rows = va.list_people(tmp_path)
    assert [(r["id"], r["name"], r["circle"]) for r in rows] == [("bo", "Bo", "family")] and rows[0]["version"] != "0"


def test_touch_updated():
    src = "---\nwhy: x\nupdated: 2026-01-01\n---\nbody\n"
    assert "updated: 2026-12-07" in va.touch_updated(src, date(2026, 12, 7))
    assert va.touch_updated("no front\n", date(2026, 12, 7)) == "no front\n"


def test_writes_leave_nothing_beside_the_file(tmp_path):
    f = tmp_path / "tasks.md"
    va.write_cas(f, "- [ ] a\n", "0")
    assert sorted(p.name for p in tmp_path.iterdir()) == ["tasks.md"]


def test_schedule_presets():
    assert va.schedule_from({"kind": "daily", "time": "07:30"}) == "30 7 * * *"
    assert va.schedule_from({"kind": "weekdays", "time": "09:05"}) == "5 9 * * 1-5"
    assert va.schedule_from({"kind": "every", "minutes": 15}) == "*/15 * * * *"
    assert va.schedule_from({"kind": "weekly", "day": "mon", "time": "09:00"}) == "0 9 * * 1"
    assert va.schedule_from({"kind": "cron", "expr": "0 */2 * * *"}) == "0 */2 * * *"


@pytest.mark.parametrize("bad", [{"kind": "daily", "time": "25:00"}, {"kind": "every", "minutes": 0},
                                 {"kind": "weekly", "day": "funday", "time": "09:00"}, {"kind": "cron", "expr": "rm -rf /"},
                                 {"kind": "cron", "expr": "* * *"}, {"kind": "nope"}])
def test_bad_schedules_rejected(bad):
    with pytest.raises(ValueError):
        va.schedule_from(bad)


def test_schedule_words():
    assert va.schedule_words("30 7 * * *") == "Every day at 07:30"
    assert va.schedule_words("5 9 * * 1-5") == "Weekdays at 09:05"
    assert va.schedule_words("*/15 * * * *") == "Every 15 minutes"
    assert va.schedule_words("0 9 * * 1") == "Mondays at 09:00"
    assert va.schedule_words("0 */2 * * *") == "0 */2 * * *"


ECO = "---\ntype: ecosystem\nupdated: \n---\n# Ecosystem\n\nOne `## Group | subtitle` heading per group.\n\n## Twiss | Studio\n- Torchweb\n- Supercane\n\n## Side | Bets\n- Shop\n"


def test_ecosystem_round_trip_keeps_preamble():
    g = va.parse_ecosystem(ECO)
    assert [(x["name"], x["subtitle"], x["items"]) for x in g] == [("Twiss", "Studio", ["Torchweb", "Supercane"]), ("Side", "Bets", ["Shop"])]
    out = va.render_ecosystem(ECO, g, date(2026, 12, 7))
    assert out.startswith("---\ntype: ecosystem\nupdated: 2026-12-07\n---\n# Ecosystem\n\nOne `## Group | subtitle` heading per group.\n")
    assert va.parse_ecosystem(out) == g


def test_ecosystem_names_single_line():
    with pytest.raises(ValueError):
        va.render_ecosystem(ECO, [{"name": "A\nB", "subtitle": "", "items": []}], date(2026, 12, 7))


PROJ = "# Projects\n\n## Website relaunch | doing\n- Launch before CNY\n\n## Tax filing | todo\n"


def test_projects_parse_render_and_status():
    ps = va.parse_projects(PROJ)
    assert [(p["name"], p["status"], p["notes"]) for p in ps] == [("Website relaunch", "doing", ["Launch before CNY"]), ("Tax filing", "todo", [])]
    assert va.parse_projects(va.render_projects(ps)) == ps
    with pytest.raises(ValueError):
        va.render_projects([{"name": "X", "status": "someday", "notes": []}])


def test_project_tag():
    assert va.project_tag("Website relaunch") == "Website-relaunch"


def test_retag_tasks():
    src = "- [ ] Write copy +Website-relaunch\n- [ ] Other +Taxes\n"
    assert va.retag_tasks(src, "Website-relaunch", "Site-v2") == "- [ ] Write copy +Site-v2\n- [ ] Other +Taxes\n"
    assert va.retag_tasks(src, "Website-relaunch", "") == "- [ ] Write copy\n- [ ] Other +Taxes\n"


README = "---\ntype: pillar\nid: 03\ntitle: Health & Longevity\ngives: capacity\nwhy: \ngoals: \ncurrent_state: \nupdated: \n---\n# Health & Longevity\n\n## Notes\n"


def test_set_front_updates_fields_and_date():
    out = va.set_front(README, {"why": "Energy for my kids", "goals": "Sleep 7h; Run 10k"}, date(2026, 12, 7))
    meta, body = va.split_front(out)
    assert meta["why"] == "Energy for my kids" and meta["goals"] == "Sleep 7h; Run 10k" and meta["updated"] == "2026-12-07"
    assert meta["title"] == "Health & Longevity" and body.startswith("# Health & Longevity")
    with pytest.raises(ValueError):
        va.set_front(README, {"why": "a\nb"}, date(2026, 12, 7))


ONB = "---\ntype: onboarding\nupdated: \n---\n# Onboarding\n\n- Q: How is sleep?\n  A: \n- Q: Any conditions?\n  A: none\n"


def test_onboarding_parse_and_answer():
    assert va.parse_onboarding(ONB) == [{"q": "How is sleep?", "a": ""}, {"q": "Any conditions?", "a": "none"}]
    out = va.set_answers(ONB, ["About 6 hours", "none"], date(2026, 12, 7))
    assert va.parse_onboarding(out)[0]["a"] == "About 6 hours" and "updated: 2026-12-07" in out


def test_note_name_and_path_safety(tmp_path):
    (tmp_path / "pillars/03-health").mkdir(parents=True, exist_ok=True)
    assert va.note_path(tmp_path, "03-health", "My Sleep Plan!").name == "my-sleep-plan.md"
    with pytest.raises(KeyError):
        va.note_path(tmp_path, "../etc", "x")
    with pytest.raises(KeyError):
        va.existing_note(tmp_path, "03-health", "../../vault")
    assert va.upload_name("Report (final).PDF") == "report-final.pdf"
    assert va.upload_name("noext") == "noext"


def test_upload_name_keeps_words():
    assert va.upload_name("salesperson notes.txt") == "salesperson-notes.txt"
    assert va.upload_name("!!!.png") == "file.png"


def test_set_front_without_frontmatter_keeps_body():
    out = va.set_front("# Health\n\nbody text\n", {"why": "x"}, date(2026, 12, 7))
    assert out.endswith("# Health\n\nbody text\n") and "why: x" in out and out.startswith("---\n")


def test_imported_pillar_header_and_body_can_have_different_line_endings():
    header = "\ufeff---\r\ntitle: Health\r\nupdated: 2026-01-01\n# comment\r\n---\r\n"
    body = "# Health\n\n---\nupdated: untouched\r\nLast line"
    today = date(2026, 12, 7)
    assert va.split_front(header + body) == ({"title": "Health", "updated": "2026-01-01"}, body)
    assert va.touch_updated(header + body, today) == header.replace("2026-01-01", "2026-12-07") + body
    assert va.with_body(header + body, "new") == header + "new"
    assert va.with_body(header + body, body.replace("\r\n", "\n")) == header + body
    assert va.with_body("---\r\n---", "new") == "---\r\n---\r\nnew"
    malformed = "---\ntitle: x\n----\nbody"
    assert va.touch_updated(malformed, today) == malformed


def test_person_metadata_edit_preserves_windows_vault_notes_and_comments():
    header = ('---\r\ntype: person\r\nname: Bo\r\n# custom\r\norgs: ["[[twiss]]"]\r\n'
              'circle: friends\r\nupdated: 2026-01-01\r\n---\r\n')
    body = "# Bo\r\n\r\n- one\r\n- two\nlast line"
    src = header + body
    p = va.parse_person(src)
    assert p["notes"] == "- one\r\n- two\nlast line"
    p.update(circle="work", notes=p["notes"].replace("\r\n", "\n"))
    saved = va.render_person(p, date(2026, 12, 7), original=src)
    assert saved == header.replace("friends", "work").replace("2026-01-01", "2026-12-07") + body
    p.update(name="Bob", notes="new\nnotes")
    assert va.render_person(p, date(2026, 12, 7), original=src).endswith("# Bob\r\n\r\nnew\r\nnotes\r\n")


def test_onboarding_answer_preserves_windows_line_endings():
    src = ONB.replace("\n", "\r\n")
    saved = va.set_answers(src, ["7h", None], date(2026, 12, 7))
    assert saved == src.replace("updated: ", "updated: 2026-12-07").replace("  A: \r\n", "  A: 7h\r\n")


def test_set_front_crlf_keeps_body():
    src = "---\r\ntitle: H\r\nwhy: \r\n---\r\n# H\r\nbody\r\n"
    out = va.set_front(src, {"why": "y"}, date(2026, 12, 7))
    assert "why: y" in out and out.endswith("# H\r\nbody\r\n") and out.count("---") == 2


def test_task_edit_checks_expected_text():
    src = "- [ ] New one\n- [ ] Call bank\n"
    with pytest.raises(va.Conflict):
        va.update_task(src, 0, done=True, expect="Call bank")
    assert va.update_task(src, 1, done=True, expect="Call bank").splitlines()[1] == "- [x] Call bank"
    with pytest.raises(va.Conflict):
        va.delete_task(src, 0, expect="Call bank")


def test_with_body_keeps_frontmatter_lf_and_crlf():
    assert va.with_body("---\na: 1\n---\nold\n", "new\n") == "---\na: 1\n---\nnew\n"
    assert va.with_body("---\r\na: 1\r\n---\r\nold\r\n", "new") == "---\r\na: 1\r\n---\r\nnew"
    assert va.with_body("no front\n", "new") == "new"


def test_person_save_keeps_fields_the_page_does_not_edit():
    src = ('---\ntype: person\nname: Xavier\ncircle: inner\norgs: ["[[biohackk]]", "[[twiss]]"]\nrole: co-builder\n'
           'source: import\nlast_met: \nupdated: 2026-12-01\n---\n# Xavier\n\n- notes\n')
    p = va.parse_person(src)
    assert p["orgs"] == ["biohackk", "twiss"] and p["role"] == "co-builder"
    keep, _ = va.split_front(src)
    out = va.render_person({"name": "Xavier", "circle": "inner", "last_met": "2026-12-09", "notes": p["notes"]},
                           date(2026, 12, 9), keep)
    assert 'orgs: ["[[biohackk]]", "[[twiss]]"]' in out and "role: co-builder" in out and "source: import" in out
    assert "last_met: 2026-12-09" in out and out.count("updated:") == 1 and out.endswith("- notes\n")
    edited = va.render_person({"name": "Xavier", "orgs": ["Biohackk"], "role": ""}, date(2026, 12, 9), keep)
    assert 'orgs: ["[[biohackk]]"]' in edited and "role: \n" not in edited
