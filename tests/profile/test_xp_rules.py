"""The agent's log_event tool: XP is for the person's life, never for Monosapiens' own upkeep."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "profile" / "plugins" / "monosapiens"))
import tools  # noqa: E402


def test_upkeep_earns_no_xp():
    for note in ["Sweep: wrote \"What we know\" wiki notes for 8 pillars", "Tidied memory", "Updated attention.md contradictions"]:
        assert "No XP for upkeep" in json.loads(tools.log_event({"kind": "capture", "pillars": ["05"], "note": note}))["error"]


def test_real_life_events_are_not_caught_by_the_upkeep_rule():
    assert not tools.UPKEEP.search("Sweep: Lunch with Mei, talked about the Supercane launch")
    assert not tools.UPKEEP.search("Ran 5k with Xavier")
