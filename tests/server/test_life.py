"""server/life.py: the snapshot the Home dashboard and Hermes's life_status tool share."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
import life  # noqa: E402
import vault_api as va  # noqa: E402


def _vault(tmp_path, tasks):
    (tmp_path / "pillars/00-core").mkdir(parents=True, exist_ok=True)
    (tmp_path / "pillars/00-core" / "tasks.md").write_text("# Tasks\n\n" + tasks)
    return tmp_path


def test_tasks_match_the_hud_parser(tmp_path):
    src = "- [ ] Send notes to Xavier #SuperCane +SuperCane-Vending-Platform ⭐\n- [x] Fix a*b typo\n"
    got = life._tasks(_vault(tmp_path, src))
    want = va.parse_tasks("# Tasks\n\n" + src)
    assert [t["text"] for t in got] == [t["text"] for t in want] == ["Send notes to Xavier", "Fix a*b typo"]
    assert [t["star"] for t in got] == [True, False]
    assert got[0]["tag"] == "SuperCane" and got[0]["project"] == "SuperCane-Vending-Platform"


def test_hermes_plugin_copy_is_identical():
    assert (ROOT / "server" / "life.py").read_text() == (ROOT / "profile" / "plugins" / "monosapiens" / "life.py").read_text()


def test_placeholder_answers_and_fields_do_not_count_as_known(tmp_path):
    import life
    (tmp_path / ".system").mkdir(exist_ok=True)
    (tmp_path / ".system/vault.yaml").write_text("name: t\n")
    d = tmp_path / "pillars/03-health"
    d.mkdir(parents=True, exist_ok=True)
    (d / "README.md").write_text("---\ntype: pillar\nwhy: Energy matters (mock)\ngoals: Run 10k\ncurrent_state: \nupdated: \n---\n")
    (d / "onboarding.md").write_text("- Q: Sleep?\n  A: 7h\n- Q: Training?\n  A: 4x a week (inferred)\n- Q: Risk?\n  A: \n")
    c = life._completeness(d, life.dt.date(2026, 12, 9), entries=3)
    assert (c["answered"], c["placeholders"], c["entries"]) == (1, 1, 3)
    assert c["parts"]["onboarding"] == round(40 / 3) and c["parts"]["card"] == round(25 / 3) and c["parts"]["notes"] == 6
