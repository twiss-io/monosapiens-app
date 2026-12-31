import datetime as dt
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("nightly", Path(__file__).parents[2] / "profile/scripts/ms_noticed.py")
nightly = importlib.util.module_from_spec(spec)
spec.loader.exec_module(nightly)
today = dt.date(2026, 12, 30)


def test_missing_records_are_not_weaknesses():
    assert not nightly.observations({"pillars": [{"pct": 0}, {"pct": 100}]}, today)


def test_only_real_commitments():
    s = {"tasks": [{"text": "private title", "tags": ["strategy-health-a", "on-2026-12-29"]},
                   {"tags": ["blocked"], "hidden": True},
                   {"tags": ["on-2026-12-28"], "done": True},
                   {"tags": ["on-2026-12-30"], "unconfirmed": True}],
         "pillars": [{"title": "Health & Longevity", "id": "03"}]}
    report = nightly.observations(s, today)
    assert len(report) == 1 and report[0]["pillar"] == "03"
    assert "yesterday" in report[0]["text"]
    assert "private title" not in str(report)
