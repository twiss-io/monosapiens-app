"""server/entities.py: typed entities, links both ways, and pillars with reasons."""
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import entities as E  # noqa: E402

D = date(2026, 12, 9)


@pytest.fixture
def vault(tmp_path):
    (tmp_path / "05-people" / "people").mkdir(parents=True)
    (tmp_path / "00-core").mkdir()
    (tmp_path / "05-people" / "people" / "renae.md").write_text(
        "---\ntype: person\nname: Renae\ncircle: work\nlast_met: \nupdated: 2026-12-01\n---\n# Renae\n\n- Head of Talent\n")
    (tmp_path / "00-core" / "projects.md").write_text(
        "# Projects\n\n## AP personal-branding | doing\n- Pillar: 08 Branding\n- Resume submitted\n")
    return tmp_path


def test_org_tree_people_and_money_get_pillars_with_reasons(vault):
    E.upsert(vault, "org", "Axcel Partners", {"kind": "group"}, today=D)
    E.upsert(vault, "org", "Twiss", {"kind": "employer", "parent": "Axcel Partners", "my_role": "Tech Lead"}, today=D)
    E.link(vault, "Renae", "orgs", "Axcel Partners")
    E.upsert(vault, "money", "Twiss salary", {"kind": "income", "org": "Twiss", "frequency": "monthly"}, today=D)
    i = E.Index(vault)
    salary = i.context("Twiss salary")
    assert {p["id"]: p["why"] for p in salary["pillars"]} == {
        "07": ["via Twiss"], "09": ["via Twiss"], "10": ["type: money", "domain: Income"]}
    renae = i.context("renae")
    assert {p["id"] for p in renae["pillars"]} == {"05", "09"}
    assert [l["id"] for l in i.context("Twiss")["linked_from"]] == ["twiss-salary"]
    assert {e["id"] for e in i.pillar("10")} == {"twiss-salary"}
    assert i.problems == []


def test_person_file_keeps_body_and_unknown_fields_and_lists_grow(vault):
    E.upsert(vault, "org", "Biohackk", {"kind": "client"}, today=D)
    E.upsert(vault, "org", "Twiss", {"kind": "employer"}, today=D)
    p = vault / "05-people" / "people" / "renae.md"
    p.write_text(p.read_text().replace("circle: work", "circle: work\nfavourite: tea"))
    E.link(vault, "Renae", "orgs", "Biohackk")
    E.link(vault, "Renae", "orgs", "Twiss")
    text = p.read_text()
    assert 'orgs: ["[[biohackk]]", "[[twiss]]"]' in text and "favourite: tea" in text and "- Head of Talent" in text


def test_schema_refuses_bad_writes(vault):
    with pytest.raises(E.EntityError, match="not a known org"):
        E.upsert(vault, "money", "Mystery", {"kind": "income", "org": "Nowhere Ltd"})
    with pytest.raises(E.EntityError, match="must be one of"):
        E.upsert(vault, "money", "Mystery", {"kind": "salary"})
    with pytest.raises(E.EntityError, match="no field"):
        E.upsert(vault, "person", "Bob", {"shoe_size": "9"})
    with pytest.raises(E.EntityError, match="unknown type"):
        E.upsert(vault, "pet", "Rex", {})


def test_projects_live_in_projects_md_and_link(vault):
    E.upsert(vault, "org", "Axcel Partners", {"kind": "group"}, today=D)
    E.upsert(vault, "project", "AP personal-branding", {"org": "Axcel Partners", "people": ["Renae"]})
    E.upsert(vault, "project", "Glimpse", {"status": "todo", "pillars": ["06"]})
    text = (vault / "00-core" / "projects.md").read_text()
    assert "## AP personal-branding | doing\n- People: [[renae]]\n- Org: [[axcel-partners]]\n- Pillar: 08 Branding" in text
    assert "## Glimpse | todo\n- Pillar: 06 Learning" in text
    i = E.Index(vault)
    ap = i.context("AP personal-branding")
    assert {p["id"]: p["why"] for p in ap["pillars"]} == {"05": ["via Renae"], "08": ["tagged"], "09": ["via Axcel Partners"]}
    assert [l["id"] for l in i.context("renae")["linked_from"]] == ["ap-personal-branding"]


