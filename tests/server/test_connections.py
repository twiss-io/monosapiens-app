"""Unit tests for server/connections.py (pure file edits behind the HUD's Connections page)."""
import importlib.util
from pathlib import Path

_path = Path(__file__).resolve().parents[2] / "server" / "connections.py"
_spec = importlib.util.spec_from_file_location("connections", _path)
cn = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cn)

YAML = 'voice:\n  model: eleven_flash_v2_5\n  voice_name: "Your chosen voice"\n  voice_id: YOUR_ELEVENLABS_VOICE_ID\nhermes:\n  voice_provider: ""\n'


def test_env_get_and_set():
    env = "A=1\nELEVENLABS_API_KEY=old\n"
    assert cn.env_get(env, "ELEVENLABS_API_KEY") == "old"
    assert cn.env_get(env, "MISSING") == ""
    out = cn.env_set(env, "ELEVENLABS_API_KEY", "new")
    assert out == "A=1\nELEVENLABS_API_KEY=new\n"
    assert cn.env_set("A=1", "B", "2") == "A=1\nB=2\n"


def test_voice_id_ready_and_set():
    assert cn.voice_id(YAML) == ""                      # placeholder counts as unset
    out = cn.set_voice_id(YAML, "CwhRBWXzGAHq8TQ4Fs17", "Roger")
    assert cn.voice_id(out) == "CwhRBWXzGAHq8TQ4Fs17"
    assert '  voice_name: "Roger"\n' in out and "model: eleven_flash_v2_5" in out


def test_telegram_connected_never_needs_the_token_value():
    assert cn.telegram_connected("TELEGRAM_BOT_TOKEN=123456:abcdefghijklmnopqrstuvwxyz\n") is True
    assert cn.telegram_connected("TELEGRAM_BOT_TOKEN=\n") is False
    assert cn.telegram_connected("") is False


def test_setup_screen_whitelist():
    assert cn.setup_args("google") == ["--screen", "google"]
    assert cn.setup_args("rm -rf") is None


def test_safe_value_rejects_line_breaks_and_odd_characters():
    assert cn.safe_value("sk_abc123-XYZ_456") is True
    assert cn.safe_value("claude-sonnet-5-5") and cn.safe_value("anthropic/claude-sonnet-5.5")
    assert cn.safe_value("x\nJARVIS_HUD_TOKEN=evil") is False
    assert cn.safe_value("a b") is False and cn.safe_value("") is False and cn.safe_value('a"b') is False


def test_writers_refuse_line_breaks():
    import pytest
    with pytest.raises(ValueError):
        cn.env_set("A=1\n", "ELEVENLABS_API_KEY", "k\nB=2")
    with pytest.raises(ValueError):
        cn.set_voice_id("  voice_id: x\n", "id\nevil: 1")


def test_mirror_setting_defaults_off_and_round_trips():
    base = "server:\n  port: 8765\n"
    assert cn.mirror_on(base) is False
    on = cn.set_mirror(base, True)
    assert cn.mirror_on(on) is True and on.startswith(base)
    off = cn.set_mirror(on, False)
    assert cn.mirror_on(off) is False and off.count("mirror_to_telegram") == 1


def test_speech_ready_needs_a_key_and_a_real_voice():
    assert cn.speech_ready("CwhRBWXzGAHq8TQ4Fs17", True) is True
    assert cn.speech_ready("", True) is False
    assert cn.speech_ready("YOUR_VOICE_ID", True) is False
    assert cn.speech_ready("CwhRBWXzGAHq8TQ4Fs17", False) is False


def test_main_title_round_trip():
    base = "chat:\n  mirror_to_telegram: false\n"
    assert cn.main_title(base) == "Main"
    out = cn.set_main_title(base, "Daily: me")
    assert cn.main_title(out) == "Daily: me" and "mirror_to_telegram: false" in out
    assert cn.main_title(cn.set_main_title(out, "Life")) == "Life"
    assert cn.main_title(cn.set_main_title("server:\n  port: 1\n", "X")) == "X"


def test_redact_hides_tokens_and_keys():
    line = "send failed bot123456789:AAHq3xYzAbCdEfGhIjKlMnOpQrStUvWxYz12 key sk-ant-abcdefghijklmnopqrstuvwx1234 Bearer abc.def.ghi"
    out = cn.redact(line)
    assert "AAHq3x" not in out and "abcdefghijklmnop" not in out and "abc.def.ghi" not in out and out.count("<secret>") == 3


def test_key_rows_names_only():
    env = "OPENROUTER_API_KEY=sk-or-123456789\nTELEGRAM_BOT_TOKEN=1:x\nEMPTY_API_KEY=\n"
    rows = cn.key_rows(env, ["OPENROUTER_API_KEY", "EXA_API_KEY"])
    assert rows == [{"name": "OPENROUTER_API_KEY", "set": True}, {"name": "EXA_API_KEY", "set": False}]
    assert "sk-or" not in str(rows)


def test_main_title_with_backslash_and_quotes_stays_valid_yaml():
    import yaml
    out = cn.set_main_title("chat:\n  mirror_to_telegram: false\n", 'My "life" \\')
    assert yaml.safe_load(out)["chat"]["main_title"] == 'My "life" \\'
    assert cn.main_title(out) == 'My "life" \\'


