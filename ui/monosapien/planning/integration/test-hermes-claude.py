"""Hermes account handoff and model selection. No network, login or real user data."""
import json
import sys
import tempfile
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import FastAPI
from starlette.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))
import native_dashboard as dash
import native_endpoints as routes
import native_host as host
import native_preferences as prefs


def exercise(tmp):
    server = SimpleNamespace(app=FastAPI(), CFG={"hermes": {}}, life=None)
    with patch.object(routes.native_settings, "install"):
        routes.install(server, tmp)
    gate = host.LocalAccess(server.app, "synthetic-test-only")
    gate.sessions["test"] = time.time() + 300
    client = TestClient(gate, base_url=host.ORIGIN, client=(host.HOST, 43100))
    path = "/api/connections/open-setup"
    screen = {"screen": "hermes-anthropic"}
    origin = {"Origin": host.ORIGIN}
    pick = {"provider": prefs.CLAUDE, "model": "claude-unit"}
    models = "/api/connections/models"
    managed = {}
    with patch.object(dash, "account_models", return_value=managed), \
         patch.object(dash.subprocess, "Popen") as proc, patch.object(dash, "_login", None):
        assert client.post(path, json=screen, headers=origin).status_code == 403
        client.cookies.set(host.COOKIE, "test")
        assert client.post(path, json=screen).status_code == 403
        assert client.post(path, json=screen, headers={"Origin": "https://unrelated.invalid"}).status_code == 403
        assert client.post(path, headers=origin, json=dict(screen, command="no")).status_code == 400
        assert client.post(models, json={"typing":pick}, headers=origin).status_code == 400
        assert not proc.called and not prefs.FILE.exists()
        proc.return_value.poll.return_value = None
        assert client.post(path, headers=origin, json=screen).status_code == 200
        args, kwargs = proc.call_args
        assert args[0][0] == str(dash.EXE)
        assert args[0][-5:] == ["auth", "add", "anthropic", "--type", "oauth"]
        assert kwargs["creationflags"] == dash.subprocess.CREATE_NEW_CONSOLE
        assert kwargs["cwd"] == dash.PROFILE
        assert kwargs["env"]["HERMES_HOME"] == str(dash.PROFILE)
        assert not {"stdin","stdout","stderr","shell","input"} & kwargs.keys()
        assert client.post(path, headers=origin, json=screen).status_code == 400
        proc.return_value.poll.return_value = 0
        assert not client.get("/api/providers").json()["hermes_anthropic_connected"]
        managed[prefs.CLAUDE] = ["claude-unit"]
        assert client.get("/api/providers").json()["hermes_anthropic_connected"]
        assert client.post(path, headers=origin, json=screen).status_code == 400
        assert proc.call_count == 1
        assert client.post(models, json={"typing":pick}, headers=origin).is_success
        assert server._typing_pin() == server._voice_pin({}) == {"model":"claude-unit","provider":"anthropic"}
        assert prefs.resolve_model("monosapien-extract")[:2] == ("local",prefs.BIG)
        original = prefs.FILE.read_bytes()
        assert client.post(models, json={"extract":pick}, headers=origin).status_code == 400
        assert client.put("/api/providers/fallbacks", json={"chain":[pick]}, headers=origin).status_code == 400
        assert prefs.FILE.read_bytes() == original
        assert json.loads(original)["accounts"] == {}
        managed.clear()
        assert client.post(models, json={"voice":pick}, headers=origin).status_code == 400
        assert client.post(models, json={"typing":{"provider":"local","model":prefs.BIG}}, headers=origin).is_success
        assert server._typing_pin()["provider"] == "custom"
    print("PASS isolated setup, local sign-in boundary, Claude selection, voice, filing, and fallback isolation")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder, patch.object(prefs, "FILE", Path(folder)/"settings.json"), \
         patch.object(prefs, "LOCAL", {prefs.BIG:Path(__file__)}):
        exercise(Path(folder))
