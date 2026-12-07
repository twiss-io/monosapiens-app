"""Unit tests for install/connect_telegram.py's gateway restart check (no Hermes needed)."""
import importlib.util
import subprocess
from pathlib import Path

_path = Path(__file__).resolve().parents[2] / "install" / "connect_telegram.py"
_spec = importlib.util.spec_from_file_location("connect_telegram", _path)
ct = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ct)


def test_restart_ok():
    assert ct.restart_gateway(lambda: subprocess.CompletedProcess([], 0)) is None


def test_restart_failed_returns_warning():
    warning = ct.restart_gateway(lambda: subprocess.CompletedProcess([], 1))
    assert "restart" in warning.lower()


def test_restart_missing_hermes_returns_warning():
    def boom():
        raise FileNotFoundError("hermes")
    assert "restart" in ct.restart_gateway(boom).lower()


def _msg(uid, text, chat_type="private"):
    return {"update_id": uid, "message": {"text": text, "chat": {"type": chat_type, "id": uid},
                                          "from": {"id": 1000 + uid, "is_bot": False}}}


def test_find_start_sender_takes_first_private_start():
    updates = [_msg(1, "hello"), _msg(2, "/start", "group"), _msg(3, "/start"), _msg(4, "/start")]
    assert ct.find_start_sender(updates) == 1003


def test_find_start_sender_none_and_odd_updates():
    assert ct.find_start_sender([]) is None
    assert ct.find_start_sender([{"update_id": 9, "edited_message": {}}, _msg(5, "hi")]) is None


def test_api_problem_maps_telegram_errors():
    assert ct.api_problem({"ok": True, "result": []}) is None
    assert "key" in ct.api_problem({"ok": False, "error_code": 401, "description": "Unauthorized"}).lower()
    in_use = ct.api_problem({"ok": False, "error_code": 409, "description": "Conflict: terminated by other getUpdates"})
    assert "another" in in_use.lower()
    webhook = ct.api_problem({"ok": False, "error_code": 409, "description": "Conflict: can't use getUpdates method while webhook is active"})
    assert "webhook" in webhook.lower()
