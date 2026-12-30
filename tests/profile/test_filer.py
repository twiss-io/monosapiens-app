"""The extractor's output handling and the filer's writing, on a throwaway vault (no model calls)."""
import json
import sys
from datetime import date
from pathlib import Path

import pytest

PLUGIN = Path(__file__).resolve().parents[2] / "profile" / "plugins" / "monosapiens"
sys.path.insert(0, str(PLUGIN))
import entities  # noqa: E402
import extract  # noqa: E402
import filer  # noqa: E402
import forget  # noqa: E402

SCHEMA = entities.load_schema()
D = date(2026, 12, 10)


@pytest.fixture
def vault(tmp_path):
    v = tmp_path / "vault"
    (v / "library" / "people").mkdir(parents=True)
    (v / "pillars/01-faith").mkdir(parents=True, exist_ok=True)
    (v / "pillars/03-health").mkdir(parents=True, exist_ok=True)
    (v / ".system").mkdir(parents=True, exist_ok=True)
    (v / "library" / "people" / "xavier.md").write_text("---\ntype: person\nname: Xavier\ncircle: inner\n---\n# Xavier\n")
    (v / "pillars/01-faith" / "onboarding.md").write_text(
        "---\ntype: onboarding\n---\n# Onboarding\n\n- Q: Do you practise a religion or faith? Which one?\n  A: \n"
        "  Example: Christianity\n  Creates: value (belief)\n- Q: What do you believe in that guides your hardest decisions?\n  A: \n")
    return v


def test_parse_keeps_known_types_and_domains_only():
    out = extract.parse({"entries": [{"type": "habit", "name": "Gym", "domains": ["health.movement", "nope.x"], "source": "you"},
                                     {"type": "spaceship", "name": "X", "domains": []}],
                         "notes": [{"text": "likes rain", "pillars": ["11", "99"]}], "questions": ["Which currency?"]}, SCHEMA)
    assert [e["name"] for e in out["entries"]] == ["Gym"] and out["entries"][0]["domains"] == ["health.movement"]
    assert out["notes"][0]["pillars"] == ["11"] and out["questions"] == ["Which currency?"] and len(out["dropped"]) == 1
    assert extract.parse("not json", SCHEMA)["entries"] == []


def test_predicted_pillars_follow_type_fields_domains_and_set_fields():
    e = {"type": "event", "name": "Badminton", "fields": {"duration_min": 120, "cost": 16}, "domains": ["health.movement"]}
    assert {"03", "04", "10"} <= extract.predicted_pillars(e, SCHEMA)
    goal = {"type": "goal", "name": "Buy a house", "fields": {}, "domains": ["finance.wealth", "lifestyle.home"]}
    assert {"10", "11"} <= extract.predicted_pillars(goal, SCHEMA)


def test_tool_schema_and_messages_come_from_the_schema():
    t = extract.tool_schema(SCHEMA)["function"]["parameters"]["properties"]["entries"]["items"]["properties"]
    assert set(t["type"]["enum"]) == set(SCHEMA["types"]) and "health.movement" in t["domains"]["items"]["enum"]
    m = extract.messages(SCHEMA, said="hi", asked="Q?", creates="habit", known=["person: Xavier"], today=D)
    assert "2026-12-10" in m[0]["content"] and "person: Xavier" in m[1]["content"] and "meant to create: habit" in m[1]["content"]


