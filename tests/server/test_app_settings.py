"""server/app_settings.py: Monosapiens's own settings in server.yaml, edited in place."""
import sys
from pathlib import Path

import pytest
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import app_settings as A  # noqa: E402

SRC = (Path(__file__).resolve().parents[2] / "server" / "config" / "server.example.yaml").read_text()


def test_read_lists_only_the_catalog_with_current_values():
    rows = {r["key"]: r for r in A.read(SRC)}
    assert rows["stt.model"]["value"] == "small.en" and rows["stt.model"]["restart"] is True
    assert rows["chat.mirror_to_telegram"]["value"] is False
    assert "security.hud_token_env" not in rows and "server.port" not in rows and "hermes.base_url" not in rows


def test_edits_keep_comments_and_read_back():
    out = A.set_value(SRC, "chat.mirror_to_telegram", True)
    assert "  mirror_to_telegram: true  # true = HUD/voice chats are also copied into Telegram" in out
    out = A.set_value(out, "stt.partial_interval", "0.8")
    out = A.set_value(out, "security.extra_origin_hosts", "192.168.1.55, mac.local")
    out = A.set_value(out, "hermes.instructions", "Speak briefly.\nNo lists.")
    d = yaml.safe_load(out)
    assert d["stt"]["partial_interval"] == 0.8 and d["security"]["extra_origin_hosts"] == ["192.168.1.55", "mac.local"]
    assert d["hermes"]["instructions"].strip() == "Speak briefly.\nNo lists." and d["stt"]["model"] == "small.en"
    assert out.count("# Copy to server.yaml") == 1 and "dashboard_proxy:" in out


def test_refuses_unknown_keys_and_bad_values():
    with pytest.raises(ValueError, match="can't be changed"):
        A.set_value(SRC, "security.hud_token_env", "X")
    with pytest.raises(ValueError, match="Choose one of"):
        A.set_value(SRC, "stt.model", "huge")
    with pytest.raises(ValueError, match="number"):
        A.set_value(SRC, "hermes.timeout", "soon")
    with pytest.raises(ValueError, match="host names"):
        A.set_value(SRC, "security.extra_origin_hosts", "evil.com; rm -rf")


def test_missing_key_is_added_inside_its_section():
    src = "chat:\n  other: 1\nstt:\n  model: small.en\n"
    d = yaml.safe_load(A.set_value(src, "chat.mirror_to_telegram", True))
    assert d == {"chat": {"other": 1, "mirror_to_telegram": True}, "stt": {"model": "small.en"}}
