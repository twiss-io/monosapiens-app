"""Run with the PC app virtualenv. All writable state is under a fresh temp directory."""
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
import yaml

SERVER = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full/app/server"
sys.path[:0] = [str(Path(__file__).resolve().parent), str(SERVER)]
import app_settings
import native_settings as ns


class NativeSettingsTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.base = Path(folder.name)
        config = self.base / "server.yaml"
        config.write_text(
            "# Managed by the Windows Monosapiens launcher.\n"
            "voice: {provider: windows, model: System.Speech}\n"
            "stt: {provider: local, model: base.en}\n"
            "hermes: {base_url: 'http://127.0.0.1:18642'}\n"
            "backup: {push: false}\n", encoding="utf-8")
        profile = self.base / "profile.yaml"
        profile.write_text("mcp_servers:\n  sample:\n    url: 'https://example.invalid/private?key=test-secret'\n", encoding="utf-8")
        self.s = SimpleNamespace(HUD_DIR=SERVER / "hud", app=FastAPI(), app_settings=app_settings,
                                 CONFIG_PATH=config, CFG=yaml.safe_load(config.read_text()),
                                 PIPELINE=SimpleNamespace(tts_chunks_sync=lambda *_: iter([b"local"])),
                                 PROFILE_CONFIG=profile, _write_agent_prefs=Mock())
        self.provider = Mock(return_value={"ok": True, "message": "Saved."})
        ns.install(self.s, self.base, provider_keys=lambda: {"OPENAI_API_KEY": False}, provider_save=self.provider)
        self.client = TestClient(self.s.app)
        self.addCleanup(self.client.close)

    def setting(self, key, value):
        return self.client.put("/api/settings/app", json={"key": key, "value": value})

    def key(self, name, value):
        return self.client.put("/api/settings/keys", json={"name": name, "value": value})

    def test_boundaries(self):
        self.assertTrue(ns.managed("/api/settings/app", "PUT"))
        self.assertTrue(ns.managed("/api/settings/approvals", "GET"))
        for path, method in [("/api/settings/app", "DELETE"), ("/api/settings/keys/other", "PUT"),
                             ("/api/hermes/v1/responses", "POST"), ("/api/system/restart", "POST"),
                             ("/api/update", "POST"), ("/api/connections/remote", "POST")]:
            self.assertFalse(ns.managed(path, method))
        old = self.s.CONFIG_PATH.read_bytes()
        for k, v in [("security.extra_origin_hosts", "example.invalid"), ("hermes.voice_provider", "any"),
                     ("monosapiens.vault", "D:/"), ("backup.push", True), ("stt.provider", "soniox"),
                     ("voice.provider", "elevenlabs"), ("voice.voice_id", "../bad"),
                     ("hermes.timeout", "nan"), ("hud.clock", "3h"), ("hud.starfield", 9)]:
            self.assertEqual(self.setting(k, v).status_code, 400, k)
        self.assertEqual(old, self.s.CONFIG_PATH.read_bytes())
        self.assertNotIn("test-secret", self.client.get("/api/mcp").text)
        self.assertEqual([b"local"], list(self.s.PIPELINE.tts_chunks_sync("hi", None)))

    def test_preferences(self):
        changes = {"hud.accent": "rose", "hud.clock": "12h", "notify.quiet_start": "00:05",
                   "hermes.instructions": "Keep it simple.\nSecond line.", "stt.partial_interval": .75}
        for key, value in changes.items():
            self.assertEqual(self.setting(key, value).status_code, 200, key)
        data = self.client.get("/api/settings/app").json()
        rows = {item["key"]: item for item in data["settings"]}
        self.assertTrue(rows["monosapiens.vault"]["readonly"])
        self.assertEqual(changes, {key: rows[key]["value"] for key in changes})
        self.assertEqual(self.s.CFG, yaml.safe_load(self.s.CONFIG_PATH.read_text(encoding="utf-8")))
        self.s._write_agent_prefs.assert_called_once()

    def test_secrets(self):
        self.assertEqual(self.key("OPENAI_API_KEY", "sample").status_code, 200)
        self.provider.assert_called_once_with("OPENAI_API_KEY", "sample")
        self.assertEqual(self.key("JARVIS_HUD_TOKEN", "cannot-change").status_code, 400)
        self.assertEqual(self.key("SONIOX_API_KEY", "bad\nkey").status_code, 400)
        value = "test-local-service-credential"
        for name in ["SONIOX_API_KEY", "EXA_API_KEY"]:
            self.assertEqual(self.key(name, value).status_code, 200)
        self.assertNotIn(value, (self.base / ns._SECRET_FILE).read_text())
        report = self.client.get("/api/settings/keys")
        self.assertNotIn(value, report.text)
        self.assertTrue({k["name"]: k["set"] for k in report.json()["keys"]}["EXA_API_KEY"])
        with patch.dict(os.environ, {"OPENAI_API_KEY": "local"}, clear=True):
            ns.load_agent_keys(self.base)
            self.assertEqual(os.environ["OPENAI_API_KEY"], "local")
            self.assertEqual(os.environ["EXA_API_KEY"], value)
            self.assertNotIn("SONIOX_API_KEY", os.environ)
        self.assertEqual(self.setting("stt.provider", "soniox").status_code, 200)
        self.assertEqual(self.key("SONIOX_API_KEY", "").status_code, 400)
        self.assertEqual(self.setting("stt.provider", "local").status_code, 200)
        self.assertEqual(self.key("SONIOX_API_KEY", "").status_code, 200)
        self.assertEqual(self.s._soniox_key(), "")

    def test_classic(self):
        html = self.client.get("/hud/").text
        js = self.client.get("/hud/pages/settings.js").text
        plugins = self.client.get("/hud/pages/plugins.js").text
        self.assertIn("Background filing", html)
        self.assertIn("Sign in with ChatGPT", js)
        self.assertIn('href="/_hermes?path=/env#section-oauth"', js)
        self.assertIn("s.readonly", js)
        self.assertNotIn("this Mac", js)
        for source in [js, plugins, *re.findall(r"<script>(.*?)</script>", html, re.S)]:
            subprocess.run(["node", "--check", "-"], input=source, encoding="utf-8", check=True)


if __name__ == "__main__":
    unittest.main()
