"""Old flat vaults (structure 1) move into pillars/ + library/ + .system/ without losing anything."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "profile" / "scripts"))
import ms_migrate_vault as mv  # noqa: E402


def old_vault(root: Path) -> Path:
    v = root / "monosapiens"
    files = {
        "vault.yaml": "structure: 1\nname: monosapiens\n",
        "Home.md": "# Monosapiens vault\n\nOne folder per pillar. Open this folder in Obsidian to browse it.\n",
        "index.md": "# Index\n", "SCHEMA.md": "# Schema\n", "log.md": "# Log\n", "attention.md": "# Attention\n",
        "00-core/tasks.md": "# Tasks\n",
        "02-identity/README.md": "---\nwhy: x\n---\n", "02-identity/_overview.md": "see [[02-identity/_overview|Identity]]\n",
        "05-people/README.md": "---\n---\n", "05-people/people/_template.md": "---\ntype: person\n---\n",
        "05-people/people/ben.md": "---\ntype: person\nname: Ben\n---\n",
        "goals/_template.md": "---\ntype: goal\n---\n", "goals/buy-a-house.md": "---\ntype: goal\n---\n[[10-finance/_overview]]\n",
        "credentials/_template.md": "---\n---\n",
        "raw/chat/2026-12-10.md": "I said [[02-identity/_overview]] literally\n",
        "journal/2026-12-10.md": "ok\n",
    }
    for rel, text in files.items():
        (v / rel).parent.mkdir(parents=True, exist_ok=True)
        (v / rel).write_text(text)
    return v


def test_migrates_moves_relinks_and_backs_up(tmp_path):
    v = old_vault(tmp_path)
    r = mv.migrate(v)
    assert r["migrated"] and Path(r["backup"], "vault.yaml").exists()
    top = sorted(p.name for p in v.iterdir())
    assert top == [".system", "Home.md", "journal", "library", "pillars", "raw"]
    assert "structure: 2" in (v / ".system/vault.yaml").read_text()
    for f in ("index.md", "SCHEMA.md", "log.md", "attention.md"):
        assert (v / ".system" / f).exists()
    assert (v / "pillars/00-core/tasks.md").exists() and (v / "pillars/05-people/README.md").exists()
    assert (v / "library/people/ben.md").exists() and (v / "library/goals/buy-a-house.md").exists()
    assert (v / ".system/templates/people.md").exists() and (v / ".system/templates/credentials.md").exists()
    assert not (v / "library/credentials").exists()          # empty type folders are not recreated
    assert "[[pillars/10-finance/_overview]]" in (v / "library/goals/buy-a-house.md").read_text()
    assert "[[pillars/02-identity/_overview|Identity]]" in (v / "pillars/02-identity/_overview.md").read_text()
    assert "[[02-identity/_overview]]" in (v / "raw/chat/2026-12-10.md").read_text()   # raw is never edited
    assert "**library/**" in (v / "Home.md").read_text()


def test_running_twice_changes_nothing(tmp_path):
    v = old_vault(tmp_path)
    mv.migrate(v, backup=False)
    before = sorted(str(p.relative_to(v)) for p in v.rglob("*"))
    assert mv.migrate(v)["migrated"] is False
    assert sorted(str(p.relative_to(v)) for p in v.rglob("*")) == before


def test_shipped_template_is_already_tidy():
    t = Path(__file__).resolve().parents[2] / "profile" / "vault-template"
    assert (t / ".system/vault.yaml").exists() and not mv.needs(t)
    assert {p.name for p in t.iterdir() if not p.name.startswith(".")} == {"Home.md", "pillars", "library", "journal", "inbox", "raw"}
