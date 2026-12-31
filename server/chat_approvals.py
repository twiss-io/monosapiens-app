"""Approval requests raised during typed chat (/api/chat).

Voice turns run over the WebSocket, so their approvals go straight back to that connection. Typed chat is a
plain HTTP request that blocks until Hermes finishes, so an approval Hermes raises mid-turn has nowhere to go:
it used to be dropped and the turn sat waiting until Hermes timed out. This registry holds those requests so
the HUDs can show them (pushed over the WebSocket, or polled) and answer them while the chat request waits.
Thread-safe: the chat stream runs in a worker thread, the answer arrives on the event loop."""
from __future__ import annotations

import threading
import time
import uuid


class ChatApprovals:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._items: dict[str, dict] = {}   # id -> {"id", "run_id", "text", "ts", "data"}

    @staticmethod
    def _text(data: dict) -> str:
        for k in ("description", "command", "preview", "title"):
            v = data.get(k)
            if isinstance(v, str) and v.strip():
                return v.strip()[:500]
        return "The agent wants to run a command."

    def add(self, run_id: str | None, data: dict) -> dict:
        rid = data.get("request_id") or data.get("approval_id") or data.get("id")
        aid = rid.strip() if isinstance(rid, str) and rid.strip() else uuid.uuid4().hex
        cmd = data.get("command")
        item = {"id": aid, "run_id": run_id or "", "text": self._text(data), "ts": time.time(), "data": dict(data),
                "detail": cmd.strip()[:4000] if isinstance(cmd, str) else ""}
        with self._lock:
            self._items[aid] = item
        return self._public(item)

    def pending(self) -> list[dict]:
        with self._lock:
            return [self._public(i) for i in sorted(self._items.values(), key=lambda i: i["ts"])]

    def take(self, aid: str) -> tuple[str, dict] | None:
        """Remove a request and return (run_id, the original request) so it can be answered once."""
        with self._lock:
            item = self._items.pop(aid, None)
        return (item["run_id"], item["data"]) if item else None

    def clear_run(self, run_id: str | None) -> None:
        if not run_id:
            return
        with self._lock:
            for aid in [a for a, i in self._items.items() if i["run_id"] == run_id]:
                del self._items[aid]

    @staticmethod
    def _public(item: dict) -> dict:
        return {k: item[k] for k in ("id", "run_id", "text", "detail", "ts")}


def approvals_from_status(status) -> list[dict]:
    """Approval requests waiting on a Hermes run, read from GET /v1/runs/{id} (``pending_controls``), in the
    shape the approval endpoint answers: request_id + execution_generation, plus what to show the person.
    Hermes doesn't put every approval on the chat stream (execute_code approvals go to a messaging notifier an
    HTTP chat can't receive), but the run status always lists them."""
    if not isinstance(status, dict):
        return []
    out = []
    for c in status.get("pending_controls") or []:
        if not isinstance(c, dict) or c.get("kind") != "approval" or not c.get("prompt_id"):
            continue
        gen = c.get("execution_generation", status.get("execution_generation"))
        req = {"request_id": str(c["prompt_id"])}
        if isinstance(gen, int) and not isinstance(gen, bool):
            req["execution_generation"] = gen
        for k in ("command", "description"):
            if isinstance(c.get(k), str) and c[k].strip():
                req[k] = c[k]
        out.append(req)
    return out


def active_run_ids(state_db, session_id: str, limit: int = 3) -> list[str]:
    """Hermes runs still open for a chat session, newest first, from the profile's state.db (read-only).
    When Hermes hands a typed chat to its always-on bot, the chat stream reports a placeholder run id; the
    real run (the one GET /v1/runs/{id} and its approval endpoint know) is the session's open admission."""
    import sqlite3
    from pathlib import Path
    if not session_id or not Path(state_db).is_file():
        return []
    try:
        c = sqlite3.connect(Path(state_db).resolve().as_uri() + "?mode=ro", uri=True, timeout=2)
        try:
            rows = c.execute("select request_id from session_admissions where target_session_id = ? "
                             "and status not in ('terminal', 'completed', 'failed', 'cancelled') "
                             "order by seq desc limit ?", (session_id, limit)).fetchall()
        finally:
            c.close()
    except sqlite3.Error:
        return []
    return [r[0] for r in rows if isinstance(r[0], str) and r[0].startswith("run_")]
