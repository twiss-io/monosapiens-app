"""server/forget.py: taking a test or a wrong fact back out of the vault, and keeping it out."""
import json
import sys
from datetime import date, datetime
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import entities as E  # noqa: E402
import forget as F  # noqa: E402

D = date(2026, 12, 9)


@pytest.fixture
def vault(tmp_path):
    v = tmp_path / "vault"
    (v / "library" / "people").mkdir(parents=True)
    (v / "pillars/00-core").mkdir(parents=True, exist_ok=True)
    (v / "raw" / "chat").mkdir(parents=True)
    (v / ".system").mkdir(parents=True, exist_ok=True)
    (v / "library" / "people" / "xavier.md").write_text(
        "---\ntype: person\nname: Xavier\ncircle: inner\nupdated: 2026-12-01\n---\n# Xavier\n")
    (v / "pillars/00-core" / "projects.md").write_text("# Projects\n\n## ScaleUp | doing\n- People: [[xavier]]\n")
    E.upsert(v, "event", "Badminton with Xavier", {"date": "2026-12-09", "with": ["Xavier"], "duration_min": 120}, today=D)
    E.upsert(v, "person", "Xavier", {"recreation": "badminton"}, today=D)
    (v / "raw" / "chat" / "2026-12-09.md").write_text(
        "# Chat\n\n## 09:00 · HUD (typed)\n\n**You:** Played badminton with Xavier this morning, 2 hours\n\n"
        "**Monosapiens:** Filed it — badminton with Xavier this morning.\n\n**You:** Lunch at noon\n")
    (v / ".system" / "xp-ledger.jsonl").write_text(
        json.dumps({"note": "Badminton with Xavier", "pillars": ["03"]}) + "\n" + json.dumps({"note": "Onboarding"}) + "\n")
    (v / ".system").mkdir(exist_ok=True)
    (v / ".system/log.md").write_text("# Log\n\n## [2026-12-09 09:00] upsert | created event [[2026-12-09-badminton-with-xavier]]\n")
    return v


def test_forget_deletes_unlinks_blanks_and_records(vault, tmp_path):
    thread = tmp_path / "thread.jsonl"
    thread.write_text(json.dumps({"user": "Played badminton with Xavier this morning, 2 hours", "assistant": "ok"}) + "\n"
                      + json.dumps({"user": "Lunch at noon", "assistant": "ok"}) + "\n")
    r = F.forget(vault, entities=[{"type": "event", "name": "Badminton with Xavier"}],
                 fields=[{"type": "person", "name": "Xavier", "field": "recreation"}],
                 quotes=["played badminton with Xavier", "badminton with Xavier this morning"], what="test chat",
                 thread_file=thread, now=datetime(2026, 12, 10, 9, 0))
    assert [g["id"] for g in r["forgot"]] == ["2026-12-09-badminton-with-xavier"] and r["unset"][0]["field"] == "recreation"
    assert not list((vault / "library/events").rglob("*.md"))
    x = E.Index(vault).find("Xavier", "person")
    assert "recreation" not in x["fields"] and x["name"] == "Xavier"           # Xavier himself stays
    chat = (vault / "raw" / "chat" / "2026-12-09.md").read_text()
    assert "badminton" not in chat.lower() and "**You:** [forgotten]" in chat and "Lunch at noon" in chat
    rows = [json.loads(l) for l in thread.read_text().splitlines()]
    assert rows[0]["user"] == "[forgotten]" and rows[1]["user"] == "Lunch at noon"
    assert "Badminton" not in (vault / ".system" / "xp-ledger.jsonl").read_text()
    assert "(forgotten)" in (vault / ".system/log.md").read_text()
    rec = F.records(vault)[0]
    assert rec["what"] == "test chat" and "badminton" not in json.dumps(rec["fields"]).replace("recreation", "")
    assert E.Index(vault).problems == []


def test_forgotten_things_are_blocked_until_restated(vault):
    F.forget(vault, entities=[{"type": "event", "name": "Badminton with Xavier"}],
             fields=[{"type": "person", "name": "Xavier", "field": "recreation", "value": "badminton"}])
    assert "forget" in F.blocked(vault, "event", "Badminton with Xavier")
    assert F.blocked(vault, "person", "Xavier", {"recreation": "Badminton"})
    assert F.blocked(vault, "person", "Xavier", {"recreation": "tennis"}) is None      # a different fact is fine
    assert F.blocked(vault, "person", "Xavier", {"circle": "inner"}) is None
    assert F.blocked(vault, "event", "Lunch with Mei") is None


def test_forget_removes_links_from_projects_and_short_quotes_do_nothing(vault):
    r = F.forget(vault, entities=[{"type": "person", "name": "Xavier"}], quotes=["Lunch"])
    assert r["lines_blanked"] == 0                                   # "Lunch" is too short to blank safely
    assert "[[xavier]]" not in (vault / "pillars/00-core" / "projects.md").read_text()
    assert "## ScaleUp" in (vault / "pillars/00-core" / "projects.md").read_text()
    ev = E.Index(vault).find("Badminton with Xavier", "event")
    assert ev and not E.link_targets(ev["fields"].get("with"))
    assert E.Index(vault).problems == []


def test_unknown_names_are_reported_and_nothing_recorded(vault):
    r = F.forget(vault, entities=[{"type": "person", "name": "Nobody"}])
    assert r["not_found"] == ["person Nobody"] and F.records(vault) == []
