"""The Overview reads one lean index from the existing protected notes endpoint."""
import os
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

import httpx


ORIGIN = "http://localhost:8765"
NOTES = "/api/vault/notes"
MAP = NOTES + "?view=connections"


class ConnectionNotes(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        home = tempfile.TemporaryDirectory()
        cls.addClassCleanup(home.cleanup)
        cls.server = runpy.run_path(str(Path(__file__).with_name("test_mac_pairing.py")))["load"](Path(home.name))

    def setUp(self):
        self.vault = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.enterContext(patch.dict(os.environ, JARVIS_HUD_TOKEN="map-owner"))
        self.enterContext(patch.object(self.server, "_vault", return_value=str(self.vault)))
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=self.server.app), base_url=ORIGIN,
                                        headers={"origin": ORIGIN, "x-jarvis-token": "map-owner"})
        self.addAsyncCleanup(self.client.aclose)

    def note(self, key, title, body):
        base = self.vault if key.startswith("inbox/") else self.vault / "pillars"
        path = base / (key + ".md")
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(f"---\ntitle: {title}\nupdated: 2026-12-28\n---\n{body}\n", encoding="utf-8")
        return path

    async def test_existing_route_auth_and_default_shape(self):
        self.note("09-work/one", "Work · 2026-12-24 · Planning", "Memory Lane · 1\n\n> Secret")
        self.note("inbox/private", "Inbox title", "Draft")
        self.note("13-other/private", "Something else", "Draft")
        self.note("04-time/README", "Reserved", "Draft")
        self.note("04-time/_overview", "Wiki", "Draft")
        denied = await self.client.get(MAP, headers={"x-jarvis-token": "not-owner"})
        self.assertIn(denied.status_code, (401, 403))
        default = (await self.client.get(NOTES)).json()
        self.assertEqual(default, (await self.client.get(NOTES + "?view=other")).json())
        self.assertIn("inbox/private", [r["id"] for r in default["notes"]])
        self.assertTrue(all(set(r) == {"id", "folder", "title", "updated"} for r in default["notes"]))
        data = (await self.client.get(MAP)).json()
        self.assertEqual([r["id"] for r in data["notes"]], ["09-work/one"])
        self.assertEqual(data["notes"][0]["map"], {"title": "Planning", "date": "2026-12-24",
                                                  "fields": {}, "archived": False})

    async def test_only_structured_labels_and_no_bodies(self):
        self.note("06-learning/current", "Certificate · 2026-12-25 · Certificate · Frame 9 · Strategy",
                  "Memory Lane · Certificate\n\nFrom\n> Studio\n\nSkill\n> Delegation\n\nWhat I learnt\n> Secret"
                  "\n\nHow I will use it\n> Secret\n\nPhoto copy · inbox/files/study-private.jpg")
        self.note("09-business/old", "Business · 2026-12-26 · Focus · Review",
                  "Memory Lane · 121 · Archived\n\n> Secret\n\nowner\n> Maya Tan\n\ncompany\n> Studio"
                  "\n\nbudget\n> Secret\n\nkind\n> data:image/jpeg;base64,Secret\n\nwith\n> Secret\n> Team"
                  "\n\nstatus\n> " + "a" * 321)
        self.note("05-people/filed", "People · 2026-12-26 · Maya Tan",
                  "Memory Lane · 122\n\n> Secret\n\nfiledAway\n> yes\n\ngroup\n> Team")
        self.note("04-time/free", "Untimed", "Secret text\n\nowner\n> Secret")
        self.note("04-time/invalid", "Time · 2026-02-30 · Date", "Memory Lane · 10\n\n> Secret")
        self.note("04-time/untitled", "", "Secret first line")
        response = await self.client.get(MAP)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("Secret", response.text)
        self.assertNotIn("inbox", response.text)
        rows = {r["id"]: r for r in response.json()["notes"]}
        self.assertEqual(rows["06-learning/current"]["title"], "Certificate · 2026-12-25 · Certificate · Frame 9 · Strategy")
        self.assertEqual(rows["06-learning/current"]["map"]["fields"], {"issuer": "Studio", "skill": "Delegation"})
        self.assertEqual(rows["09-business/old"]["map"], {"title": "Focus · Review", "date": "2026-12-26",
                                                         "fields": {"owner": "Maya Tan", "company": "Studio"},
                                                         "archived": True})
        self.assertTrue(rows["05-people/filed"]["map"]["archived"])
        self.assertNotIn("map", rows["04-time/free"])
        self.assertNotIn("map", rows["04-time/invalid"])
        self.assertEqual(rows["04-time/untitled"]["title"], "untitled")

    async def test_single_read_per_record_and_bounded_response(self):
        for i in range(128):
            self.note(f"07-career/item-{i}", f"Career · 2026-12-01 · Milestone {i}",
                      "Memory Lane · 50\n\n> " + "x" * 16000 + "\n\ncompany\n> Studio")
        va = self.server.pages_api.va
        with patch.object(va, "read_versioned", wraps=va.read_versioned) as reader:
            response = await self.client.get(MAP)
        self.assertEqual(len(response.json()["notes"]), 128)
        self.assertEqual(reader.call_count, 128)
        self.assertLess(len(response.content), 128 * 350)


if __name__ == "__main__":
    unittest.main()
