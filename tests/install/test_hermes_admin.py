"""Unit tests for install/hermes_admin.py's pure helpers (no Hermes needed)."""
import importlib.util
from pathlib import Path

_path = Path(__file__).resolve().parents[2] / "install" / "hermes_admin.py"
_spec = importlib.util.spec_from_file_location("hermes_admin", _path)
ha = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ha)

SKILLS = [{"name": "ms-calendar", "description": "Calendar.", "category": "monosapiens", "enabled": True, "usage": 3}]
TOOLSETS = [{"name": "web", "label": "Web Search & Scraping", "description": "web_search", "enabled": True,
             "available": True, "configured": True, "tools": ["web_search"]},
            {"name": "video", "label": "Video Analysis", "description": "", "enabled": False,
             "available": True, "configured": False, "tools": []}]
CRON = [{"id": "ms0calsync01", "name": "ms-calendar-sync", "enabled": True, "state": "scheduled",
         "schedule_display": "*/15 * * * *", "next_run_at": "2026-12-07T16:15:00+08:00"},
        {"id": "ms0brief0001", "name": "ms-morning-brief", "enabled": False, "state": "paused",
         "schedule_display": "30 7 * * *", "next_run_at": None}]
PLUGINS = [{"name": "chronos", "status": "not enabled", "version": "1.0.0", "description": "Chronos", "source": "bundled"},
           {"name": "monosapiens", "status": "enabled", "version": "0.1", "description": "HUD plugin", "source": "user"}]


def test_rows_normalise_every_kind():
    out = ha.rows(SKILLS, TOOLSETS, CRON, PLUGINS)
    assert [r["id"] for r in out["skills"]] == ["ms-calendar"]
    assert out["skills"][0] == {"id": "ms-calendar", "name": "ms-calendar", "description": "Calendar.",
                                "enabled": True, "group": "monosapiens", "note": "used 3 times"}
    assert out["tools"][0]["name"] == "Web Search & Scraping" and out["tools"][1]["note"] == "needs setup"
    assert out["schedules"][0]["note"] == "every 15 minutes" and out["schedules"][1]["enabled"] is False
    assert out["plugins"][0]["enabled"] is False and out["plugins"][1]["group"] == "user"


def test_schedule_words():
    assert ha.schedule_words("*/15 * * * *") == "every 15 minutes"
    assert ha.schedule_words("30 7 * * *") == "daily at 07:30"
    assert ha.schedule_words("15 3 * * 1") == "15 3 * * 1"


def test_valid_toggle():
    assert ha.valid_toggle("skill", "ms-calendar") and ha.valid_toggle("schedule", "ms0brief0001")
    assert not ha.valid_toggle("shell", "x") and not ha.valid_toggle("skill", "a;rm -rf")


def test_parse_connectors():
    text = "airtable                   not connected\nnotion                     connected (2 accounts)\n\nlinear   connected\n"
    assert ha.parse_connectors(text) == [{"id": "airtable", "connected": False}, {"id": "notion", "connected": True},
                                         {"id": "linear", "connected": True}]


def test_parse_auth_providers():
    text = "anthropic (2 credentials):\n  #1 a\n\nopenai-codex (1 credentials):\n  #1 b\nnous (1 credential):\n"
    assert ha.parse_auth_providers(text) == ["anthropic", "openai-codex", "nous"]


def test_mcp_rows_from_config():
    cfg = {"mcp_servers": {"github": {"url": "https://x/mcp", "enabled": True}, "local": {"command": "npx", "args": ["a"]}}}
    assert ha.mcp_rows(cfg) == [{"name": "github", "kind": "url", "target": "https://x/mcp", "enabled": True},
                                {"name": "local", "kind": "command", "target": "npx a", "enabled": True}]