def test_apply_files_entries_people_first_notes_and_the_onboarding_answer(vault):
    ob = filer._onboarding_question(vault, "Filed. Next: do you practise a religion or faith? Which one?")
    assert ob and ob[1] == 0 and ob[3] == "value (belief)"
    result = {"entries": [
        {"type": "event", "name": "Badminton with Xavier", "fields": {"date": "2026-12-10", "with": ["Jake"], "duration_min": 120},
         "domains": ["health.movement"], "source": "you"},
        {"type": "person", "name": "Jake", "fields": {"circle": "friend"}, "domains": [], "source": "you"},
        {"type": "value", "name": "Christianity", "fields": {"kind": "belief"}, "domains": ["faith.values"], "source": "you"}],
        "notes": [{"text": "Xavier is moving to Melbourne", "pillars": ["05"], "people": ["Xavier"]},
                  {"text": "Prefers morning workouts", "pillars": ["03"], "people": []}],
        "questions": ["Which currency was the court?"]}
    out = filer.apply(vault, result, said="Christianity", today=D, onboarding=ob)
    names = [f["name"] for f in out["filed"]]
    assert names.index("Jake") < names.index("Badminton with Xavier")         # the link target is filed first
    ev = next(f for f in out["filed"] if f["type"] == "event")
    assert {"03", "04", "05"} <= set(ev["pillars"])
    assert "Melbourne" in (vault / "library/people/xavier.md").read_text()
    assert "Prefers morning workouts" in (vault / "pillars/03-health/notes.md").read_text()
    assert "  A: Christianity" in (vault / "pillars/01-faith/onboarding.md").read_text()
    assert out["questions"] == ["Which currency was the court?"]
    assert entities.Index(vault).problems == []


def test_apply_skips_forgotten_and_drops_a_refused_field(vault):
    forget.forget(vault, entities=[{"type": "person", "name": "Xavier"}])
    out = filer.apply(vault, {"entries": [
        {"type": "person", "name": "Xavier", "fields": {}, "domains": [], "source": "you"},
        {"type": "habit", "name": "Gym", "fields": {"status": "sometimes"}, "domains": ["health.movement"], "source": "you"}],
        "notes": [], "questions": []}, said="x", today=D)
    assert any("forgotten" in s for s in out["skipped"])
    assert [f["name"] for f in out["filed"]] == ["Gym"]                        # the bad enum was dropped, the habit kept


def test_last_filed_is_one_line_for_the_next_turn(vault, monkeypatch):
    monkeypatch.setattr(filer.life, "vault_path", lambda *a: vault)
    (vault / ".system/filer.json").write_text(json.dumps({"s1": {"at": __import__("time").time(),
        "filed": [{"type": "habit", "name": "Gym", "pillars": ["03"], "guess": True}], "notes": [], "answered": "",
        "questions": ["How often?"]}}))
    line = filer.last_filed("s1")
    assert line.startswith("[Filing]") and "habit Gym (03) [guess" in line and "How often?" in line
    assert filer.last_filed("s1") == ""                                       # handed over once


def test_links_to_things_filed_in_the_same_message_resolve_in_any_order(vault):
    out = filer.apply(vault, {"entries": [
        {"type": "event", "name": "Lunch with Ben", "fields": {"date": "2026-12-10", "with": ["Ben"]}, "domains": [], "source": "you"},
        {"type": "person", "name": "Ben", "fields": {"circle": "family", "orgs": ["DBS"]}, "domains": [], "source": "you"},
        {"type": "org", "name": "DBS", "fields": {"kind": "employer"}, "domains": [], "source": "you"},
        {"type": "habit", "name": "Run", "fields": {"with": ["Nobody Known"]}, "domains": ["health.movement"], "source": "you"}],
        "notes": [], "questions": []}, said="x", today=D)
    assert {f["name"] for f in out["filed"]} == {"Lunch with Ben", "Ben", "DBS", "Run"}     # the bad link was dropped, not the habit
    idx = entities.Index(vault)
    assert idx.problems == [] and "05" in [p["id"] for p in idx.context("Lunch with Ben")["pillars"]]


def test_voice_receipts_and_grounding(vault, monkeypatch):
    monkeypatch.setattr(filer.life,"vault_path",lambda:vault)
    for label in ["first","second"]:
        filer._enqueue(vault,"voice",{"questions":[label]})
    receipt=filer.last_filed("voice")
    assert "first" in receipt and "second" in receipt
    assert not filer.last_filed("voice")
    def ground(text,kind,**fields):
        result=extract.parse({"entries":[dict(type=kind,name="Item",fields=fields)]},SCHEMA)
        return filer._ground(result,text,D)["entries"][0]["fields"]
    assert not extract.parse({"entries":[dict(type="person",name="User")]},SCHEMA)["entries"]
    event=ground("I have a meeting on Friday.","event",date="2026-12-11",start="09:00",duration_min=60)
    assert "start" not in event and "duration_min" not in event
    assert event["status"]=="planned"
    ride=ground("Today I went cycling for 40 minutes.","event",status="planned")
    assert ride["status"]=="done" and ride["duration_min"]==40
    assert ground("My monthly rent is 2000 Singapore dollars.","money")["frequency"]=="monthly"


