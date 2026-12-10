"""Nightly vault backup: commit every change in the vault to its git history, and copy it to the vault's
GitHub remote when that's switched on (Settings → Monosapiens → Backup). No model calls.

    ms_backup.py          the nightly job: does nothing when nightly backup is off
    ms_backup.py --now    "Back up now" in Settings: runs whatever the setting says

Settings come from monosapiens-prefs.json in the profile folder (written by the voice server).
Prints one JSON line when it made a backup; nothing when there was nothing new.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

PROFILE = Path(__file__).resolve().parents[1]
VAULT = Path(os.environ.get("MONOSAPIENS_VAULT", str(Path.home() / "monosapiens")))
STATE = PROFILE / "backup-state.json"


def prefs() -> dict:
    try:
        return json.loads((PROFILE / "monosapiens-prefs.json").read_text()).get("backup") or {}
    except (OSError, ValueError):
        return {}


def git(*args, timeout=60) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", str(VAULT), *args], capture_output=True, text=True, timeout=timeout)


def save(result: dict) -> dict:
    result["at"] = time.time()
    STATE.write_text(json.dumps(result))
    return result


def backup(push: bool) -> dict:
    if not VAULT.is_dir():
        return save({"ok": False, "message": f"No vault at {VAULT}."})
    if not (VAULT / ".git").exists():
        r = git("init", "-q", "-b", "vault")
        if r.returncode:
            return save({"ok": False, "message": "Couldn't start a history for the vault (git init failed)."})
    ident = [] if git("config", "user.email").stdout.strip() else ["-c", "user.name=Monosapiens", "-c", "user.email=monosapiens@localhost"]
    git("add", "-A")
    changed = bool(git("diff", "--cached", "--name-only").stdout.strip())
    if changed:
        r = subprocess.run(["git", "-C", str(VAULT), *ident, "commit", "-q", "-m", time.strftime("Backup %Y-%m-%d %H:%M")],
                           capture_output=True, text=True, timeout=60)
        if r.returncode:
            return save({"ok": False, "message": "The backup commit failed: " + (r.stderr or r.stdout).strip()[:200]})
    commit = git("rev-parse", "--short", "HEAD").stdout.strip()
    out = {"ok": True, "changed": changed, "commit": commit, "pushed": False,
           "message": "Backed up." if changed else "Nothing new since the last backup."}
    if push:
        remote = git("remote").stdout.split()
        if not remote:
            out["message"] += " Not copied to GitHub: the vault has no remote."
        else:
            branch = git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
            r = git("push", "-q", remote[0], f"HEAD:{branch}", timeout=120)
            out["pushed"] = r.returncode == 0
            ahead = git("rev-list", "--count", f"{remote[0]}/{branch}..HEAD").stdout.strip()
            out["message"] += " Copied to GitHub." if out["pushed"] else " Couldn't copy to GitHub: " + (r.stderr or "").strip()[:160]
            out["unpushed"] = int(ahead or 0) if ahead.isdigit() else None
    return save(out)


if __name__ == "__main__":
    p = prefs()
    now = "--now" in sys.argv
    if not now and not p.get("auto", True):
        sys.exit(0)
    res = backup(bool(p.get("push", False)))
    if now or res.get("changed") or not res.get("ok"):
        print(json.dumps(res))
    sys.exit(0 if res.get("ok") else 1)
