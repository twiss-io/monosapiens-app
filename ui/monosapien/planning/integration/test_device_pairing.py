"""Offline device approval tests. No real profile, browser, network or service."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import secrets
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

import qrcode

sys.path.insert(0, str(Path(__file__).resolve().parent))
import device_pairing as pair


ORIGIN = "https://owner.invalid"


class Pairing(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "isolated registry.sqlite3"
        self.clock = self.enterContext(patch.object(pair.time, "time", return_value=1800000000))
        self.until = self.clock.return_value + 14400
        self.token = secrets.token_urlsafe(32)
        self.other = secrets.token_urlsafe(32)

    def pc(self, action="list", **data):
        return pair.desktop(action, data, self.path)

    def status(self, token=None):
        return pair.remote("status", {}, token or self.token, self.path)

    def submit(self, code, token=None, label="My phone"):
        return pair.remote("request", {"code": code, "label": label}, token or self.token, self.path)

    def start(self):
        pair.publish(ORIGIN, self.until, self.path)
        return self.pc("start")["invite"]

    def approve(self, code):
        self.submit(code)
        return self.pc("approve", id=self.pc()["pending"]["id"])["devices"][0]["id"]

    def test_first_start(self):
        self.assertFalse(self.pc()["online"])
        self.assertFalse(pair.allowed(self.token, self.path))
        self.assertFalse(self.path.exists())
        for host in ("http://owner.invalid", "https://name@owner.invalid", ORIGIN + "/private",
                     ORIGIN + "?ticket=bad", ORIGIN + "#code=bad", "https://owner.invalid:70000"):
            with self.assertRaises(ValueError):
                pair.publish(host, self.until, self.path)
        pair.publish(ORIGIN, self.until, self.path)
        self.assertEqual(self.status(), {"required": False, "status": "unpaired"})
        self.assertTrue(pair.allowed("", self.path))
        self.assertTrue(pair.allowed(self.token, self.path))
        self.assertFalse(pair.allowed(None, self.path))
        with patch.object(pair.secrets, "randbelow", return_value=7):
            invitation = self.pc("start")["invite"]
        self.assertEqual(invitation["code"], "00000007")
        self.assertRegex(invitation["url"], r"^https://owner\.invalid/\?open=pair#pair=[A-Za-z0-9_-]{43}$")
        self.assertEqual(invitation["expires"], self.clock.return_value + 300)
        self.assertFalse(pair.allowed("", self.path))
        self.assertFalse(pair.allowed(self.token, self.path))
        state = self.pc("cancel")
        self.assertIsNone(state["invite"])
        self.assertTrue(state["required"])
        self.assertFalse(pair.allowed(self.token, self.path))
        with self.assertRaises(ValueError):
            self.submit(invitation["code"])

    def test_scan_approve_renew_revoke(self):
        invite = self.start()
        qr = qrcode.QRCode(border=4)
        qr.add_data(invite["url"])
        qr.make(fit=True)
        self.assertEqual([[ch == "1" for ch in row] for row in invite["qr"]], qr.get_matrix())
        secret = invite["url"].split("#pair=")[1]
        pending = self.submit(secret)
        self.assertRegex(pending["match"], r"^[0-9]{6}$")
        self.assertEqual(self.status(), pending)
        self.assertEqual(self.submit(secret), pending)
        self.assertEqual(self.status(self.other), {"status": "unpaired", "required": True})
        with self.assertRaises(ValueError):
            self.submit(invite["code"], self.other)
        self.assertFalse(pair.allowed(self.token, self.path))
        screen = self.pc()
        self.assertIsNone(screen["invite"])
        self.assertEqual(screen["pending"]["match"], pending["match"])
        with self.assertRaises(ValueError):
            self.pc("approve", id="wrong")
        device = screen["pending"]["id"]
        approved = self.pc("approve", id=device)
        self.assertEqual(self.status()["status"], "paired")
        self.assertTrue(pair.allowed(self.token, self.path))
        self.assertFalse(pair.allowed(self.other, self.path))
        self.assertNotIn(self.token, json.dumps(approved))
        self.assertNotIn(self.token.encode(), self.path.read_bytes())
        self.assertNotIn(secret.encode(), self.path.read_bytes())
        self.clock.return_value += 12
        self.assertTrue(pair.allowed(self.token, self.path))
        self.assertEqual(self.pc()["devices"][0]["lastSeen"], self.clock.return_value)
        self.clock.return_value = self.until
        self.assertFalse(self.pc()["online"])
        self.assertFalse(pair.allowed(self.token, self.path))
        pair.publish(ORIGIN, self.until + 1800, self.path)
        self.assertTrue(pair.allowed(self.token, self.path))
        self.assertFalse(pair.allowed(self.other, self.path))
        self.assertEqual(self.pc("revoke", id=device)["devices"], [])
        self.assertEqual(self.status()["status"], "revoked")
        pair.publish(ORIGIN, self.until + 3600, self.path)
        self.assertFalse(pair.allowed(self.token, self.path))
        self.assertFalse(pair.allowed("", self.path))
        self.assertEqual(self.status()["status"], "revoked")

    def test_expiry_denial_and_replacement(self):
        old = self.start()["code"]
        fresh = self.pc("start")["invite"]["code"]
        self.assertNotEqual(old, fresh)
        with self.assertRaises(ValueError):
            self.submit(old)
        self.submit(fresh)
        old_id = self.pc()["pending"]["id"]
        self.pc("deny", id=old_id)
        self.assertEqual(self.status()["status"], "denied")
        self.submit(self.pc("start")["invite"]["code"])
        with self.assertRaises(ValueError):
            self.pc("approve", id=old_id)
        pending_id = self.pc()["pending"]["id"]
        self.clock.return_value += 120
        with self.assertRaises(ValueError):
            self.pc("approve", id=pending_id)
        self.assertEqual(self.status()["status"], "expired")
        self.assertFalse(pair.allowed(self.token, self.path))
        expired = self.pc("start")["invite"]["code"]
        self.clock.return_value += 300
        with self.assertRaises(ValueError):
            self.submit(expired)
        self.assertIsNone(self.pc()["invite"])
        self.clock.return_value = self.until - 10
        invite = self.pc("start")["invite"]
        self.assertEqual(invite["expires"], self.until)
        self.assertEqual(self.submit(invite["code"])["expires"], self.until)
        self.pc("cancel")
        self.assertEqual(self.status()["status"], "denied")

    def test_invalid_and_throttled(self):
        code = self.start()["code"]
        for token in ("x", "!" * 43, "x" * 44, 123):
            with self.assertRaises(ValueError):
                self.submit(code, token)
        for name in ("", "a\nb", "a" * 65, self.token):
            with self.assertRaises(ValueError):
                self.submit(code, label=name)
        invalid = "00000000" if code != "00000000" else "99999999"
        for _ in range(5):
            with self.assertRaises(ValueError):
                self.submit(invalid, secrets.token_urlsafe(32))
        with self.assertRaisesRegex(ValueError, "Too many attempts"):
            self.submit(code)
        self.clock.return_value += 61
        self.approve(code)
        self.assertTrue(pair.allowed(self.token, self.path))

    def test_racing_claims_and_approvals(self):
        invite = self.start()
        sync = threading.Barrier(2)

        def race(fn):
            sync.wait(timeout=5)
            try:
                fn()
                return True
            except ValueError:
                return False

        with ThreadPoolExecutor(max_workers=2) as pool:
            claims = list(pool.map(race, (lambda: self.submit(invite["code"]),
                                         lambda: self.submit(invite["url"].split("#pair=")[1], self.other))))
            self.assertEqual(sum(claims), 1)
            identifier = self.pc()["pending"]["id"]
            actions = list(pool.map(race, (lambda: self.pc("approve", id=identifier),
                                           lambda: self.pc("deny", id=identifier))))
            self.assertEqual(sum(actions), 1)
            self.assertEqual(sum(pair.allowed(k, self.path) for k in (self.token, self.other)), int(actions[0]))

    def test_unavailable_and_missing_registry(self):
        self.approve(self.start()["code"])
        self.path.write_bytes(b"broken temporary database")
        self.assertFalse(pair.allowed(self.token, self.path))
        with self.assertRaises(ValueError):
            self.status()
        self.path.unlink()
        self.assertFalse(pair.allowed(self.token, self.path))
        pair.publish(ORIGIN, self.until + 60, self.path)
        self.assertTrue(self.pc()["required"])
        self.assertFalse(pair.allowed(self.token, self.path))
        self.assertFalse(pair.allowed(self.other, self.path))


if __name__ == "__main__":
    unittest.main()
