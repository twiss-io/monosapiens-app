"""No launches, pages or permission prompts, including on a developer's Mac."""
from pathlib import Path
from types import SimpleNamespace
import subprocess
import sys
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import mac_actions as mac  # noqa: E402


class MacActions(unittest.TestCase):
    def setUp(self):
        runner = patch.object(mac.subprocess, "run", return_value=SimpleNamespace(returncode=0, stderr=""))
        self.run = runner.start()
        self.addCleanup(runner.stop)
        platform = patch.object(mac.sys, "platform", "darwin")
        platform.start()
        self.addCleanup(platform.stop)

    def approved(self, request, expected_kind):
        self.run.reset_mock()
        action = mac.plan(request)
        self.assertIsNotNone(action, request)
        self.assertEqual(action["kind"], expected_kind)
        self.assertTrue(action["title"] and action["detail"])
        self.run.assert_not_called()
        self.assertTrue(mac.execute(action)["ok"])
        self.run.assert_called_once()
        args = self.run.call_args.args[0]
        kwargs = self.run.call_args.kwargs
        self.assertFalse(kwargs.get("shell"))
        self.assertGreater(kwargs["timeout"], 0)
        return action, args, kwargs.get("input")

    def test_exact_application_names_use_bundle_ids(self):
        for request, bundle in [
            ("Can you please open Calculator?", "com.apple.calculator"),
            ("Open Safari.", "com.apple.Safari"),
            ("Launch Chrome please", "com.google.Chrome"),
            ("Open Google Chrome", "com.google.Chrome"),
            ("Open the Calendar app", "com.apple.iCal"),
            ("open apple notes", "com.apple.Notes"),
            ("Open Notes on my Mac", "com.apple.Notes"),
            ("Launch Calendar on this MacBook", "com.apple.iCal"),
            ("Open Maps, lah!", "com.apple.Maps"),
        ]:
            action, args, script = self.approved(request, "app")
            self.assertIn(action["app"], action["title"])
            self.assertEqual(args, ["/usr/bin/open", "-b", bundle])
            self.assertIsNone(script)

    def test_sites_are_named_destinations_only(self):
        for request in ("open YouTube in Chrome", "Go to https://www.youtube.com/ using Chrome",
                        "Open Chrome and go to youtube dot com", "open youtube.com on Google Chrome"):
            action, args, script = self.approved(request, "site")
            self.assertEqual(args, ["/usr/bin/open", "-b", "com.google.Chrome", "https://www.youtube.com/"])
            self.assertIn("Google Chrome", action["detail"])
            self.assertIn(args[-1], action["detail"])
            self.assertIsNone(script)

    def test_explicit_tabs_target_only_the_requested_browser(self):
        for request, browser in [("Open a new tab in Chrome", "Google Chrome"),
                                 ("Create a blank tab", "Safari"), ("Open a tab in Safari", "Safari"),
                                 ("Open another tab", "Safari"), ("Open a new Chrome tab", "Google Chrome"),
                                 ("Open a browser tab on my Mac", "Safari"), ("Open a new Safari tab", "Safari")]:
            action, args, script = self.approved(request, "tab")
            self.assertIn(browser, action["title"])
            self.assertEqual(args, ["/usr/bin/osascript", "-", "about:blank"])
            self.assertEqual(script, mac._NEW_TAB[browser])
            self.assertIn("make new tab", script)
            self.assertNotIn("close ", script)
        _, args, script = self.approved("Open Google Maps in a new tab in Safari", "site")
        self.assertEqual(args[-1], "https://maps.google.com/")
        self.assertEqual(script, mac._NEW_TAB["Safari"])

    def test_search_is_one_url_not_code(self):
        query = 'cafés & "C++" in Singapore'
        for request, browser, tab in [
            ("Search the web for " + query, "Safari", False),
            ("Search for " + query + " in Safari", "Safari", False),
            ("Open Safari and search for " + query, "Safari", False),
            ("Open Chrome and search Google for " + query, "Google Chrome", False),
            ("Open a new tab and search for " + query, "Safari", True),
            ("Open a new tab in Chrome and search for " + query, "Google Chrome", True),
            ("Open a new Safari tab and search for " + query, "Safari", True),
            ("Search for " + query + " in Chrome in a new tab", "Google Chrome", True),
            ("Look up " + query + " in a new tab in Chrome", "Google Chrome", True),
        ]:
            action, args, script = self.approved(request, "search")
            self.assertIn(query, action["detail"])
            self.assertEqual(action["browser"], browser)
            url = urlsplit(args[-1])
            self.assertEqual((url.scheme, url.netloc, url.path), ("https", "www.google.com", "/search"))
            self.assertEqual(parse_qs(url.query), {"q": [query]})
            if tab:
                self.assertEqual(script, mac._NEW_TAB[browser])
                self.assertNotIn(query, script)
            else:
                self.assertEqual(args[:-1], ["/usr/bin/open", "-b", mac._APPS[browser]])
                self.assertIsNone(script)

    def test_no_generic_execution_or_credential_previews(self):
        for request in (
            None, 2, "Browser", "open my calendar", "close other tabs", "quit Safari",
            "Could you open Terminal?", "Open Chrome and then close my tabs", "open Messages and send hi",
            "Open Safari\nOpen Chrome", "Open Finder; open Notes", "Open /Applications/Notes.app",
            "Open http://youtube.com", "open localhost", "Open file:///tmp/page.html",
            "Open 127.0.0.1", "Open example.com.evil.invalid", "Open apple.com@youtube.com",
            "Open https://apple.com/orders", "Open YouTube?token=secret", "Open YouTube in Firefox",
            "She said open Calculator", "Open a new tab and pay $10", "look up my emails",
            "Search for a password", "Search for api_key foo", "Search for name@example.com",
            "Search for A then buy B", "Search for a fake verification code 123456",
            "Search for " + "a" * 200, "Search for a and delete b", "Open https://www.apple.com/#secret",
        ):
            self.assertIsNone(mac.plan(request), request)
        self.run.assert_not_called()

    def test_bad_plans_and_other_platforms_fail_closed(self):
        for bad in (None, {}, {"kind": "app", "app": "Terminal"}, {"kind": "tab", "browser": "Python"},
                    {"kind": "site", "browser": "Safari", "host": "localhost"},
                    {"kind": "search", "browser": "Safari", "query": "token 345678"}):
            self.assertFalse(mac.execute(bad)["ok"])
        with patch.object(mac.sys, "platform", "win32"):
            self.assertFalse(mac.execute(mac.plan("Open Notes"))["ok"])
        self.run.assert_not_called()

    def test_no_retry_or_raw_command_output_on_failure(self):
        action = mac.plan("Open a new tab in Chrome")
        self.run.return_value = SimpleNamespace(returncode=1, stderr="private words (-1743)")
        result = mac.execute(action)
        self.assertFalse(result["ok"])
        self.assertIn("Automation", result["message"])
        self.assertIn("Google Chrome", result["message"])
        self.assertNotIn("private words", result["message"])
        self.run.assert_called_once()
        for error in (subprocess.TimeoutExpired("command", 45), OSError("private words")):
            self.run.reset_mock()
            self.run.side_effect = error
            result = mac.execute(action)
            self.assertFalse(result["ok"])
            self.assertNotIn("private words", result["message"])
            self.run.assert_called_once()


if __name__ == "__main__":
    unittest.main()
