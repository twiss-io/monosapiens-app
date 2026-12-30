"""Study photos and learning dates on temporary vaults only."""
import base64
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import mac_pairing
# Windows test runners lack the Mac vault lock module. No locked edits here.
with patch.dict(sys.modules, {"fcntl": types.SimpleNamespace()} if sys.platform == "win32" else {}):
    import pages_api


ROUTE = "/api/vault/study-image"
NAME = "study-" + "0123456789abcdef" * 2 + ".jpg"
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ/AB//Z"
)


class StudyTest(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.root = Path(home.name)
        self.photo = self.root / "inbox" / "files" / NAME
        self.photo.parent.mkdir(parents=True)
        app = FastAPI()
        app.include_router(pages_api.make_router(lambda: self.root))
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def get(self, name=NAME):
        return self.client.get(ROUTE, params={"name": name})

    def test_photo_roundtrip(self):
        self.assertTrue(mac_pairing.companion_route("GET", ROUTE))
        self.assertFalse(mac_pairing.companion_route("POST", ROUTE))
        self.assertFalse(mac_pairing.companion_route("GET", ROUTE + "/anything"))
        self.assertEqual(self.get().status_code, 404)
        saved = self.client.post("/api/vault/upload", params={"name": NAME}, content=JPEG)
        self.assertEqual(Path(saved.json()["path"]), Path("inbox/files") / NAME)
        result = self.get()
        self.assertEqual(result.json(), {"ok": True, "image": "data:image/jpeg;base64," + base64.b64encode(JPEG).decode()})
        self.assertIn("no-store", result.headers["Cache-Control"])

    def test_limited_to_study_jpegs(self):
        self.photo.write_bytes(JPEG)
        for invalid in ["", "../" + NAME, "files/" + NAME, "files\\" + NAME, NAME.upper(), NAME + ".txt", "photo.jpg"]:
            self.assertEqual(self.get(invalid).status_code, 400)
        for data in [b"text", b"\xff\xd8not a JPEG\xff\xd9", JPEG[:-8], JPEG + b"anything",
                     JPEG.replace(b"\xff\xc0\x00\x11\x08\x00\x01", b"\xff\xc0\x00\x11\x08\xff\xff"),
                     JPEG[:-2] + bytes(1024*1024) + JPEG[-2:]]:
            self.photo.write_bytes(data)
            self.assertEqual(self.get().status_code, 404)

    def test_reject_symlinks(self):
        other = self.root / "private.jpg"
        other.write_bytes(JPEG)
        self.photo.hardlink_to(other)
        self.assertEqual(self.get().status_code, 404)
        self.photo.unlink()
        try:
            self.photo.symlink_to(other)
        except OSError:
            if sys.platform != "win32":
                raise
            # Developer mode is optional on Windows. Cover the same path with
            # an actual directory junction below when symlinks are unavailable.
        else:
            self.assertEqual(self.get().status_code, 404)
            self.photo.unlink()
        moved = self.root / "moved"
        self.photo.parent.rename(moved)
        (moved / NAME).write_bytes(JPEG)
        if sys.platform == "win32":
            import _winapi
            _winapi.CreateJunction(str(moved), str(self.photo.parent))
        else:
            self.photo.parent.symlink_to(moved, target_is_directory=True)
        self.assertEqual(self.get().status_code, 404)

    def test_learning_credential_date_only(self):
        folder = self.root / "library/credentials"
        folder.mkdir(parents=True)
        for name, when, extra in [("first", "2020-03-02", ""), ("pending", "2024-05-04", "source: ai\n"),
                                  ("invalid", "2025-02-31", "")]:
            (folder / (name + ".md")).write_text(
                f"---\nname: {name}\nkind: certificate\ndate: {when}\nissuer: Private Org\n{extra}---\n")
        def entries(pid):
            return {row["id"]: row for row in self.client.get("/api/pillars/" + pid).json()["entities"]}
        items = entries("06")
        self.assertEqual(items["first"]["milestone_date"], "2020-03-02")
        self.assertNotIn("fields", items["first"])
        self.assertNotIn("Private Org", str(items))
        for row in [items["pending"], items["invalid"], entries("07")["first"]]:
            self.assertNotIn("milestone_date", row)


if __name__ == "__main__":
    unittest.main()
