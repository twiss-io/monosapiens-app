"""Unit tests for install/models.py's pure helpers (no Hermes needed)."""
import importlib.util
from pathlib import Path

_path = Path(__file__).resolve().parents[2] / "install" / "models.py"
_spec = importlib.util.spec_from_file_location("models", _path)
md = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(md)

YAML = """hermes:
  base_url: http://127.0.0.1:8642/p/monosapiens
  voice_provider: anthropic
  voice_model: claude-sonnet-5-5
  timeout: 60
"""


def test_model_choices_keeps_current_first_and_dedupes():
    assert md.model_choices(["b", "a", "b"], ["c", "a"], current="z") == ["z", "b", "a", "c"]


def test_model_choices_uses_static_when_live_empty():
    assert md.model_choices([], ["x", "y"], current="") == ["x", "y"]


def test_set_voice_rewrites_both_keys_only():
    out = md.set_voice(YAML, "openai-codex", "gpt-6.2-sol")
    assert "  voice_provider: openai-codex\n" in out and "  voice_model: gpt-6.2-sol\n" in out
    assert "base_url: http://127.0.0.1:8642/p/monosapiens" in out and "timeout: 60" in out


def test_set_voice_empty_means_same_as_typing():
    out = md.set_voice(YAML, "", "")
    assert '  voice_provider: ""\n' in out and '  voice_model: ""\n' in out


def test_get_voice():
    assert md.get_voice(YAML) == ("anthropic", "claude-sonnet-5-5")
    assert md.get_voice('hermes:\n  voice_provider: ""\n  voice_model: ""\n') == ("", "")
