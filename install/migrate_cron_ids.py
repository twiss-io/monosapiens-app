"""Give the Monosapiens cron jobs Hermes-format ids (12 lowercase hex). Older installs shipped readable ids such as
ms0calsync01, which Hermes's jobs API rejects ("Invalid job ID format"), so pause/resume/edit failed from the HUD.

    python3 install/migrate_cron_ids.py ~/.hermes/profiles/monosapiens/cron/jobs.json
Safe to run again: only the old ids are renamed; anything else is left alone. Writes atomically.
"""
import json
import os
import sys
import tempfile
from pathlib import Path

NEW_IDS = {"ms0calsync01": "ca1e5c000001", "ms0noticed01": "0b5e7ed00001", "ms0brief0001": "b71ef0000001", "ms0checkin01": "c7ec1a000001"}


def migrate(path) -> int:
    path = Path(path)
    if not path.is_file():
        return 0
    data = json.loads(path.read_text())
    jobs = data.get("jobs", []) if isinstance(data, dict) else data
    n = 0
    for j in jobs:
        if isinstance(j, dict) and j.get("id") in NEW_IDS:
            j["id"] = NEW_IDS[j["id"]]
            n += 1
    if n:
        fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".jobs-", suffix=".json")
        with os.fdopen(fd, "w") as fh:
            json.dump(data, fh, indent=2)
        os.replace(tmp, path)
    return n


if __name__ == "__main__":
    print(migrate(sys.argv[1] if len(sys.argv) > 1 else Path.home() / ".hermes/profiles/monosapiens/cron/jobs.json"))
