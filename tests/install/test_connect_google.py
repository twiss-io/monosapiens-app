"""Unit tests for install/connect_google.py's pure helpers (no Hermes needed)."""
import importlib.util
import os
from urllib.parse import parse_qs, urlparse
from pathlib import Path

_path = Path(__file__).resolve().parents[2] / "install" / "connect_google.py"
_spec = importlib.util.spec_from_file_location("connect_google", _path)
cg = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cg)


def test_newest_client_file_skips_web_clients(tmp_path):
    (tmp_path / "client_secret_old.json").write_text('{"installed": {}}')
    (tmp_path / "client_secret_web.json").write_text('{"web": {}}')   # newer, wrong type
    os.utime(tmp_path / "client_secret_old.json", (1, 1))
    assert cg.newest_client_file(tmp_path).name == "client_secret_old.json"


def test_newest_client_file_none(tmp_path):
    assert cg.newest_client_file(tmp_path) is None


def test_callback_accepts_loopback_with_matching_state():
    line = "GET /?state=abc&code=4/xyz&scope=a%20b HTTP/1.1"
    assert cg.callback_url(line, "127.0.0.1", "abc", 53682) == "http://localhost:53682/?state=abc&code=4/xyz&scope=a%20b"


def test_callback_rejects_other_hosts_and_wrong_state():
    line = "GET /?state=abc&code=4/xyz HTTP/1.1"
    assert cg.callback_url(line, "192.168.1.20", "abc", 53682) is None
    assert cg.callback_url(line, "127.0.0.1", "other", 53682) is None
    assert cg.callback_url("GET /favicon.ico HTTP/1.1", "127.0.0.1", "abc", 53682) is None


def test_error_step():
    assert cg.error_step("Error 403: access_denied") == 4
    assert cg.error_step("Gmail API has not been used in project 12") == 2
    assert cg.error_step("ERROR: Not a Google OAuth client secret file") == 5
    assert cg.error_step("timeout") is None


def test_error_step_api_not_enabled_beats_403():
    real = ('<HttpError 403 when requesting https://www.googleapis.com/calendar/v3/calendars/primary/events '
            'returned "Google Calendar API has not been used in project 1234 before or it is disabled.">')
    assert cg.error_step(real) == 2
    assert cg.error_step("HttpError 403 insufficientPermissions") is None


def test_with_redirect_swaps_only_redirect_uri():
    url = ("https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=x"
           "&redirect_uri=http%3A%2F%2Flocalhost%3A1&scope=a+b&state=s1&code_challenge=c")
    out = cg.with_redirect(url, "http://localhost:53682/")
    q = parse_qs(urlparse(out).query)
    assert q["redirect_uri"] == ["http://localhost:53682/"]
    assert q["state"] == ["s1"] and q["code_challenge"] == ["c"] and q["scope"] == ["a b"]


def test_client_file_problem(tmp_path):
    ok = tmp_path / "a.json"; ok.write_text('{"installed": {}}')
    web = tmp_path / "b.json"; web.write_text('{"web": {}}')
    junk = tmp_path / "c.json"; junk.write_text("not json")
    assert cg.client_file_problem(ok) is None
    assert "Desktop app" in cg.client_file_problem(web)
    assert cg.client_file_problem(junk) is not None
    assert cg.client_file_problem(tmp_path / "missing.json") is not None


def test_pasted_callback():
    assert cg.pasted_callback("http://localhost:1/?state=s&code=4/x") == ("http://localhost:1/?state=s&code=4/x", None)
    url, err = cg.pasted_callback("http://localhost:1/?error=access_denied&state=s")
    assert url is None and "access_denied" in err
    assert cg.pasted_callback("") == (None, "No sign-in address was pasted. Press Sign in again.")


def test_clean_path_handles_terminal_drags():
    assert cg.clean_path("'/Users/a/Downloads/client secret.json' ") == "/Users/a/Downloads/client secret.json"
    assert cg.clean_path('"/tmp/x.json"') == "/tmp/x.json"
    assert cg.clean_path("/Users/a/My\\ Files/client\\ secret.json") == "/Users/a/My Files/client secret.json"
    assert cg.clean_path("~/Downloads/c.json").endswith("/Downloads/c.json")
