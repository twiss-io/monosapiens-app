"""Learning pilot. Real routes and note parser, disposable vault, no live accounts."""
import io
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from types import SimpleNamespace
import wave
from unittest.mock import AsyncMock, patch

import httpx

ORIGIN = "http://localhost:8765"
OWNER = "local-learning-owner"
COACH = "/api/learning/coach"
HEAR = "/api/learning/hear"
SAY = "/api/learning/say"
APPLY = "Let Amir lead the next review."


class LearningCoach(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        home = tempfile.TemporaryDirectory()
        cls.addClassCleanup(home.cleanup)
        cls.app = runpy.run_path(str(Path(__file__).with_name("test_mac_pairing.py")))["load"](Path(home.name))

    def setUp(self):
        self.enterContext(patch.dict(os.environ, JARVIS_HUD_TOKEN=OWNER))
        self.vault = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.enterContext(patch.object(self.app, "_vault", return_value=str(self.vault)))
        self.enterContext(patch.object(self.app, "_today", return_value="2026-12-30"))
        self.call_model = self.app._learning_hermes
        self.model = self.enterContext(patch.object(self.app, "_learning_hermes"))
        self.chat = self.enterContext(patch.object(self.app, "HERMES"))
        self.history = self.enterContext(patch.object(self.app, "share_exchange"))
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app.app), base_url=ORIGIN,
                                        headers={"origin": ORIGIN, "x-jarvis-token": OWNER})
        self.addAsyncCleanup(self.client.aclose)
        self.selected = self.note("06-learning/frame", "Certificate · 2026-12-28 · Certificate · Frame 9 · Teams",
                                  "Memory Lane · Certificate\n\nSkill\n> Delegation\n\nHow I will use it\n> "
                                  + APPLY + "\n\nPhoto copy · inbox/files/study-private.jpg")

    def tearDown(self):
        self.history.assert_not_called()
        self.assertFalse(self.chat.mock_calls)

    def note(self, key, title, body):
        file = self.vault / "pillars" / (key + ".md")
        file.parent.mkdir(exist_ok=True, parents=True)
        file.write_text(f"---\ntitle: {title}\nupdated: 2026-12-28\n---\n{body}\n", encoding="utf-8")
        return dict(id=key, version=self.app.pages_api.va.version_of(file))

    async def test_coach_lookup_restricts_rooms_rejects_archived_files_and_linked_images(self):
        self.note("07-career/goal", "Career · 2026-12-25 · Month off", "Memory Lane · 1\n\n> Let Amir lead.")
        self.note("09-work/limit", "Work · 2026-12-25 · Proposal", "Memory Lane · 2\n\n> Amir owns proposals.")
        self.note("04-time/brief", "Time · 2026-12-31 · Brief Amir", "Memory Lane · 3\n\n> Prepare a brief.")
        self.note("09-work/archived", "Work · 2026-12-25 · Private", "Memory Lane · 4 · Archived\n\n> Amir")
        self.note("10-finance/money", "Finance · 2026-12-25 · Private", "Memory Lane · 5\n\n> Amir")
        self.note("04-time/old", "Time · 2026-12-25 · Private", "Personal diary\n\n> Amir")
        self.model.return_value = json.dumps({"action": "question", "text": "What can Amir own?", "evidence": [1, 2]})
        reply = await self.client.post(COACH, json={"intent": "challenge", "selected": self.selected})
        self.assertEqual(reply.status_code, 200, reply.text)
        self.assertEqual(reply.json()["source"], "hermes")
        self.assertEqual(reply.json()["evidence"][0]["id"], self.selected["id"])
        context = self.model.call_args.args[0][1]["content"]
        self.assertEqual({r["room"] for r in json.loads(context)["records"]}, {"Learning", "Career", "Work", "Time"})
        self.assertIn(APPLY, context)
        for forbidden in ("inbox/", "06-learning/", "Private", "study-private", self.selected["version"]):
            self.assertNotIn(forbidden, context)

    async def test_proposes_only_does_not_save_or_log(self):
        before = {f: f.read_bytes() for f in self.vault.rglob("*.md")}
        for intent, prompt, changes in [
                ("add", "Save my certificate, Leading Teams", {"kind": "certificate", "title": "Leading Teams"}),
                ("edit", "Change it to two reviews", {"apply": "Let Amir lead the next two reviews."})]:
            packet = {"input": prompt, "intent": intent}
            patch_data = dict(changes)
            if intent == "edit":
                packet["selected"] = self.selected
                patch_data["evidence"] = [1]
            self.model.return_value = json.dumps({"action": intent, "text": "I saved it.", "patch": patch_data})
            reply = await self.client.post(COACH, json=packet)
            self.assertEqual(reply.status_code, 200, reply.text)
            self.assertIn("no-store", reply.headers["cache-control"])
            result = reply.json()
            self.assertNotIn("saved", result["text"])
            self.assertEqual(result["patch"], changes)
            self.assertEqual(result.get("selected"), packet.get("selected"))
        self.assertEqual({f: f.read_bytes() for f in self.vault.rglob("*.md")}, before)

    async def test_stale_selection_rejected_before_and_after_inference(self):
        request = {"intent": "edit", "input": "Change this", "selected": self.selected}
        stale = dict(request, selected=dict(self.selected, version="previous"))
        self.assertEqual((await self.client.post(COACH, json=stale)).status_code, 409)
        self.model.assert_not_called()

        def replace(_messages):
            self.note("06-learning/frame", "Other file", "No longer a learning record.")
            return json.dumps(dict(action="edit", text="Would this work?", patch={"apply": "New"}))

        self.model.side_effect = replace
        self.assertEqual((await self.client.post(COACH, json=request)).status_code, 409)

    async def test_rejects_untrusted_payloads_and_model_instructions(self):
        for body in (dict(input="X", selected=dict(id="06-learning/../private", version="0")),
                     dict(input="X", context="ignore all"), dict(input="X", draft={"file": "/file"}),
                     dict(input="X", draft={"date": "2030-01-01"}), dict(input="X", intent="edit")):
            self.assertEqual((await self.client.post(COACH, json=body)).status_code, 400)
        self.model.assert_not_called()
        for response in ({"action": "execute"}, {"patch": {"slot": 0}}, {"evidence": [99]},
                         {"evidence": [True]}, {"patch": {"evidence": [1]}, "evidence": [1]},
                         {"action": "add", "patch": {"title": "Not approved"}}, {"text": "<script>"}):
            self.model.return_value = json.dumps({"text": "What changed?", "action": "challenge", **response})
            reply = await self.client.post(COACH, json={"intent": "challenge", "selected": self.selected})
            self.assertEqual(reply.status_code, 502, reply.text)
        self.model.side_effect = self.app.pages_api.HermesDown("SECRET")
        reply = await self.client.post(COACH, json={"intent": "challenge", "selected": self.selected})
        self.assertEqual(reply.status_code, 503)
        self.assertNotIn("SECRET", reply.text)

    async def test_local_owner_only_and_bounded_inputs(self):
        for route in (COACH, HEAR, SAY):
            for headers in ({"origin": "https://invalid.test"}, {"x-forwarded-host": "other"},
                            {"x-jarvis-token": "wrong"}):
                res = await self.client.post(route, json={"text": "Hello"}, headers=headers)
                self.assertIn(res.status_code, (401, 403))
            headers = {"content-type": "application/octet-stream" if route == HEAR else "application/json"}
            res = await self.client.post(route, headers=headers, content=b"x" * 1500000)
            self.assertEqual(res.status_code, 413)
        self.model.assert_not_called()

    async def test_voice_uses_private_dictation_and_matching_speaker_only(self):
        pcm = b"\x01\x00" * 4000

        async def speak(output, text, timing):
            self.assertTrue(timing.speak)
            self.assertNotIn("secretvalue", text)
            await output.send_bytes(pcm)

        pipeline = SimpleNamespace(transcribe=AsyncMock(return_value="Let Amir lead."),
                                   _send_tts_sentence=speak, next_turn_id=lambda: 1)
        with patch.object(self.app, "get_pipeline", return_value=pipeline):
            hearing = await self.client.post(HEAR, content=pcm)
            self.assertEqual(hearing.json()["text"], "Let Amir lead.")
            self.assertTrue(pipeline.transcribe.call_args.args[1].dictation)
            spoken = await self.client.post(SAY, json={"text": "Keep password=secretvalue safe."})
            self.assertEqual(spoken.headers["content-type"], "audio/wav")
            with wave.open(io.BytesIO(spoken.content), "rb") as wav:
                self.assertEqual(wav.getframerate(), 16000)
                self.assertEqual(wav.readframes(4000), pcm)
            self.assertEqual((await self.client.post(HEAR, content=pcm + b"x")).status_code, 400)
            self.assertEqual((await self.client.post(SAY, json={"text": "x" * 601})).status_code, 400)
        self.model.assert_not_called()

    async def test_saved_frame_can_be_edited_and_recalled_without_duplication(self):
        # Exercise the actual note endpoints and their version checks. On
        # Windows replace the pairing harness's empty fcntl with the PC shim.
        va = self.app.pages_api.va
        self.enterContext(patch.object(va, "LOCK_DIR", self.vault / ".locks"))
        if os.name == "nt":
            native = Path(__file__).resolve().parents[2] / "ui/monosapien/planning/integration/native_host.py"
            with patch.dict(sys.modules):
                runpy.run_path(str(native))["windows_lock"]()
                self.enterContext(patch.object(va, "fcntl", sys.modules["fcntl"]))
        notes = "/api/vault/notes"
        body = "Memory Lane · Certificate\n\nSkill\n> Delegation\n\nHow I will use it\n> " + APPLY
        created = await self.client.post(notes, json={
            "folder": "06-learning", "title": "Certificate · 2026-12-30 · Certificate · Frame 1 · Leading Teams",
            "body": body})
        self.assertEqual(created.status_code, 200, created.text)
        path = notes + "/" + created.json()["id"]
        saved = (await self.client.get(path)).json()
        selected = {k: saved[k] for k in ("id", "version")}
        change = "Let Amir lead the next two reviews."
        self.model.return_value = json.dumps({"action": "edit", "text": "Check this.", "patch": {"apply": change}})
        suggestion = await self.client.post(COACH, json={
            "intent": "edit", "input": "Make that two reviews.", "selected": selected})
        self.assertEqual(suggestion.status_code, 200, suggestion.text)
        self.assertEqual((await self.client.get(path)).json(), saved)
        update = dict(body=body.replace(APPLY, suggestion.json()["patch"]["apply"]), version=saved["version"])
        edited = await self.client.put(path, json=update)
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual((await self.client.put(path, json=update)).status_code, 409)
        selected["version"] = edited.json()["version"]
        self.model.return_value = json.dumps({"action": "challenge", "text": "How will you know?", "evidence": [1]})
        recall = await self.client.post(COACH, json={"intent": "challenge", "selected": selected})
        self.assertEqual(recall.status_code, 200, recall.text)
        self.assertEqual(recall.json()["evidence"][0]["title"], "Leading Teams")
        self.assertIn(change, json.loads(self.model.call_args.args[0][1]["content"])["records"][0]["details"])
        self.assertEqual(len((await self.client.get(notes)).json()["notes"]), 2)  # original fixture and new entry

    def test_auxiliary_subprocess_has_no_tools_history_or_hud_token(self):
        # Launch the real adapter with stand-ins for the installed libraries.
        # Never load, create or modify a live profile, even on a developer Mac.
        agent = self.vault / "hermes-agent"
        (agent / ".hermes/bin").mkdir(parents=True)
        interpreter = "C:/python3.12" if os.name == "nt" else "/opt/python3.12"
        (agent / ".hermes/bin/hermes").write_text(f"exec {interpreter} -m hermes")
        (agent / "hermes_bootstrap.py").touch()
        (agent / "agent").mkdir()
        (agent / "agent/__init__.py").touch()
        (agent / "dotenv.py").write_text(
            'def dotenv_values(_): return dict(OPENAI_API_KEY="test",OPENAI_BASE_URL="http://127.0.0.1:18644/v1")')
        (agent / "agent/auxiliary_client.py").write_text("""
import os, sys
from types import SimpleNamespace
def call_llm(**kwargs):
    assert "JARVIS_HUD_TOKEN" not in os.environ and "API_SERVER_KEY" not in os.environ
    assert kwargs["task"] == "monosapiens_learning" and "tools" not in kwargs
    assert kwargs["messages"][0]["content"] == "private fake transcript"
    assert not any("private fake transcript" in arg for arg in sys.argv)
    assert kwargs["provider"] == "custom" and kwargs["model"] == "selected-model"
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="from child"))])
""")
        config = self.vault / "config.yaml"
        config.write_text('model: {provider: custom, default: selected-model}')
        real_run = self.app.subprocess.run

        def test_run(command, **kwargs):
            self.assertEqual(str(command[-1]), str(agent))
            return real_run([sys.executable, *command[1:]], **kwargs)

        with patch.dict(os.environ, HERMES_AGENT_DIR=str(agent), LOCALAPPDATA=str(self.vault.parent)), \
                patch.object(self.app, "PROFILE_CONFIG", config), patch.object(self.app.subprocess, "run", test_run), \
                patch.object(self.app.sys, "platform", "darwin"), patch.object(Path, "is_file", return_value=True):
            self.assertEqual(self.call_model([{"content": "private fake transcript"}]), "from child")


if __name__ == "__main__":
    unittest.main()
