"""server/wiki.py: raw sources, the generated wiki pages, lint, and the preserved AI sections."""
import json
import shutil
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import entities as E  # noqa: E402
import wiki  # noqa: E402

D = date(2026, 12, 9)


@pytest.fixture
def vault(tmp_path):
    v = tmp_path / "vault"
    shutil.copytree(Path(__file__).resolve().parents[2] / "profile" / "vault-template", v)
    return v


@pytest.fixture
def thread(tmp_path):
    p = tmp_path / "thread.jsonl"
    rows = [{"ts": 1796800000.0, "via": "hud", "session": "s", "user": "I work at Acme now", "assistant": "Noted: Acme."},
            {"ts": 1796800100.0, "via": "telegram", "session": "t", "user": "pending", "assistant": "", "turn": "x"}]
    p.write_text("\n".join(json.dumps(r) for r in rows) + "\n")
    return p


def test_chat_goes_to_raw_once_and_answers_only(vault, thread):
    assert wiki.export_chat(vault, thread) and wiki.export_chat(vault, thread) == []
    files = list((vault / "raw" / "chat").glob("2*.md"))
    text = files[0].read_text()
    assert len(files) == 1 and text.count("I work at Acme now") == 1 and "pending" not in text and "HUD (typed)" in text


def test_sources_are_validated_and_cited(vault):
    E.upsert(vault, "org", "Acme", {"kind": "employer", "sources": ["raw/chat/2026-12-09.md"]}, source="you", today=D)
    assert 'sources: ["[[raw/chat/2026-12-09]]"]' in (vault / "library/orgs" / "acme.md").read_text()
    with pytest.raises(E.EntityError, match="sources must point"):
        E.upsert(vault, "org", "Beta", {"sources": ["https://example.com"]})


def test_run_builds_index_overviews_schema_and_attention_and_keeps_ai_sections(vault, thread):
    E.upsert(vault, "org", "Acme", {"kind": "employer", "sources": ["[[raw/chat/2026-12-09]]"]}, source="you", today=D)
    E.upsert(vault, "person", "Mei", {"circle": "family", "orgs": ["Acme"]}, source="ai", today=D)
    (vault / "pillars/07-career" / "story.md").write_text("Worked with [[ghost]] at [[acme]].\n")
    r = wiki.run(vault, thread, today=D)
    assert r["ok"] and {".system/index.md", ".system/SCHEMA.md", ".system/attention.md", "pillars/07-career/_overview.md"} <= set(r["changed"])
    index = (vault / ".system/index.md").read_text()
    assert "[[acme|Acme]] · employer" in index and "[[pillars/07-career/_overview|07 Professional & Career Architecture]]" in index
    ov = vault / "pillars/07-career" / "_overview.md"
    assert "[[mei|Mei]] · via Acme · unconfirmed" in ov.read_text()
    ov.write_text(wiki.KEEP.sub("<!-- ai:start -->\n- You work at [[acme]].\n<!-- ai:end -->", ov.read_text()))
    wiki.run(vault, thread, today=D)
    assert "- You work at [[acme]]." in ov.read_text()        # the nightly synthesis survives regeneration
    att = (vault / ".system/attention.md").read_text()
    assert "Guesses to confirm (1)" in att and "- Mei" in att and "[[ghost]] in pillars/07-career/story.md" in att
    assert "Entries without a source (1)" in att       # Mei: an AI guess citing nothing
    assert "## [" in (vault / ".system/log.md").read_text() and "] raw | chat transcript updated" in (vault / ".system/log.md").read_text()
    assert "## Entry types" in (vault / ".system/SCHEMA.md").read_text()
    assert wiki.run(vault, thread, today=D)["changed"] == []    # nothing new: nothing rewritten
