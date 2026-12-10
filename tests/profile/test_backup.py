"""The nightly vault backup script, against a throwaway vault and a local 'GitHub' remote."""
import json
import os
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "profile" / "scripts" / "ms_backup.py"


def run(vault, profile, *args):
    # the script reads prefs/state next to its own profile folder, so run a copy placed in a fake profile
    scripts = profile / "scripts"
    scripts.mkdir(parents=True, exist_ok=True)
    (scripts / "ms_backup.py").write_text(SCRIPT.read_text())
    env = {**os.environ, "MONOSAPIENS_VAULT": str(vault), "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}
    r = subprocess.run([sys.executable, str(scripts / "ms_backup.py"), *args], capture_output=True, text=True, env=env)
    return r.returncode, (json.loads(r.stdout.splitlines()[-1]) if r.stdout.strip() else None)


def git(vault, *a):
    return subprocess.run(["git", "-C", str(vault), *a], capture_output=True, text=True).stdout.strip()


def test_first_backup_starts_history_then_nothing_new(tmp_path):
    vault, profile = tmp_path / "vault", tmp_path / "profile"
    vault.mkdir(); (vault / "note.md").write_text("hello")
    code, out = run(vault, profile, "--now")
    assert code == 0 and out["ok"] and out["changed"]
    assert git(vault, "log", "--oneline").count("\n") == 0 and "Backup" in git(vault, "log", "-1", "--format=%s")
    code, out = run(vault, profile, "--now")
    assert out["changed"] is False and "Nothing new" in out["message"]
    assert json.loads((profile / "backup-state.json").read_text())["ok"]


def test_nightly_respects_off_and_push_goes_to_remote(tmp_path):
    vault, profile, remote = tmp_path / "vault", tmp_path / "profile", tmp_path / "remote.git"
    vault.mkdir(); (vault / "a.md").write_text("a")
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True)
    profile.mkdir()
    (profile / "monosapiens-prefs.json").write_text(json.dumps({"backup": {"auto": False, "push": True}}))
    code, out = run(vault, profile)                  # nightly run while backup is off: does nothing
    assert code == 0 and out is None and not (vault / ".git").exists()
    run(vault, profile, "--now")                     # make history, then add the remote
    subprocess.run(["git", "-C", str(vault), "remote", "add", "origin", str(remote)], check=True)
    (vault / "b.md").write_text("b")
    code, out = run(vault, profile, "--now")
    assert out["pushed"] is True and out["unpushed"] == 0
    assert "Backup" in subprocess.run(["git", "--git-dir", str(remote), "log", "-1", "--format=%s", "vault"],
                                      capture_output=True, text=True).stdout
