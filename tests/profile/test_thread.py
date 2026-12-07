"""The one conversation shared by the HUD, voice and Telegram (profile/plugins/monosapiens/thread.py)."""
import importlib.util
from pathlib import Path

_p = Path(__file__).resolve().parents[2] / "profile" / "plugins" / "monosapiens" / "thread.py"
_s = importlib.util.spec_from_file_location("thread", _p)
th = importlib.util.module_from_spec(_s)
_s.loader.exec_module(th)

NOW = 1_800_000_000.0


def test_append_and_read_back(tmp_path):
    f = tmp_path / "thread.jsonl"
    th.append(f, "telegram", "s-tg", "hi", "hello!", ts=NOW)
    th.append(f, "hud", "s-hud", "what's on?", "two meetings", ts=NOW + 5)
    rows = th.read(f)
    assert [r["via"] for r in rows] == ["telegram", "hud"]
    assert rows[1] == {"ts": NOW + 5, "via": "hud", "session": "s-hud", "user": "what's on?", "assistant": "two meetings"}
    assert [r["via"] for r in th.read(f, after=NOW)] == ["hud"]


def test_read_skips_broken_lines(tmp_path):
    f = tmp_path / "thread.jsonl"
    f.write_text('{"ts": 1, "via": "hud", "session": "a", "user": "x", "assistant": "y"}\nnot json\n')
    assert len(th.read(f)) == 1
    assert th.read(tmp_path / "missing.jsonl") == []


def test_context_only_from_other_places_and_recent():
    rows = [
        {"ts": NOW - 4 * 86400, "via": "telegram", "session": "tg", "user": "old", "assistant": "old"},
        {"ts": NOW - 60, "via": "telegram", "session": "tg", "user": "ran 5k", "assistant": "Nice run!"},
        {"ts": NOW - 30, "via": "hud", "session": "hud", "user": "mine", "assistant": "mine"},
    ]
    ctx = th.context_for("hud", rows, now=NOW)
    assert "ran 5k" in ctx and "Nice run!" in ctx and "Telegram" in ctx
    assert "old" not in ctx and "mine" not in ctx
    assert th.context_for("hud", rows[:1], now=NOW) == ""


def test_context_trims_long_text():
    rows = [{"ts": NOW, "via": "voice", "session": "v", "user": "a" * 2000, "assistant": "b"}]
    assert len(th.context_for("tg", rows, now=NOW)) < 900


def test_mirror_text():
    assert th.mirror_text("hud", "what's on?", "Two meetings.") == "🖥 From the HUD\nYou: what's on?\n\nTwo meetings."
    assert th.mirror_text("voice", "hey", "Hi.").startswith("🎙 Said to the HUD")


def test_hud_token_falls_back_to_the_hud_settings_file(tmp_path, monkeypatch):
    import sys, types
    plug = _p.parent
    sys.modules.setdefault("life", types.ModuleType("life"))
    spec = importlib.util.spec_from_file_location("ms_tools", plug / "tools.py")
    tools = importlib.util.module_from_spec(spec); spec.loader.exec_module(tools)
    env = tmp_path / ".env"; env.write_text("A=1\nJARVIS_HUD_TOKEN=abc123\n")
    monkeypatch.delenv("JARVIS_HUD_TOKEN", raising=False)
    assert tools.hud_token(env) == "abc123"
    monkeypatch.setenv("JARVIS_HUD_TOKEN", "fromenv")
    assert tools.hud_token(env) == "fromenv"
    assert tools.hud_token(tmp_path / "none") == "fromenv"


def test_pending_then_answered_collapses_to_one_row(tmp_path):
    f = tmp_path / "thread.jsonl"
    th.append(f, "telegram", "tg", "walk me through it", "", ts=NOW, turn="t1")
    th.append(f, "hud", "hud", "other", "reply", ts=NOW + 1)
    th.append(f, "telegram", "tg", "walk me through it", "Sure: step one…", ts=NOW + 9, turn="t1")
    rows = th.read(f)
    assert [(r["via"], r["assistant"]) for r in rows] == [("telegram", "Sure: step one…"), ("hud", "reply")]
    assert rows[0]["ts"] == NOW + 9 and rows[0]["turn"] == "t1"
    # an update arriving later is still found by "after" polling
    assert [r["assistant"] for r in th.read(f, after=NOW + 1)] == ["Sure: step one…"]


def test_context_ignores_unanswered_rows():
    rows = [{"ts": NOW, "via": "telegram", "session": "tg", "user": "pending q", "assistant": ""}]
    assert th.context_for("hud", rows, now=NOW) == ""
