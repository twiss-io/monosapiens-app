"""Onboarding questions can carry choices: an `Options:` line after the answer."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import vault_api as va  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]


def test_options_are_parsed_and_answers_still_written():
    text = ("# Onboarding\n\n- Q: Do you practise a religion or faith? Which one?\n  A: \n  Options: Christianity | None | Other\n"
            "- Q: What guides your hardest decisions?\n  A: \n")
    qs = va.parse_onboarding(text)
    assert qs[0]["options"] == ["Christianity", "None", "Other"] and "options" not in qs[1]
    out = va.set_answers(text, ["None", "Honesty"], __import__("datetime").date(2026, 12, 10))
    assert "  A: None\n  Options: Christianity | None | Other" in out and "  A: Honesty" in out


def test_faith_starts_with_religion_in_template_and_schema():
    tmpl = (ROOT / "profile/vault-template/pillars/01-faith/onboarding.md").read_text()
    first = va.parse_onboarding(tmpl)[0]
    assert first["q"].startswith("Do you practise a religion") and "None" in first["options"] and "Other" in first["options"]
    schema = json.loads((ROOT / "server/schema.json").read_text())
    q = schema["pillar_model"]["01"]["questions"]
    assert q[0][0] == first["q"] and len(q) == 5 and q[0][2] == first["options"]
    assert (ROOT / "profile/plugins/monosapiens/schema.json").read_text() == (ROOT / "server/schema.json").read_text()


def test_life_counts_five_faith_questions_with_the_options_line():
    sys.path.insert(0, str(ROOT / "server"))
    import life
    import re
    tmpl = (ROOT / "profile/vault-template/pillars/01-faith/onboarding.md").read_text()
    assert len(re.findall(r"^\s*-\s*Q:.*?(?:\n\s*A:(.*))?$", tmpl, flags=re.M)) == 5


def test_every_question_has_an_example_and_answers_still_count():
    import re
    for f in sorted((ROOT / "profile/vault-template").glob("*/onboarding.md")):
        text = f.read_text()
        qs = va.parse_onboarding(text)
        assert len(qs) == 5 and all(q.get("example") for q in qs), f
        assert len(re.findall(r"^\s*-\s*Q:.*?(?:\n\s*A:(.*))?$", text, flags=re.M)) == 5
        out = va.set_answers(text, ["x"] * 5, __import__("datetime").date(2026, 12, 10))
        assert [q["a"] for q in va.parse_onboarding(out)] == ["x"] * 5 and all(q.get("example") for q in va.parse_onboarding(out))


def test_every_pillar_asks_the_frameworks_questions_and_says_what_each_creates():
    schema = json.loads((ROOT / "server/schema.json").read_text())
    for f in sorted((ROOT / "profile/vault-template").glob("*/onboarding.md")):
        pid = f.parent.name[:2]
        text = f.read_text()
        asked = [q["q"] for q in va.parse_onboarding(text)]
        model = schema["pillar_model"][pid]["questions"]
        assert asked == [q[0] for q in model], f
        assert text.count("  Creates: ") == 5
        for q in va.parse_onboarding(text):
            m = next(x for x in model if x[0] == q["q"])
            assert q.get("options", []) == (m[2] if len(m) > 2 else [])


def test_pillar_cards_use_the_framework_titles():
    sys.path.insert(0, str(ROOT / "server"))
    import life
    for pid, folder, title, _ in life.PILLARS:
        meta, _ = va.split_front((ROOT / "profile/vault-template/pillars" / folder / "README.md").read_text())
        assert meta["title"] == title, folder
