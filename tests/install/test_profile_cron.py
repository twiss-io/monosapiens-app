"""profile/cron/jobs.json: Hermes's jobs API only accepts 12 lowercase hex job ids (api_server._JOB_ID_RE)."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_cron_job_ids_are_hermes_format():
    jobs = json.loads((ROOT / "profile" / "cron" / "jobs.json").read_text())
    jobs = jobs.get("jobs", jobs) if isinstance(jobs, dict) else jobs
    assert jobs, "no jobs"
    for j in jobs:
        assert re.fullmatch(r"[a-f0-9]{12}", j["id"]), f"bad id {j['id']} for {j.get('name')}"


def test_installer_resumes_jobs_by_current_ids():
    sh = (ROOT / "install" / "install.sh").read_text()
    assert "ms0calsync01" not in sh and "ms0noticed01" not in sh


def test_migrate_renames_old_ids_once(tmp_path):
    import sys
    sys.path.insert(0, str(ROOT / "install"))
    import migrate_cron_ids as m
    f = tmp_path / "jobs.json"
    f.write_text(json.dumps({"jobs": [{"id": "ms0calsync01", "name": "ms-calendar-sync"}, {"id": "abcdef012345", "name": "mine"}]}))
    assert m.migrate(f) == 1
    ids = [j["id"] for j in json.loads(f.read_text())["jobs"]]
    assert ids == [m.NEW_IDS["ms0calsync01"], "abcdef012345"]
    assert m.migrate(f) == 0                     # idempotent
    assert m.migrate(tmp_path / "missing.json") == 0
