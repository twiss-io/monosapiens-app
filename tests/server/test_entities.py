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
        "07": ["via Twiss"], "09": ["via Twiss"], "10": ["type: income"]}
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
    assert {p["id"]: p["why"] for p in ap["pillars"]} == {"08": ["tagged"], "09": ["via Axcel Partners"]}
    assert [l["id"] for l in i.context("renae")["linked_from"]] == ["ap-personal-branding"]


def test_names_resolve_by_name_slug_or_link_and_broken_links_are_reported(vault):
    E.upsert(vault, "org", "Mei's Bakery", {"kind": "client"}, today=D)
    i = E.Index(vault)
    assert i.find("[[mei-s-bakery]]")["name"] == "Mei's Bakery" == i.find("mei's bakery")["name"]
    p = vault / "05-people" / "people" / "renae.md"
    p.write_text(p.read_text().replace("circle: work", 'circle: work\norgs: ["[[ghost-co]]"]'))
    assert E.Index(vault).problems == ["person Renae: orgs → 'ghost-co' is not a known org"]
