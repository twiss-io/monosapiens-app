"""Create the Monosapiens vault from the template if it does not exist, or tidy an old one. Never overwrites."""
import os
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ms_migrate_vault  # noqa: E402

vault = Path(os.path.expanduser(os.environ.get("MONOSAPIENS_VAULT", "~/monosapiens")))
template = Path(__file__).resolve().parents[1] / "vault-template"
if ms_migrate_vault.needs(vault):
    r = ms_migrate_vault.migrate(vault)
    print(f"Tidied the vault at {vault} into pillars/ and library/ (backup: {r['backup']}).")
elif (vault / ".system" / "vault.yaml").exists():
    print(f"Vault already exists at {vault}; nothing changed.")
elif vault.exists() and any(p.name != ".DS_Store" for p in vault.iterdir()):
    print(f"{vault} exists but is not a Monosapiens vault. Move it aside or set MONOSAPIENS_VAULT.")
else:
    shutil.copytree(template, vault, dirs_exist_ok=True)
    print(f"Created Monosapiens vault at {vault}.")
