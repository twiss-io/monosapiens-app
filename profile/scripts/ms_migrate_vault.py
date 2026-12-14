"""Move a vault from the old flat layout (structure 1) to the tidy one (structure 2). Safe to run again.

structure 1: 00-core … 12-legacy, one folder per entry type, and the system files all at the root.
structure 2:
  Home.md
  pillars/   00-core, 01-faith … 12-legacy (overview, card, questions, notes)
  library/   every entry, one folder per type (people, orgs, goals …), made when the first entry lands
  journal/  inbox/  raw/
  .system/   vault.yaml, SCHEMA.md, index.md, log.md, attention.md, templates/<type>.md, ledgers

Nothing is deleted: files are moved, a backup of the whole vault is made first, and links that named a pillar
folder ([[02-identity/_overview]]) are pointed at the new place. raw/ is never edited.

  python3 ms_migrate_vault.py [vault] [--no-backup]
"""
from __future__ import annotations

import os
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path

PILLAR = re.compile(r"^\d{2}-[a-z0-9-]+$")
SYSTEM_FILES = ("vault.yaml", "SCHEMA.md", "index.md", "log.md", "attention.md")
# entry-type folders of structure 1 (schema.json `folder` without the library/ prefix)
TYPE_DIRS = ("orgs", "roles", "values", "assessments", "history", "goals", "opportunities", "habits", "events",
             "time", "metrics", "health", "skills", "credentials", "resources", "content", "money")
LINK = re.compile(r"\[\[(\d{2}-[a-z0-9-]+/)")


def needs(vault: Path) -> bool:
    return (vault / "vault.yaml").exists() and not (vault / ".system" / "vault.yaml").exists()


def _move(src: Path, dst: Path) -> None:
    """Move a file, or merge a folder into one that may already exist. Never overwrites: a clash keeps both."""
    if src.is_dir():
        dst.mkdir(parents=True, exist_ok=True)
        for child in sorted(src.iterdir()):
            _move(child, dst / child.name)
        if not any(src.iterdir()):
            src.rmdir()
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    n, target = 2, dst
    while target.exists():
        target, n = dst.with_name(f"{dst.stem}-{n}{dst.suffix}"), n + 1
    shutil.move(str(src), str(target))


def _type_dir(src: Path, vault: Path, name: str) -> None:
    """A structure-1 type folder: its template goes to .system/templates, its entries to library/<name>."""
    for child in sorted(src.iterdir()):
        if child.name == "_template.md":
            _move(child, vault / ".system" / "templates" / f"{name}.md")
        elif child.name == ".DS_Store":
            child.unlink()
        else:
            _move(child, vault / "library" / name / child.name)
    if not any(src.iterdir()):
        src.rmdir()


def migrate(vault: str | Path, backup: bool = True) -> dict:
    vault = Path(vault).expanduser()
    if not needs(vault):
        return {"ok": True, "migrated": False, "vault": str(vault)}
    saved = None
    if backup:
        saved = vault.parent / f"{vault.name}-backup-{datetime.now():%Y-%m-%d-%H%M%S}"
        shutil.copytree(vault, saved, symlinks=True)
    for d in (".system/templates", "pillars", "library"):
        (vault / d).mkdir(parents=True, exist_ok=True)

    # people cards lived inside the People pillar; they are entries like any other
    people = vault / "05-people" / "people"
    if people.is_dir():
        _type_dir(people, vault, "people")
    for d in sorted(vault.iterdir()):
        if d.is_dir() and PILLAR.match(d.name):
            _move(d, vault / "pillars" / d.name)
    for name in TYPE_DIRS:
        if (vault / name).is_dir():
            _type_dir(vault / name, vault, name)
    for name in SYSTEM_FILES:
        if (vault / name).exists():
            _move(vault / name, vault / ".system" / name)

    home, stock = vault / "Home.md", Path(__file__).resolve().parents[1] / "vault-template" / "Home.md"
    if home.exists() and stock.exists() and "One folder per pillar." in home.read_text(encoding="utf-8"):
        home.write_text(stock.read_text(encoding="utf-8"), encoding="utf-8")   # the stock page, never one they wrote

    y = vault / ".system" / "vault.yaml"
    y.write_text(re.sub(r"(?m)^structure:.*$", "structure: 2", y.read_text(encoding="utf-8")), encoding="utf-8")

    relinked = 0
    for f in vault.rglob("*.md"):
        rel = f.relative_to(vault).parts
        if rel[0] in ("raw", ".git", ".trash") or rel[0].startswith(".cache"):
            continue
        text = f.read_text(encoding="utf-8")
        new = LINK.sub(r"[[pillars/\1", text)
        if new != text:
            f.write_text(new, encoding="utf-8")
            relinked += 1
    return {"ok": True, "migrated": True, "vault": str(vault), "backup": str(saved) if saved else None,
            "relinked": relinked}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    target = args[0] if args else os.environ.get("MONOSAPIENS_VAULT", str(Path.home() / "monosapiens"))
    r = migrate(target, backup="--no-backup" not in sys.argv)
    if r["migrated"]:
        print(f"Tidied the vault at {r['vault']} (backup: {r['backup']}).")
    else:
        print(f"Vault at {r['vault']} already uses the tidy layout; nothing changed.")
