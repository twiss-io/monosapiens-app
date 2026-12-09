"""Every 15 minutes: keep the vault a wiki. Copy new chat into raw/chat/, regenerate index.md, SCHEMA.md and each
pillar's _overview.md, and lint into attention.md. No model calls; prints nothing unless something changed."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "plugins" / "monosapiens"))
import wiki  # noqa: E402

r = wiki.run(os.environ.get("MONOSAPIENS_VAULT", str(Path.home() / "monosapiens")))
if not r.get("ok"):
    sys.exit(r.get("error"))
if r["raw_days"] or r["changed"]:
    print(json.dumps(r))
