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
    (tmp_path / "library" / "people").mkdir(parents=True)
    (tmp_path / "pillars/00-core").mkdir(parents=True, exist_ok=True)
    (tmp_path / "library" / "people" / "renae.md").write_text(
        "---\ntype: person\nname: Renae\ncircle: work\nlast_met: \nupdated: 2026-12-01\n---\n# Renae\n\n- Head of Talent\n")
    (tmp_path / "pillars/00-core" / "projects.md").write_text(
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
    p = vault / "library" / "people" / "renae.md"
    p.write_text(p.read_text().replace("circle: work", "circle: work\nfavourite: tea"))
    E.link(vault, "Renae", "orgs", "Biohackk")
    E.link(vault, "Renae", "orgs", "Twiss")
    text = p.read_text()
    assert 'orgs: ["[[biohackk]]", "[[twiss]]"]' in text and "favourite: tea" in text and "- Head of Talent" in text


@pytest.mark.parametrize("nl", ["\n", "\r\n"])
def test_entity_metadata_edit_preserves_bytes_and_portable_path(vault, nl):
    path = vault / "library/people/renae.md"
    header = nl.join(["---", "type: person", "name: Renae", "# custom field", 'favourite: "tea"',
                      "circle: work", "updated: 2026-01-01", "---", ""])
    body = "# Renae\r\n\r\n- meeting\n---\nupdated: untouched\r\nLast line"
    path.write_bytes((header + body).encode())
    assert E.Index(vault).find("Renae", "person")["path"] == "library/people/renae.md"
    E.upsert(vault, "person", "Renae", {"circle": "friend"}, today=D)
    expected = header.replace("work", "friend").replace("2026-01-01", D.isoformat()) + body
    assert path.read_bytes() == expected.encode()
    assert E.split_front(expected)[1] == body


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
    text = (vault / "pillars/00-core" / "projects.md").read_text()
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
    p = vault / "library" / "people" / "renae.md"
    p.write_text(p.read_text().replace("circle: work", 'circle: work\norgs: ["[[ghost-co]]"]'))
    assert E.Index(vault).problems == ["person Renae: orgs → 'ghost-co' is not a known org"]


def test_one_event_reaches_every_pillar_it_touches(vault):
    """Badminton with a friend, paid, for a value: Health, Time, People, Finance, Faith, Lifestyle."""
    E.upsert(vault, "value", "Health is the foundation", {"kind": "principle"}, today=D)
    E.upsert(vault, "habit", "Badminton", {"domains": ["health.movement", "lifestyle.play"], "per_week": 1}, today=D)
    E.upsert(vault, "event", "Badminton with Renae", {"kind": "workout", "date": "2026-12-08", "duration_min": 120,
             "with": ["Renae"], "habit": "Badminton", "cost": 15, "currency": "SGD", "category": "health",
             "serves": ["Health is the foundation"]}, source="you", today=D)
    i = E.Index(vault)
    ev = i.context("Badminton with Renae", "event")
    why = {p["id"]: p["why"] for p in ev["pillars"]}
    assert set(why) == {"01", "03", "04", "05", "10", "11"}
    assert why["04"] == ["time: 120"] and why["10"] == ["cost: 15"] and why["01"] == ["via Health is the foundation"]
    assert "domain: Movement" in why["03"] and why["11"] == ["via Badminton"]
    assert ev["path"] == "library/events/2026/2026-12-08-badminton-with-renae.md"
    m = i.measures(today=date(2026, 12, 9))
    assert m["hours_by_pillar"]["03"] == 2.0 and m["hours_by_category"] == {"health": 2.0}


def test_time_budget_people_rhythm_and_money_tiers(vault):
    E.upsert(vault, "time_budget", "Final semester", {"season": "Aug-Dec 2026", "status": "active",
             "hours": {"sleep": 49, "health": 6, "family": 8, "work_delivery": 50}}, source="you", today=D)
    E.upsert(vault, "person", "Mum", {"circle": "family", "cadence": "weekly"}, source="you", today=D)
    E.upsert(vault, "person", "Unverified", {"circle": "family", "cadence": "weekly"}, source="ai", today=D)
    p = vault / "library" / "people" / "renae.md"
    p.write_text(p.read_text().replace("last_met: ", "last_met: 2026-12-05\ncadence: monthly"))
    E.upsert(vault, "money", "Rent", {"kind": "expense", "tier": "needs", "amount": 1200, "frequency": "monthly"}, source="you", today=D)
    E.upsert(vault, "money", "Gym", {"kind": "expense", "tier": "lifestyle", "amount": 30, "frequency": "weekly"}, source="you", today=D)
    m = E.Index(vault).measures(today=date(2026, 12, 9))
    assert m["budget"] == {"name": "Final semester", "hours": {"sleep": 49, "health": 6, "family": 8, "work_delivery": 50}, "total": 113}
    assert [x["name"] for x in m["people_overdue"]] == ["Mum"]
    assert m["money_per_month"] == {"needs": 1200, "lifestyle": 130.0}
    assert "- sleep: 49" in (vault / "library/time" / "final-semester.md").read_text()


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
    assert pg["numbers"]["hours_this_week"] == 0 and isinstance(pg["measures"], list)


def test_ai_guesses_stay_out_of_the_numbers_until_confirmed(vault):
    E.upsert(vault, "org", "Biohackk", {"kind": "client"}, source="ai", today=D)
    i = E.Index(vault)
    assert i.context("Biohackk")["unconfirmed"] is True and i.measures(today=D)["count_by_pillar"]["09"] == 0
    assert [u["id"] for u in i.measures(today=D)["unconfirmed"]] == ["biohackk"]
    E.confirm(vault, "org", "Biohackk", today=D)
    i = E.Index(vault)
    assert "unconfirmed" not in i.context("Biohackk") and i.measures(today=D)["count_by_pillar"]["09"] == 1
    assert "confirmed: 2026-12-09" in (vault / "library/orgs" / "biohackk.md").read_text()


def test_a_whole_life_fills_all_twelve_pillars_from_the_real_template(tmp_path):
    """End to end on the shipped vault template: one realistic entry per kind fills every pillar, for the
    reason the model gives, and % known (life.snapshot) counts the entries."""
    import shutil
    import life
    v = tmp_path / "vault"
    shutil.copytree(Path(__file__).resolve().parents[2] / "profile" / "vault-template", v)
    up = lambda t, n, f: E.upsert(v, t, n, f, source="you", today=D)
    up("value", "Build things that help family", {"kind": "value"})
    up("person", "Mei", {"circle": "family", "cadence": "weekly"})
    up("org", "Acme", {"kind": "employer", "my_role": "Engineer"})
    up("role", "Engineer", {"status": "current", "at": "Acme"})
    up("goal", "I am healthy and strong", {"horizon": "life", "kind": "declaration", "statement": "I am healthy and strong"})
    up("habit", "Running", {"domains": ["health.movement"], "per_week": 3})
    up("time_budget", "This season", {"status": "active", "hours": {"sleep": 49, "family": 8, "work_delivery": 45}})
    up("skill", "System design", {"level": 3, "domains": ["career.technology"], "role": "Engineer"})
    up("content", "How I got into Acme", {"kind": "story", "org": "Acme"})
    up("money", "Salary", {"kind": "income", "amount": 6000, "frequency": "monthly", "org": "Acme"})
    up("goal", "Trip to Japan", {"kind": "want", "cost": 4000, "domains": ["lifestyle.adventure"]})
    up("goal", "Education fund for Mei", {"horizon": "life", "for": ["Mei"], "domains": ["legacy.family"],
                                          "serves": ["Build things that help family"]})
    up("event", "Dinner with Mei", {"kind": "family", "date": "2026-12-08", "duration_min": 120, "with": ["Mei"],
                                    "category": "family", "cost": 60})
    i = E.Index(v)
    assert i.problems == []
    filled = {pid: [e["name"] for e in i.pillar(pid)] for pid in i.schema["pillars"]}
    assert all(filled.values()), {k: v for k, v in filled.items() if not v}
    why = lambda n, p: next(x["why"] for x in i.pillar(p) if x["name"] == n)
    assert why("Education fund for Mei", "01") == ["via Build things that help family"]
    assert why("Dinner with Mei", "04") == ["time: 120"] and why("Dinner with Mei", "10") == ["cost: 60"]
    assert why("Salary", "07") == ["via Acme"] and "domain: Income" in why("Salary", "10")
    m = i.measures(today=D)
    assert m["hours_by_category"] == {"family": 2.0} and m["money_per_month"] == {"income": 6000.0}
    assert m["people_overdue"] == []
    snap = life.snapshot(v, today=D)
    assert all(p["entries"] > 0 for p in snap["pillars"]) and all(p["placeholders"] == 0 for p in snap["pillars"])
    assert [p["title"] for p in snap["pillars"]][6] == "Professional & Career Architecture"


def test_separate_occurrences_verified_minutes_and_currencies(vault):
    for i in range(6):
        fields=dict(kind="workout",status="done",date=f"2026-12-{9-i:02}",duration_min=10)
        for _ in range(2):
            E.upsert(vault,"event","Morning swim",fields,source="you")
    E.upsert(vault,"event","Cancelled",dict(fields,status="cancelled",duration_min=60),source="you")
    E.upsert(vault,"event","Possible",dict(fields,duration_min=60))
    for unit in ("SGD","USD"):
        E.upsert(vault,"money","Rent "+unit,dict(kind="expense",tier="needs",frequency="monthly",
                                                amount=100,currency=unit),source="you")
    idx=E.Index(vault)
    assert len([e for e in idx.entities if e["name"]=="Morning swim"])==6
    m=idx.measures(D)
    assert m["hours_by_pillar"]["03"]==m["hours_by_pillar"]["04"]==1
    assert m["money_per_month"]=={}
    assert m["money_by_currency"]=={"SGD":{"needs":100},"USD":{"needs":100}}
