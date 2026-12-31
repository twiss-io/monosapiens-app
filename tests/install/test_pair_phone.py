"""Disposable Mac installer exercises. No user files, networking or real launchctl."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "install"))
import pair_phone as phone
sys.path.pop(0)

VAULT_MODULES = {"vault_api.py", "entities.py", "pages_api.py"}
SERVICE_UPDATE = VAULT_MODULES | {"server.py", phone.PAGE}


class PhoneUpdate(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix="installer test ")
        self.addCleanup(scratch.cleanup)
        self.home = Path(scratch.name)
        self.base = self.home / ".monosapiens"
        self.server = self.base / "app/server"
        self.source = self.home / "Setup.app/Contents/Resources/payload/server"
        self.old = {"server.py": b"old service", "requirements.txt": b"old packages",
                    phone.PAGE: b"old cockpit", ".env": b"unchanged", "hud/index.html": b"classic"}
        self.old.update({name: ("installed " + name).encode() for name in VAULT_MODULES})
        self.new = {key: ("new " + key).encode() for key in phone.SUPPORTED}
        for root, data in ((self.server, self.old), (self.source, self.new)):
            for key, contents in data.items():
                file = root / key
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(contents)
        for key in phone.EXTRA:
            part = self.source.parent / key
            part.parent.mkdir(parents=True, exist_ok=True)
            part.write_bytes((ROOT / key).read_bytes())
        # Replace only the installer fixture's allowlist. Production has no test override.
        known = {name: values.copy() for name, values in phone.SUPPORTED.items()}
        for name, contents in self.old.items():
            if name in known:
                known[name].add(hashlib.sha256(contents).hexdigest())
        self.enterContext(patch.object(phone, "SUPPORTED", known))
        self.enterContext(patch.object(phone, "__file__", str(self.source.parent / "install/pair_phone.py")))
        self.enterContext(patch.object(phone.sys, "platform", "darwin"))
        self.enterContext(patch.object(os, "geteuid", return_value=501, create=True))
        self.enterContext(patch.object(phone.Path, "home", return_value=self.home))
        self.status = self.enterContext(patch.object(phone, "probe", return_value=False))
        self.qr = self.enterContext(patch.object(phone, "ensure_qr"))
        self.restart = self.enterContext(patch.object(phone, "restart"))

    def test_hermes_bundle_upgrade_preserves_custom_files_and_rolls_back(self):
        # Recreate an actual older checkout plus an independently installed Hermes profile.
        self.status.return_value = True
        profile = self.home / ".hermes/profiles/monosapiens"
        for key in [*phone.EXTRA, phone.HOOK]:
            old = subprocess.run(["git","show","a38b2d7:"+key], cwd=ROOT,capture_output=True)
            if old.returncode and not key.endswith("/room_sync.py"):
                self.skipTest("Reference checkout unavailable")
            if old.returncode:
                continue
            dest = profile/key[8:] if key.startswith("profile/") else self.server/key[7:]
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(old.stdout)
        original = profile/"plugins/monosapiens/filer.py"
        previous = original.read_bytes()
        (self.source/"entities.py").write_bytes((ROOT/"server/entities.py").read_bytes())
        # This checkout's original hook now qualifies for a managed upgrade.
        (self.source.parent/phone.HOOK).write_bytes((ROOT/phone.HOOK).read_bytes())
        (profile/"SOUL.md").write_bytes(b"personal voice")
        original.write_bytes(b"local code")
        with self.assertRaisesRegex(phone.UpdateError,"unsupported"):
            phone.main("--install")
        self.assertEqual(original.read_bytes(),b"local code")
        original.write_bytes(previous)
        self.restart.side_effect = [phone.UpdateError("restart failed"),None,None]
        with self.assertRaisesRegex(phone.UpdateError,"previous files"):
            phone.main("--install")
        self.assertEqual(original.read_bytes(),previous)
        self.assertFalse((self.server/"room_sync.py").exists())
        self.assertEqual(phone.main("--install"),0)
        self.assertEqual(phone.main("--check"),0)
        self.assertEqual((profile/"SOUL.md").read_bytes(),b"personal voice")
        for key in phone.EXTRA:
            if key=="profile/SOUL.md":
                continue
            dest = profile/key[8:] if key.startswith("profile/") else self.server/key[7:]
            self.assertEqual(dest.read_bytes(),(ROOT/key).read_bytes())

    def test_update_and_repeat(self):
        self.assertEqual(phone.main("--check"), 3)
        self.assertFalse((self.base / "cockpit-versions").exists())
        self.qr.assert_not_called()
        with patch("builtins.input", return_value="n"):
            self.assertEqual(phone.main("--interactive"), 2)
        self.restart.assert_not_called()
        self.assertEqual(phone.main("--install"), 0)
        for name, data in {**self.old, **self.new}.items():
            self.assertEqual((self.server / name).read_bytes(), data)
        backup, = (self.base / "cockpit-versions").glob("before-phone-*")
        self.assertEqual((backup / phone.PAGE).read_bytes(), self.old[phone.PAGE])
        self.assertFalse((backup / ".env").exists())
        self.status.return_value = True
        self.assertEqual(phone.main("--check"), 0)
        self.assertEqual(phone.main("--install"), 0)
        self.qr.assert_called_once_with(self.base)
        self.restart.assert_called_once_with(True)

    def test_voice_upgrade_from_38a0490_and_repeat(self):
        self.check_voice_upgrade("38a0490", SERVICE_UPDATE | {"requirements.txt"}, has_pairing=False)

    def test_voice_upgrade_from_58296d6_and_repeat(self):
        self.check_voice_upgrade("58296d6", SERVICE_UPDATE | {"mac_pairing.py"})

    def test_voice_upgrade_from_551351b_and_repeat(self):
        self.check_voice_upgrade("551351b", SERVICE_UPDATE | {"mac_pairing.py"})

    def test_voice_upgrade_from_2777b40_and_repeat(self):
        self.check_voice_upgrade("2777b40", SERVICE_UPDATE | {"mac_pairing.py"})

    def test_voice_upgrade_from_fe11a2c_and_repeat(self):
        self.check_voice_upgrade("fe11a2c", SERVICE_UPDATE, has_actions=True)

    def test_voice_upgrade_from_fcf1179_and_repeat(self):
        self.check_voice_upgrade("fcf1179", SERVICE_UPDATE, has_actions=True)

    def test_voice_upgrade_from_bf00f7c_and_repeat(self):
        self.check_voice_upgrade("bf00f7c", SERVICE_UPDATE, has_actions=True)

    def test_dashboard_upgrade_from_27181af_and_repeat(self):
        self.check_voice_upgrade("27181af", {phone.PAGE}, has_actions=True)

    def test_voice_upgrade_from_58e9588_and_repeat(self):
        self.check_voice_upgrade("58e9588", SERVICE_UPDATE, has_actions=True)

    def test_service_upgrade_from_c9252df_and_repeat(self):
        self.check_voice_upgrade("c9252df", SERVICE_UPDATE, has_actions=True)

    def test_dashboard_upgrade_from_c3aa67a_and_repeat(self):
        self.check_voice_upgrade("c3aa67a", {phone.PAGE}, has_actions=True)

    def test_voice_upgrade_from_7406ba6_and_repeat(self):
        self.check_voice_upgrade("7406ba6", {"server.py", phone.PAGE}, has_actions=True)

    def test_phone_upgrade_from_last_beta(self):
        self.check_atrium_upgrade("603c2fa")

    def test_atrium_upgrades_unmodified_5d7c424_without_dashboard_history(self):
        self.check_atrium_upgrade("5d7c424")

    def check_atrium_upgrade(self, revision):
        if subprocess.run(["git", "rev-parse", "--verify", revision+"^{commit}"], cwd=ROOT, capture_output=True).returncode:
            self.skipTest("Full Git history unavailable")
        self.status.return_value = True
        for name in phone.SUPPORTED:
            old = subprocess.check_output(["git", "cat-file", "blob", f"{revision}:server/{name}"], cwd=ROOT)
            (self.server / name).write_bytes(old)
            (self.source / name).write_bytes((ROOT / "server" / name).read_bytes())
        page = self.server / phone.PAGE
        original = page.read_bytes()
        page.write_bytes(original + b"<!-- local change -->")
        with self.assertRaises(phone.UpdateError):
            phone.changes(self.base, self.source)
        page.write_bytes(original)
        self.assertEqual(phone.main("--check"), 3)
        with patch("builtins.input", return_value="yes"):
            self.assertEqual(phone.main("--voice"), 0)
        self.assertEqual(phone.main("--check"), 0)
        self.restart.assert_called_once_with(True)
        for name in phone.SUPPORTED:
            self.assertEqual((self.server / name).read_bytes(), (self.source / name).read_bytes())
        backup, = (self.base / "cockpit-versions").glob("before-phone-*")
        self.assertEqual((backup / phone.PAGE).read_bytes(), original)
        self.assertEqual((self.server / ".env").read_bytes(), self.old[".env"])

    def test_shipped_payload_upgrades_7406ba6_and_repairs_missing_lane(self):
        if subprocess.run(["git", "rev-parse", "--verify", "7406ba6^{commit}"], cwd=ROOT, capture_output=True).returncode:
            self.skipTest("Full Git history unavailable")
        self.status.return_value = True
        for name in phone.SUPPORTED:
            if name != phone.LANE:
                released = subprocess.check_output(["git", "cat-file", "blob", f"7406ba6:server/{name}"], cwd=ROOT)
                (self.server / name).write_bytes(released)
            (self.source / name).write_bytes((ROOT / "server" / name).read_bytes())
        self.assertEqual(phone.main("--check"), 3)
        self.assertEqual(phone.main("--install"), 0)
        for name in phone.SUPPORTED:
            self.assertEqual((self.server / name).read_bytes(), (self.source / name).read_bytes())
        self.assertEqual(phone.main("--check"), 0)
        (self.server / phone.LANE).unlink()
        self.assertEqual(phone.main("--check"), 3)
        self.assertEqual(phone.main("--install"), 0)
        self.assertEqual((self.server / phone.LANE).read_bytes(), (self.source / phone.LANE).read_bytes())
        self.assertEqual(phone.main("--check"), 0)
        self.restart.assert_called_once_with(True)

    def test_incomplete_lane_package_preserves_previous_dashboard(self):
        (self.source / phone.LANE).unlink()
        with self.assertRaisesRegex(phone.UpdateError, "incomplete"):
            phone.main("--install")
        self.assertEqual((self.server / phone.PAGE).read_bytes(), self.old[phone.PAGE])
        self.assertFalse((self.base / "cockpit-versions").exists())
        self.restart.assert_not_called()

    def test_voice_upgrade_from_573e679_and_repeat(self):
        self.check_voice_upgrade("573e679", {"server.py", phone.PAGE}, has_actions=True)

    def test_voice_upgrade_from_08bb317_and_repeat(self):
        self.check_voice_upgrade("08bb317", {"server.py", phone.PAGE}, has_actions=True)

    def test_voice_upgrade_from_fb33351_and_repeat(self):
        self.check_voice_upgrade("fb33351", {"server.py", phone.PAGE}, has_actions=True)

    def test_voice_upgrade_from_4fa7e0d_and_repeat(self):
        self.check_voice_upgrade("4fa7e0d", {"server.py", phone.PAGE}, has_actions=True)

    def test_dashboard_upgrade_from_bc8d0be_and_repeat(self):
        self.check_voice_upgrade("bc8d0be", {phone.PAGE}, has_actions=True)

    def check_voice_upgrade(self, revision, changed, has_actions=False, has_pairing=True):
        self.status.return_value = has_pairing
        if subprocess.run(["git", "rev-parse", "--verify", revision + "^{commit}"], cwd=ROOT, capture_output=True).returncode:
            self.skipTest("Full Git history unavailable")
        released = {}
        for name in phone.SUPPORTED:
            if name == phone.LANE:  # Introduced after all these releases.
                continue
            if (name == "mac_actions.py" and not has_actions) or (name == "mac_pairing.py" and not has_pairing):
                continue
            result = subprocess.run(["git", "cat-file", "blob", f"{revision}:server/{name}"],
                                    cwd=ROOT, capture_output=True, check=True)
            released[name] = result.stdout
            (self.server / name).write_bytes(result.stdout)
            if name not in changed:
                (self.source / name).write_bytes(result.stdout)

        self.assertEqual(phone.main("--check"), 3)
        with patch("builtins.input", return_value="n"):
            self.assertEqual(phone.main("--voice"), 2)
        self.restart.assert_not_called()
        self.assertFalse((self.base / "cockpit-versions").exists())
        with patch("builtins.input", return_value="yes") as confirmation:
            self.assertEqual(phone.main("--voice"), 0)
            self.status.return_value = True
            self.assertEqual(phone.main("--voice"), 0)
            confirmation.assert_called_once()
        if changed == {phone.PAGE}:
            self.restart.assert_not_called()
        else:
            self.restart.assert_called_once_with(True)
        self.qr.assert_called_once_with(self.base)
        self.assertEqual(phone.main("--check"), 0)

        backup, = (self.base / "cockpit-versions").glob("before-phone-*")
        for name in changed:
            self.assertEqual((backup / name).read_bytes(), released[name])
            self.assertEqual((self.server / name).read_bytes(), self.new[name])
        for name in self.new.keys() - released.keys():
            self.assertFalse((backup / name).exists())
            self.assertEqual((self.server / name).read_bytes(), self.new[name])
        for name in released.keys() - changed:
            self.assertFalse((backup / name).exists())
            self.assertEqual((self.server / name).read_bytes(), released[name])
        self.assertEqual((self.server / ".env").read_bytes(), self.old[".env"])

    def test_missing_action_module_is_repaired_and_reloaded_once(self):
        self.status.return_value = True
        for name, content in self.new.items():
            if name != "mac_actions.py":
                (self.server / name).write_bytes(content)
        self.assertEqual(phone.main("--install"), 0)
        self.assertEqual(phone.main("--check"), 0)
        self.restart.assert_called_once_with(True)

    def test_missing_vault_modules_stop_before_update(self):
        for name in VAULT_MODULES:
            for root, contents, message in [(self.server, self.old, "left untouched"),
                                             (self.source, self.new, "incomplete")]:
                with self.subTest(name=name, root=root):
                    (root / name).unlink()
                    with self.assertRaisesRegex(phone.UpdateError, message):
                        phone.main("--install")
                    (root / name).write_bytes(contents[name])
        self.assertFalse((self.base / "cockpit-versions").exists())
        self.qr.assert_not_called()
        self.restart.assert_not_called()

    def test_incomplete_action_payload_leaves_installation_untouched(self):
        (self.source / "mac_actions.py").unlink()
        with self.assertRaisesRegex(phone.UpdateError, "incomplete"):
            phone.main("--install")
        self.assertFalse((self.server / "mac_actions.py").exists())
        self.assertFalse((self.base / "cockpit-versions").exists())
        self.qr.assert_not_called()
        self.restart.assert_not_called()

    def test_dashboard_managed_installation_and_receipt(self):
        old = b"managed by dashboard updater"
        (self.server / phone.PAGE).write_bytes(old)
        history = self.base / "cockpit-versions"
        history.mkdir()
        phone.record_page(history, self.old[phone.PAGE], old)
        self.assertEqual(phone.main("--install"), 0)
        current = hashlib.sha256(self.new[phone.PAGE]).hexdigest()
        self.assertEqual((history / f"{current}.previous").read_text().strip(), hashlib.sha256(old).hexdigest())
        self.assertEqual((history / f"{current}.html").read_bytes(), self.new[phone.PAGE])

    def test_tampered_dashboard_history(self):
        history = self.base / "cockpit-versions"
        history.mkdir()
        expected = hashlib.sha256(self.new[phone.PAGE]).hexdigest()
        (history / f"{expected}.html").write_bytes(b"unexpected")
        with self.assertRaisesRegex(phone.UpdateError, "different update history"):
            phone.main("--install")
        self.assertEqual((self.server / phone.PAGE).read_bytes(), self.old[phone.PAGE])
        self.restart.assert_not_called()

    def test_original_mac_without_cockpit(self):
        (self.server / phone.PAGE).unlink()
        (self.server / "hud/cockpit").rmdir()
        self.assertEqual(phone.main("--install"), 0)
        self.assertEqual((self.server / phone.PAGE).read_bytes(), self.new[phone.PAGE])
        self.assertEqual((self.server / phone.LANE).read_bytes(), self.new[phone.LANE])

    def test_guidance_hook_update_repeat_and_recovery(self):
        old = subprocess.run(["git", "show", "08bb317:" + phone.HOOK], cwd=ROOT, capture_output=True)
        if old.returncode:
            self.skipTest("Full Git history unavailable")
        target = self.home / ".hermes/profiles/monosapiens/plugins/monosapiens/__init__.py"
        target.parent.mkdir(parents=True)
        target.write_bytes(old.stdout)
        new = (ROOT / phone.HOOK).read_bytes()
        lf = new.replace(b"\r\n", b"\n")
        self.assertEqual({hashlib.sha256(payload).hexdigest() for payload in (lf, lf.replace(b"\n", b"\r\n"))},
                         phone.NEW_HOOKS)
        packaged = self.source.parent / phone.HOOK
        packaged.parent.mkdir(parents=True, exist_ok=True)
        packaged.write_bytes(b"changed")
        with self.assertRaisesRegex(phone.UpdateError, "filing hook"):
            phone.main("--install")
        packaged.write_bytes(new)
        self.restart.side_effect = [phone.UpdateError("restart failed"), None, None]
        with self.assertRaisesRegex(phone.UpdateError, "previous files"):
            phone.main("--install")
        self.assertEqual(target.read_bytes(), old.stdout)
        self.assertEqual(phone.main("--install"), 0)
        self.assertEqual(target.read_bytes(), new)
        self.status.return_value = True
        self.assertEqual(phone.main("--check"), 0)
        target.write_bytes(b"local custom hook")
        self.assertEqual(phone.main("--check"), 0)
        self.assertEqual(target.read_bytes(), b"local custom hook")

    def test_failed_restart_rolls_back(self):
        self.restart.side_effect = [phone.UpdateError("restart failed"), None]
        with self.assertRaisesRegex(phone.UpdateError, "previous files"):
            phone.main("--install")
        for name, data in self.old.items():
            self.assertEqual((self.server / name).read_bytes(), data)
        self.assertFalse((self.server / "mac_pairing.py").exists())
        self.assertFalse((self.server / "mac_actions.py").exists())
        self.assertFalse((self.server / phone.LANE).exists())
        self.assertEqual([c.args[0] for c in self.restart.call_args_list], [True, False])

    def test_changed_or_unknown_files_left_alone(self):
        for name in self.new:
            file = self.server / name
            file.write_bytes(b"local edits")
            with self.assertRaisesRegex(phone.UpdateError, "left untouched"):
                phone.main("--install")
            self.assertEqual(file.read_bytes(), b"local edits")
            if name in self.old:
                file.write_bytes(self.old[name])
            else:
                file.unlink()
        self.qr.assert_not_called()
        self.restart.assert_not_called()

    def test_concurrent_edit_after_preflight(self):
        editor = self.server / phone.PAGE
        self.qr.side_effect = lambda _: editor.write_bytes(b"concurrent")
        with self.assertRaises(phone.UpdateError):
            phone.main("--install")
        self.assertEqual(editor.read_bytes(), b"concurrent")
        self.assertEqual((self.server / "server.py").read_bytes(), self.old["server.py"])
        self.assertFalse((self.server / "mac_pairing.py").exists())
        self.assertFalse((self.server / "mac_actions.py").exists())
        self.assertFalse((self.server / phone.LANE).exists())
        self.restart.assert_not_called()

    def test_no_writes_on_missing_dependency_or_offline(self):
        self.status.side_effect = phone.UpdateError("offline")
        with self.assertRaisesRegex(phone.UpdateError, "offline"):
            phone.main("--install")
        self.qr.assert_not_called()
        self.status.side_effect = None
        self.qr.side_effect = phone.UpdateError("package unavailable")
        with self.assertRaisesRegex(phone.UpdateError, "package unavailable"):
            phone.main("--install")
        self.assertFalse((self.base / "cockpit-versions/busy").exists())
        for name, data in self.old.items():
            self.assertEqual((self.server / name).read_bytes(), data)
        self.restart.assert_not_called()


class MacEntry(unittest.TestCase):
    def test_loopback_only(self):
        with patch.object(phone.http.client, "HTTPConnection") as connect:
            client = connect.return_value
            result = client.getresponse.return_value
            result.status = 401
            result.getheader.return_value = "desktop"
            self.assertTrue(phone.probe())
            connect.assert_called_once_with("127.0.0.1", 8765, timeout=4)
            client.request.assert_called_once_with("GET", "/api/life", headers={"Host": "localhost:8765"})
            result.getheader.return_value = None
            self.assertFalse(phone.probe())
            for status in (200, 302, 500):
                result.status = status
                with self.assertRaises(phone.UpdateError):
                    phone.probe()

    def test_supported_commits_if_available(self):
        for name, revision in [("server.py", "c5a29ca"), ("requirements.txt", "c5a29ca"),
                               *((name, ref) for ref in ["38a0490", "6adccb5", "c5a29ca", "fe11a2c", "fcf1179",
                                                         "58e9588", "27181af", "bf00f7c", "c9252df", "7406ba6"]
                                 for name in SERVICE_UPDATE),
                               *((name, ref) for ref in ["58296d6", "551351b", "2777b40"]
                                 for name in phone.SUPPORTED.keys() - {"mac_actions.py", phone.LANE})]:
            result = subprocess.run(["git", "show", f"{revision}:server/{name}"], cwd=ROOT, capture_output=True)
            if result.returncode:
                self.skipTest("Full Git history unavailable")
            self.assertIn(hashlib.sha256(result.stdout).hexdigest(), phone.SUPPORTED[name])

    def test_archive_installer_covers_exact_update_inputs(self):
        script = (ROOT / "Update Monosapiens.command").read_text(encoding="utf8")
        files = script.split("files=(", 1)[1].split(")", 1)[0].split()
        self.assertCountEqual(files, ["install/pair_phone.py", phone.HOOK, *phone.EXTRA] + ["server/" + key for key in phone.SUPPORTED])
        self.assertTrue(VAULT_MODULES <= phone.SUPPORTED.keys())
        self.assertTrue(all(None not in phone.SUPPORTED[name] for name in VAULT_MODULES))
        pin = (ROOT / "app/update.sha256").read_text(encoding="utf8")
        expected = "".join(f"{hashlib.sha256((ROOT / file).read_bytes()).hexdigest()}  {file}\n" for file in files)
        self.assertEqual(pin, expected, "Refresh app/update.sha256 after changing any update input")
        self.assertEqual((ROOT / "app/dashboard.sha256").read_text().strip(),
                         hashlib.sha256((ROOT / "server" / phone.PAGE).read_bytes()).hexdigest())
        self.assertEqual((ROOT / "app/memory-lane.sha256").read_text().strip(),
                         hashlib.sha256((ROOT / "server" / phone.LANE).read_bytes()).hexdigest())

    def test_voice_launcher_shares_checks_and_skips_pairing(self):
        voice = (ROOT / "app/Update Voice.command").read_text(encoding="utf8")
        shared = (ROOT / "app/Pair a Phone.command").read_text(encoding="utf8")
        self.assertIn('launcher="app/Pair a Phone.command"', voice)
        self.assertIn('git hash-object --no-filters -- "$launcher"', voice)
        update = voice.index('/bin/bash "$launcher" --voice')
        self.assertGreater(voice.index("open 'http://localhost:8765/hud/cockpit/'"), update)
        self.assertNotIn("open=devices", voice)
        self.assertNotIn("#code", voice)
        checked = shared.split("for file in ", 1)[1].split("; do", 1)[0].split()
        self.assertEqual(set(checked), {"install/pair_phone.py", phone.HOOK, *phone.EXTRA} | {"server/" + key for key in phone.SUPPORTED})
        self.assertIn('exec "$python" -I -B -X utf8 install/pair_phone.py --voice', shared)
        self.assertLess(shared.index('git hash-object --no-filters -- "$file"'), shared.index("--voice"))

    def test_packaged_and_checkout_paths(self):
        self.assertIn("qrcode==8.2", (ROOT / "server/requirements.txt").read_text(encoding="utf8"))
        for launcher in ("app/Pair a Phone.command", "app/MonosapiensSetup.swift"):
            text = (ROOT / launcher).read_text(encoding="utf8")
            self.assertIn("install/pair_phone.py", text)
            self.assertIn("http://localhost:8765/hud/cockpit/?open=devices", text)
            self.assertNotIn("open=devices#code", text)


if __name__ == "__main__":
    unittest.main()
