import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))

from chat_approvals import ChatApprovals

REQ = {"request_id": "req-1", "execution_generation": 3, "command": "python3 write_vault.py", "description": "Write 29 vault files"}


def test_add_lists_the_request_with_its_run_and_a_readable_line():
    reg = ChatApprovals()
    entry = reg.add("run-a", REQ)
    assert entry["id"] == "req-1" and entry["run_id"] == "run-a"
    assert entry["text"] == "Write 29 vault files"
    assert [e["id"] for e in reg.pending()] == ["req-1"]


def test_text_falls_back_to_command_then_preview():
    reg = ChatApprovals()
    assert reg.add("r", {"request_id": "a", "command": "rm -rf build"})["text"] == "rm -rf build"
    assert reg.add("r", {"request_id": "b", "preview": "git push"})["text"] == "git push"
    assert reg.add("r", {"request_id": "c"})["text"] == "The agent wants to run a command."


def test_request_without_id_gets_a_unique_one():
    reg = ChatApprovals()
    a, b = reg.add("r", {"command": "x"}), reg.add("r", {"command": "y"})
    assert a["id"] and b["id"] and a["id"] != b["id"]


def test_take_removes_it_and_returns_run_and_original_request():
    reg = ChatApprovals()
    reg.add("run-a", REQ)
    run_id, data = reg.take("req-1")
    assert run_id == "run-a" and data["execution_generation"] == 3
    assert reg.pending() == [] and reg.take("req-1") is None


def test_clear_run_drops_only_that_runs_requests():
    reg = ChatApprovals()
    reg.add("run-a", REQ)
    reg.add("run-b", {"request_id": "req-2"})
    reg.clear_run("run-a")
    assert [e["id"] for e in reg.pending()] == ["req-2"]


def test_pending_never_exposes_the_raw_request():
    reg = ChatApprovals()
    reg.add("run-a", REQ)
    assert set(reg.pending()[0]) == {"id", "run_id", "text", "detail", "ts"}


# Hermes doesn't stream every approval (execute_code approvals go to a notifier the HTTP chat can't use), but
# the run's status lists it under pending_controls. These read it from there.
from chat_approvals import approvals_from_status

STATUS = {"status": "waiting_for_approval", "execution_generation": 9, "pending_controls": [
    {"kind": "approval", "prompt_id": "p-1", "execution_generation": 9, "command": "execute_code <<'PY'\nprint(1)\nPY",
     "description": "execute_code script execution.", "choices": ["once", "deny"]},
    {"kind": "clarify", "prompt_id": "c-1"}]}


def test_status_approvals_become_requests_hermes_can_answer():
    reqs = approvals_from_status(STATUS)
    assert reqs == [{"request_id": "p-1", "execution_generation": 9,
                     "command": "execute_code <<'PY'\nprint(1)\nPY", "description": "execute_code script execution."}]


def test_status_without_approvals_gives_nothing():
    assert approvals_from_status({"status": "running"}) == []
    assert approvals_from_status({"status": "waiting_for_approval", "pending_controls": [{"kind": "clarify"}]}) == []
    assert approvals_from_status(None) == []


def test_generation_falls_back_to_the_runs():
    s = {"execution_generation": 4, "pending_controls": [{"kind": "approval", "prompt_id": "p"}]}
    assert approvals_from_status(s)[0]["execution_generation"] == 4


def test_entry_carries_the_command_as_detail_when_the_title_is_generic():
    reg = ChatApprovals()
    e = reg.add("r", approvals_from_status(STATUS)[0])
    assert e["text"] == "execute_code script execution."
    assert e["detail"].startswith("execute_code <<'PY'")


# When Hermes hands a typed chat to its live bot, the stream's run id is a placeholder; the real run is the
# session's open admission in the profile's state.db. active_run_ids reads it (read-only).
import sqlite3

from chat_approvals import active_run_ids


def _db(tmp_path, rows):
    p = tmp_path / "state.db"
    c = sqlite3.connect(p)
    c.execute("create table session_admissions (seq integer primary key, request_id text, target_session_id text, status text)")
    c.executemany("insert into session_admissions (request_id, target_session_id, status) values (?,?,?)", rows)
    c.commit(); c.close()
    return p


def test_finds_the_sessions_open_runs_newest_first(tmp_path):
    p = _db(tmp_path, [("run_old", "s1", "terminal"), ("run_a", "s1", "started"), ("run_other", "s2", "started"),
                       ("run_b", "s1", "queued")])
    assert active_run_ids(p, "s1") == ["run_b", "run_a"]


def test_read_only_lookup_handles_uri_characters(tmp_path):
    folder = tmp_path / "Founder #1 100%"
    folder.mkdir()
    db = _db(folder, [("run_pending", "s1", "started")])
    assert active_run_ids(db, "s1") == ["run_pending"]


def test_missing_db_or_table_gives_nothing(tmp_path):
    assert active_run_ids(tmp_path / "nope.db", "s1") == []
    bare = tmp_path / "bare.db"; sqlite3.connect(bare).close()
    assert active_run_ids(bare, "s1") == []
