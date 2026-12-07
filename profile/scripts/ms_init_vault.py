"""Create the Monosapiens vault from the template if it does not exist. Never overwrites."""
import os
import shutil
from pathlib import Path

vault = Path(os.path.expanduser(os.environ.get("MONOSAPIENS_VAULT", "~/monosapiens")))
template = Path(__file__).resolve().parents[1] / "vault-template"
if (vault / "vault.yaml").exists():
    print(f"Vault already exists at {vault}; nothing changed.")
elif vault.exists() and any(vault.iterdir()):
    print(f"{vault} exists but is not a Monosapiens vault. Move it aside or set MONOSAPIENS_VAULT.")
else:
    shutil.copytree(template, vault, dirs_exist_ok=True)
    print(f"Created Monosapiens vault at {vault}.")
