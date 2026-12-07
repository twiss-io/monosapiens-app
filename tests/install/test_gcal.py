"""install/gcal.py pure helpers: building google_api.py arguments and reading its output."""
import importlib.util
from pathlib import Path

import pytest

_p = Path(__file__).resolve().parents[2] / "install" / "gcal.py"
_s = importlib.util.spec_from_file_location("gcal", _p)
gc = importlib.util.module_from_spec(_s)
_s.loader.exec_module(gc)


def test_event_args_timed():
    ev = {"title": "Lunch with Xavier", "start": "2026-12-08T12:30:00+08:00", "end": "2026-12-08T13:30:00+08:00", "location": "Tiong Bahru"}
    assert gc.event_args(ev) == ["calendar", "create", "--summary", "Lunch with Xavier", "--start", "2026-12-08T12:30:00+08:00",
                                 "--end", "2026-12-08T13:30:00+08:00", "--location", "Tiong Bahru"]


def test_event_args_all_day_spans_midnight_to_midnight():
    a = gc.event_args({"title": "Holiday", "date": "2026-12-25", "all_day": True, "tz": "+08:00"})
    assert a[a.index("--start") + 1] == "2026-12-25T00:00:00+08:00" and a[a.index("--end") + 1] == "2026-12-26T00:00:00+08:00"


def test_event_args_rejects_bad_input():
    with pytest.raises(ValueError):
        gc.event_args({"title": "", "start": "2026-12-08T12:00:00+08:00", "end": "2026-12-08T13:00:00+08:00"})
    with pytest.raises(ValueError):
        gc.event_args({"title": "x", "start": "2026-12-08T13:00:00+08:00", "end": "2026-12-08T12:00:00+08:00"})
    with pytest.raises(ValueError):
        gc.event_args({"title": "x", "start": "tomorrow", "end": "later"})


def test_parse_list():
    out = '[{"id":"a1","summary":"Gym","start":"2026-12-08T07:00:00+08:00","end":"2026-12-08T08:00:00+08:00","location":""},' \
          '{"id":"b2","summary":"Holiday","start":"2026-12-25","end":"2026-12-26","location":""}]'
    evs = gc.parse_list(out)
    assert evs[0] == {"id": "a1", "title": "Gym", "start": "2026-12-08T07:00:00+08:00", "end": "2026-12-08T08:00:00+08:00",
                      "all_day": False, "location": "", "description": ""}
    assert evs[1]["all_day"] is True


def test_event_body_for_update():
    assert gc.event_body({"title": "Gym", "start": "2026-12-08T07:00:00+08:00", "end": "2026-12-08T08:00:00+08:00", "location": "SG"}) == {
        "summary": "Gym", "start": {"dateTime": "2026-12-08T07:00:00+08:00"}, "end": {"dateTime": "2026-12-08T08:00:00+08:00"}, "location": "SG"}
    assert gc.event_body({"title": "Holiday", "all_day": True, "date": "2026-12-25"})["start"] == {"date": "2026-12-25"}