def test_fifo_and_promise_after_speech(vault, monkeypatch):
    monkeypatch.setattr(filer.life, "vault_path", lambda: vault)
    import threading
    calls=[]
    release=threading.Event()
    done=threading.Event()
    def slow(session,text,prompt):
        if text=="first":
            release.wait(3)
        calls.append(text)
        if text=="second":
            done.set()
    monkeypatch.setattr(filer,"run",slow)
    filer.start("serial","first")
    filer.start("serial","second")
    release.set()
    assert done.wait(4)
    assert calls==["first","second"]
    result=extract.parse({"entries":[dict(type="person",name="Rachel Lee",fields={"occupation":"","confirmed":"2026-12-30"}),
                                      dict(type="value",name="promise_to_send_slides")]},SCHEMA)
    filer._ground(result,"I met Rachel Lee today. I promise to send her my slides.",D)
    assert len(result["entries"])==1
    assert result["entries"][0]["fields"]=={"promise":"send my slides"}


def test_certificate_application_and_unverified_relationship(vault):
    transcript = "I earned a certificate in negotiation today. I want to apply it in my sales meeting on Friday."
    result=extract.parse({"entries":[dict(type="credential",name="Negotiation",fields={"kind":"certificate"})]},SCHEMA)
    filer.apply(vault,filer._ground(result,transcript,D),said=transcript,today=D)
    idx=entities.Index(vault)
    fields=idx.find("Negotiation","credential")["fields"]
    assert fields["apply"]=="I want to apply it in my sales meeting on Friday"
    assert not fields.get("takeaway")
    result=extract.parse({"entries":[dict(type="person",name="Rachel Lee",fields={"circle":"friend"}),
                      dict(type="event",name="Conference",fields={"date":D.isoformat(),"with":[{"name":"Rachel Lee"}]})]},SCHEMA)
    out=filer.apply(vault,filer._ground(result,"I met Rachel Lee at the conference today.",D),said="I met Rachel Lee at the conference today.",today=D)
    assert not out["skipped"]
    idx=entities.Index(vault)
    assert not idx.find("Rachel Lee","person")["fields"].get("circle")
    assert idx.find("Conference","event")["fields"]["with"]==["[[rachel-lee]]"]


def test_cockpit_metadata_and_drafts_never_enter_filing():
    text = ("[Voice turn. Synthetic state. Use tools only to change something or for detail not shown here.]\n\n"
            "[Your display name in Monosapiens is \"Sam\". Keep your usual role, abilities and approval rules.]\n\n"
            "[note: your previous spoken reply was cut off by the user after you said: \"Lunch\"]\nSwam today.")
    assert filer._user_text(text) == "Swam today."
    for turn in ["Act as my candid personal adviser. Draft a 90-day plan in the language of my request.",
                 "My thought. Do not invent facts, use tools, save records or schedule anything.",
                 "Don’t save this. I am changing jobs.", "Off the record, I changed my plan.", "/new"]:
        assert not filer._user_text(turn)


def test_interrupted_turn_notification_and_no_duplicate(vault, monkeypatch):
    import threading
    monkeypatch.setattr(filer.life, "vault_path", lambda: vault)
    filer._enqueue(vault,"s",{"pending":"old"})
    assert "interrupted" in filer.last_filed("s")
    assert not filer.last_filed("s")
    release = threading.Event()
    def model(*args,**kwargs):
        assert release.wait(5)
        return dict(entries=[],notes=[],questions=["Which week?"])
    monkeypatch.setattr(extract,"extract",model)
    filer.start("s","Private transcript")
    assert "Private transcript" not in filer._state(vault).read_text()
    assert "Still processing" in filer.last_filed("s")
    release.set()
    for _ in range(200):
        if "s" not in filer._PENDING:
            break
        threading.Event().wait(.01)
    assert "s" not in filer._PENDING
    line = filer.last_filed("s")
    assert "Which week?" in line and "interrupted" not in line
    assert not filer.last_filed("s")