def test_write_allowed_only_from_the_hud_itself():
    assert cn.write_allowed(None, "localhost:8765") is True                 # curl / PTT: token still required
    assert cn.write_allowed("https://localhost:8765", "localhost:8765") is True
    assert cn.write_allowed("http://192.168.1.5:8765", "192.168.1.5:8765") is True
    assert cn.write_allowed("http://localhost:3000", "localhost:8765") is False  # another local app
    assert cn.write_allowed("https://evil.example", "localhost:8765") is False
    assert cn.write_allowed("null", "localhost:8765") is False               # sandboxed / file pages


# ---- who may use the voice socket and answer approvals (security review 2026-12-09)
HOSTS = {"localhost", "127.0.0.1"}


def test_socket_needs_the_code_even_without_an_origin():
    # Native clients (push-to-talk, tests) used to be let in with no code: any local process, the agent
    # included, could then read and answer approval requests.
    assert not cn.ws_auth_ok(None, "", "", "secret", HOSTS)
    assert cn.ws_auth_ok(None, "", "secret", "secret", HOSTS)


def test_browser_socket_needs_an_allowed_host_and_the_code():
    assert cn.ws_auth_ok("http://127.0.0.1:8765", "secret", "", "secret", HOSTS)
    assert not cn.ws_auth_ok("http://evil.example", "secret", "", "secret", HOSTS)
    assert not cn.ws_auth_ok("http://127.0.0.1:8765", "wrong", "", "secret", HOSTS)


def test_socket_open_when_no_code_is_configured():
    assert cn.ws_auth_ok(None, "", "", None, HOSTS)
    assert not cn.ws_auth_ok("http://evil.example", "", "", None, HOSTS)


def test_approval_answers_only_come_from_the_hud_page():
    # The command line (no Origin) can use other endpoints with the code, but not answer approvals.
    assert cn.person_write_allowed("http://127.0.0.1:8765", "127.0.0.1:8765")
    assert not cn.person_write_allowed(None, "127.0.0.1:8765")
    assert not cn.person_write_allowed("http://127.0.0.1:9999", "127.0.0.1:8765")


def test_remote_hud_through_tailscale_may_write_but_lookalikes_may_not():
    from connections import write_allowed, person_write_allowed
    r = {"mac.tail1234.ts.net"}
    assert write_allowed("https://mac.tail1234.ts.net:8443", "127.0.0.1:443", r)   # Tailscale forwards; Host names this Mac
    assert write_allowed("https://mac.tail1234.ts.net:9444", "127.0.0.1:9443", r)
    assert person_write_allowed("https://mac.tail1234.ts.net:8443", "127.0.0.1:443", r)
    assert not write_allowed("https://mac.tail1234.ts.net:7000", "127.0.0.1:443", r)
    assert not write_allowed("http://mac.tail1234.ts.net:8443", "127.0.0.1:443", r)  # never plain http
    assert not write_allowed("https://evil.ts.net", "127.0.0.1:443", r)
    assert not write_allowed("https://mac.tail1234.ts.net.evil.com", "127.0.0.1:443", r)
    assert not write_allowed("https://mac.tail1234.ts.net:8443", "127.0.0.1:443")    # off unless turned on
    assert write_allowed("https://jarvis.local", "jarvis.local", r)                 # the HUD at home still works


def test_update_notice_only_when_something_new_is_waiting():
    from connections import update_notice
    base = {"ok": True, "monosapiens": {"behind": 0, "dirty": False, "latest": "abc1234"},
            "hermes": {"installed": "1.0.0", "tested": "1.0.0", "latest": "1.0.4"}}
    assert update_notice(base)["available"] is False                    # a newer untested Hermes alone doesn't count
    new = {**base, "monosapiens": {**base["monosapiens"], "behind": 3}}
    assert update_notice(new) == {"ok": True, "available": True, "behind": 3, "version": "abc1234"}
    assert update_notice({**base, "hermes": {"installed": "0.9.0", "tested": "1.0.0"}})["available"] is True
    assert update_notice({**new, "monosapiens": {**new["monosapiens"], "dirty": True}})["available"] is False
    assert update_notice(None)["available"] is False and update_notice({"ok": False})["available"] is False


def test_remote_hud_through_your_own_domain_may_write_but_lookalikes_may_not():
    from connections import write_allowed
    r = {"hud.example.com", "hud-dash.example.com"}
    assert write_allowed("https://hud.example.com", "127.0.0.1:443", r)          # Cloudflare Tunnel, default port
    assert write_allowed("https://hud-dash.example.com", "127.0.0.1:9443", r)
    assert write_allowed("https://hud.example.com:443", "127.0.0.1:443", r)
    assert not write_allowed("https://hud.example.com:8443", "127.0.0.1:443", r)  # Tailscale's ports are for ts.net only
    assert not write_allowed("http://hud.example.com", "127.0.0.1:443", r)
    assert not write_allowed("https://evil.example.com", "127.0.0.1:443", r)
    assert not write_allowed("https://hud.example.com.evil.com", "127.0.0.1:443", r)
    assert not write_allowed("https://hud.example.com", "127.0.0.1:443")         # off unless turned on