def test_names_resolve_by_name_slug_or_link_and_broken_links_are_reported(vault):
    E.upsert(vault, "org", "Mei's Bakery", {"kind": "client"}, today=D)
    i = E.Index(vault)
    assert i.find("[[mei-s-bakery]]")["name"] == "Mei's Bakery" == i.find("mei's bakery")["name"]
    p = vault / "05-people" / "people" / "renae.md"
    p.write_text(p.read_text().replace("circle: work", 'circle: work\norgs: ["[[ghost-co]]"]'))
    assert E.Index(vault).problems == ["person Renae: orgs → 'ghost-co' is not a known org"]


def test_one_event_reaches_every_pillar_it_touches(vault):
    """Badminton with a friend, paid, for a value: Health, Time, People, Finance, Faith, Lifestyle."""
    E.upsert(vault, "value", "Health is the foundation", {"kind": "principle"}, today=D)
    E.upsert(vault, "habit", "Badminton", {"domains": ["health.movement", "lifestyle.play"], "per_week": 1}, today=D)
    E.upsert(vault, "event", "Badminton with Renae", {"kind": "workout", "date": "2026-12-08", "duration_min": 120,
             "with": ["Renae"], "habit": "Badminton", "cost": 15, "currency": "SGD", "category": "health",
             "serves": ["Health is the foundation"]}, today=D)
    i = E.Index(vault)
    ev = i.context("Badminton with Renae", "event")
    why = {p["id"]: p["why"] for p in ev["pillars"]}
    assert set(why) == {"01", "03", "04", "05", "10", "11"}
    assert why["04"] == ["time: 120"] and why["10"] == ["cost: 15"] and why["01"] == ["via Health is the foundation"]
    assert "domain: Movement" in why["03"] and why["11"] == ["via Badminton"]
    assert ev["path"] == "events/2026/2026-12-08-badminton-with-renae.md"
    m = i.measures(today=date(2026, 12, 9))
    assert m["hours_by_pillar"]["03"] == 2.0 and m["hours_by_category"] == {"health": 2.0}


def test_time_budget_people_rhythm_and_money_tiers(vault):
    E.upsert(vault, "time_budget", "Final semester", {"season": "Aug-Dec 2026", "status": "active",
             "hours": {"sleep": 49, "health": 6, "family": 8, "work_delivery": 50}}, today=D)
    E.upsert(vault, "person", "Mum", {"circle": "family", "cadence": "weekly"}, today=D)
    p = vault / "05-people" / "people" / "renae.md"
    p.write_text(p.read_text().replace("last_met: ", "last_met: 2026-12-05\ncadence: monthly"))
    E.upsert(vault, "money", "Rent", {"kind": "expense", "tier": "needs", "amount": 1200, "frequency": "monthly"}, today=D)
    E.upsert(vault, "money", "Gym", {"kind": "expense", "tier": "lifestyle", "amount": 30, "frequency": "weekly"}, today=D)
    m = E.Index(vault).measures(today=date(2026, 12, 9))
    assert m["budget"] == {"name": "Final semester", "hours": {"sleep": 49, "health": 6, "family": 8, "work_delivery": 50}, "total": 113}
    assert [x["name"] for x in m["people_overdue"]] == ["Mum"]
    assert m["money_per_month"] == {"needs": 1200, "lifestyle": 130.0}
    assert "- sleep: 49" in (vault / "time" / "final-semester.md").read_text()


def test_schema_refuses_unknown_domains_missing_dates_and_bad_dates(vault):
    with pytest.raises(E.EntityError, match="unknown domain"):
        E.upsert(vault, "habit", "Juggling", {"domains": ["circus.skills"]})
    with pytest.raises(E.EntityError, match="needs date"):
        E.upsert(vault, "event", "Lunch", {"kind": "social"})
    with pytest.raises(E.EntityError, match="YYYY-MM-DD"):
        E.upsert(vault, "event", "Lunch", {"kind": "social", "date": "next friday"})


def test_pillar_page_has_model_entries_links_and_measures(vault):
    E.upsert(vault, "org", "Twiss", {"kind": "employer"}, today=D)
    E.link(vault, "Renae", "orgs", "Twiss")
    pg = E.Index(vault).pillar_page("07", today=D)
    assert pg["title"] == "Professional & Career Architecture" and pg["gives"] == "credibility"
    assert pg["receives"] == {"from": "06", "name": "Learning", "gives": "skill"} and pg["gives_to"]["name"] == "Brand"
    assert len(pg["domains"]) == 5 and {e["id"] for e in pg["entities"]} == {"twiss", "renae"}
    assert {l["name"]: l["via"] for l in pg["links"]} == {"Work": ["Renae", "Twiss"], "People": ["Renae"]}
    assert pg["measures"]["hours_this_week"] == 0
