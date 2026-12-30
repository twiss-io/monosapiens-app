"""Board layouts share the notes API's vault, never its notes index."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
if sys.platform == "win32":
    # Use the launcher's actual lock implementation for compare-and-swap writes.
    sys.path.insert(0, str(ROOT / "ui/monosapien/planning/integration"))
    import native_host
    native_host.windows_lock()
import pages_api

ROUTE = "/api/vault/boards"
CARD = {"n": 4, "id": "05-people/nina-lim", "uid": 1, "x": 24.125, "y": 150, "parent": None}
OTHER = {"n": 0, "id": "journal/2026-12-29", "uid": 2, "x": 320, "y": 166, "parent": 1}


def board(**overrides):
    return {"id": str(uuid4()), "at": 1798550123000, "nodes": [CARD, OTHER], **overrides}


class BoardLayouts(unittest.TestCase):
    def setUp(self):
        vault = tempfile.TemporaryDirectory()
        self.addCleanup(vault.cleanup)
        self.root = Path(vault.name)
        app = FastAPI()
        app.include_router(pages_api.make_router(lambda: self.root))
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_round_trip_replace_one_and_isolate_vaults(self):
        first, second = board(), board(at=1798550123001)
        self.assertEqual(self.client.get(ROUTE).json(), {"ok": True, "boards": []})
        for packet in (first, second):
            self.assertEqual(self.client.put(ROUTE, json=packet).json(), {"ok": True})
        self.assertEqual(self.client.get(ROUTE).json()["boards"], [second, first])
        revised = dict(first, at=second["at"] + 1, nodes=[dict(CARD, x=22)])
        for _ in range(2):  # A lost response can be retried without duplicating the board.
            self.assertEqual(self.client.put(ROUTE, json=revised).status_code, 200)
        self.assertEqual(self.client.put(ROUTE, json=first).status_code, 409)
        response = self.client.get(ROUTE)
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(response.json()["boards"], [revised, second])
        self.assertEqual(self.client.get("/api/vault/notes").json()["notes"], [])
        self.root /= "another-vault"
        self.assertEqual(self.client.get(ROUTE).json()["boards"], [])

    def test_reject_unsafe_content_invalid_ranges_and_bad_links(self):
        invalid = [None, [], {"name": "My board"}, board(at=True), board(at=-100), board(nodes=[]),
                   board(id="../vault"), board(id=str(uuid4()) + ".json"), board(title="personal"),
                   board(nodes=[CARD, CARD]), board(nodes=[OTHER]), board(nodes=[dict(OTHER, parent=True), CARD])]
        for change in ({"id": "../vault"}, {"id": "05-people/readme"}, {"id": "09-work/nina"},
                       {"id": "05-people/new#name"}, {"id": "journal/2026-02-29", "n": 0},
                       {"id": "journal/2024-01-01"}, {"uid": -1}, {"uid": True}, {"parent": 1},
                       {"x": -1}, {"y": 1000001}, {"n": 12}, {"n": False}, {"n": {}},
                       {"text": "Never cache a transcript"}, {"title": "Test"}):
            invalid.append(board(nodes=[dict(CARD, **change)]))
        for packet in invalid:
            with self.subTest(packet=packet):
                self.assertEqual(self.client.put(ROUTE, content=json.dumps(packet)).status_code, 400)
        for raw in ("{", json.dumps(board(nodes=[dict(CARD, x=float("nan"))]))):
            self.assertEqual(self.client.put(ROUTE, content=raw).status_code, 400)
        self.assertEqual(self.client.put(ROUTE, content=b"x" * 262145).status_code, 413)
        self.assertEqual(self.client.get(ROUTE).json()["boards"], [])

    def test_broken_files_do_not_leak_data_or_get_overwritten(self):
        valid, bad = board(), board()
        self.assertEqual(self.client.put(ROUTE, json=valid).status_code, 200)
        path = self.root / ".system/boards" / (bad["id"] + ".json")
        value = json.dumps(dict(bad, text="not a board"))
        path.write_text(value)
        self.assertEqual(self.client.get(ROUTE).json()["boards"], [valid])
        self.assertEqual(self.client.put(ROUTE, json=bad).status_code, 400)
        self.assertEqual(path.read_text(), value)

    def test_concurrent_edit_keeps_other_write(self):
        with patch.object(pages_api.va, "write_cas", side_effect=pages_api.va.Conflict()):
            self.assertEqual(self.client.put(ROUTE, json=board()).status_code, 409)
        self.assertEqual(self.client.get(ROUTE).json()["boards"], [])


if __name__ == "__main__":
    unittest.main()
