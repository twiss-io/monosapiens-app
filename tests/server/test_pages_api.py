"""server/pages_api.py routes, mounted on a bare app with a temporary vault."""
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
import pages_api  # noqa: E402
from swr import Stale  # noqa: E402


@pytest.fixture
def vault(tmp_path):
    (tmp_path / ".system").mkdir(exist_ok=True)
    (tmp_path / ".system/vault.yaml").write_text("name: test\n")
    (tmp_path / "pillars/00-core").mkdir(parents=True, exist_ok=True)
    (tmp_path / "pillars/00-core" / "tasks.md").write_text("# Tasks\n\n- [ ] Call bank #Finance\n")
    (tmp_path / "library" / "people").mkdir(parents=True)
    (tmp_path / "pillars/05-people").mkdir(parents=True)
    (tmp_path / "pillars/05-people" / "README.md").write_text("---\nwhy: x\nupdated: 2026-01-01\n---\n")
    return tmp_path


@pytest.fixture
def client(vault):
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault))
    return TestClient(app)


def test_people_room_round_trip(client, vault):
    import entities
    import extract
    path = "/api/vault/people"
    assert client.get("/api/vault/notes").json()["peopleProfiles"]
    sample = dict(title="Alex Tan", date="2026-12-01", text="KL dinner",
                  fields=dict(company="Northstar", introducedBy="Maya", occupation="Founder",
                              family="Brother", dreams="Open a school", recreation="Cycling",
                              promise="Send deck", promiseDue="2026-12-08", region="Singapore"))
    created = client.post(path, json={"room": sample}).json()
    pid = created["id"]
    profile = path + "/" + pid
    def read():
        return client.get(profile+"?view=room").json()["profile"]
    first = read()
    assert first["fields"]["occupation"] == "Founder"
    assert first["text"].strip() == "KL dinner"
    private = dict(money="Private goal", health="Private accommodation")
    assert client.put(profile, json={"privateTopics": private, "version": first["version"]}).status_code == 200
    assert client.put(profile, json={"room": sample, "version": first["version"]}).status_code == 409
    sample["fields"]["recreation"] = "Cycling and tennis"
    assert client.put(profile, json={"room": sample, "version": read()["version"]}).status_code == 200
    assert client.get(profile+"?view=private").json()["money"] == private["money"]
    assert "Private" not in client.get(path+"?view=room").text
    idx = entities.Index(vault)
    assert idx.people_search(["cycling", "Northstar"], "Maya")[0]["id"] == pid
    assert idx.people_search(["cyclist"], "Maya")[0]["id"] == pid
    assert not idx.people_search(["cycling"], "Ben")
    assert "Private" not in str(idx.context(pid, "person"))
    assert not idx.people_search(["Private"])
    fields = extract.parse({"entries": [{"type": "person", "name": "Ray", "fields": private}]}, idx.schema)
    assert fields["entries"][0]["fields"] == {}
    entities.upsert(vault, "person", pid, {"dreams": "Launch a school"})
    assert read()["fields"]["dreams"] == "Launch a school"
    assert client.post(path, json={"name": "Alex Tan"}).status_code == 200
    with pytest.raises(entities.EntityError):
        entities.upsert(vault, "person", "Alex Tan", {"dreams": "Wrong Alex"})
    assert read()["fields"]["dreams"] == "Launch a school"
    idx = entities.Index(vault)
    assert idx.find("Alex Tan", "person") is None
    assert idx.find(pid, "person")["id"] == pid
    sample["fields"].update(filedAway="yes", cadence="weekly")
    client.put(profile, json={"room": sample, "version": read()["version"]})
    assert not entities.Index(vault).people_search(["cycling"])
    assert read()["fields"]["filedAway"] == "yes"
    assert not any(r["id"] == pid for r in entities.Index(vault).measures()["people_overdue"])


def test_contact_book_and_hermes_edits_are_visible_in_room(client, vault):
    import entities
    import json
    path = "/api/vault/people"
    pid = client.post(path, json={"name": "Cora Lee"}).json()["id"]
    profile = path + "/" + pid
    entities.upsert(vault, "person", pid, {"favourite": "Laksa"})
    card = client.get(profile).json()
    assert json.loads(card["connection"])["dish"] == "Laksa"
    card["connection"] = json.dumps({"dish": "Sushi", "birthday": "05-15"})
    assert client.put(profile, json=card).status_code == 200
    fields = client.get(profile+"?view=room").json()["profile"]["fields"]
    assert fields["favourite"] == "Sushi"
    assert fields["birthday"] == "05-15"
    assert entities.Index(vault).people_search(["Sushi"])[0]["id"] == pid


def test_task_crud_via_api(client, vault):
    r = client.get("/api/vault/tasks").json()
    v, tid = r["version"], r["tasks"][0]["id"]
    r = client.patch(f"/api/vault/tasks/{tid}", json={"done": True, "version": v})
    assert r.status_code == 200 and "- [x] Call bank #Finance" in (vault / "pillars/00-core/tasks.md").read_text()
    r = client.post("/api/vault/tasks", json={"title": "Pay rent", "tags": ["Finance"], "version": r.json()["version"]})
    assert r.status_code == 200
    tasks = client.get("/api/vault/tasks").json()
    new = [t for t in tasks["tasks"] if t["text"] == "Pay rent"][0]
    r = client.delete(f"/api/vault/tasks/{new['id']}", params={"version": tasks["version"]})
    assert r.status_code == 200 and "Pay rent" not in (vault / "pillars/00-core/tasks.md").read_text()


def test_stale_version_gets_409_and_file_untouched(client, vault):
    v = client.get("/api/vault/tasks").json()["version"]
    (vault / "pillars/00-core/tasks.md").write_text("# Tasks\n\n- [ ] Agent wrote this one\n")
    r = client.post("/api/vault/tasks", json={"title": "Page edit", "version": v})
    assert r.status_code == 409 and r.json()["message"] == "Updated elsewhere; reloaded."
    assert "Page edit" not in (vault / "pillars/00-core/tasks.md").read_text()


def test_bad_input_is_400(client):
    v = client.get("/api/vault/tasks").json()["version"]
    assert client.post("/api/vault/tasks", json={"title": "a\nb", "version": v}).status_code == 400
    assert client.patch("/api/vault/tasks/99", json={"done": True, "version": v}).status_code == 404


def test_person_create_edit_delete_moves_to_trash(client, vault):
    r = client.post("/api/vault/people", json={"name": "Sarah Lee", "circle": "work"})
    assert r.status_code == 200 and r.json()["id"] == "sarah-lee"
    p = client.get("/api/vault/people/sarah-lee").json()
    assert p["circle"] == "work"
    r = client.put("/api/vault/people/sarah-lee", json={**p, "last_met": "2026-12-01"})
    assert r.status_code == 200 and "last_met: 2026-12-01" in (vault / "library/people/sarah-lee.md").read_text()
    assert "updated: 2026-01-01" not in (vault / "pillars/05-people/README.md").read_text()
    v = client.get("/api/vault/people/sarah-lee").json()["version"]
    assert client.delete("/api/vault/people/sarah-lee", params={"version": v}).status_code == 200
    assert not (vault / "library/people/sarah-lee.md").exists()
    assert (vault / "library/people/.trash/sarah-lee.md").exists()
    assert [x["id"] for x in client.get("/api/vault/people").json()["people"]] == []


def test_person_id_with_dots_is_404_not_traversal(client):
    assert client.get("/api/vault/people/..%2F..%2Fx").status_code == 404
    assert client.get("/api/vault/people/nobody").status_code == 404


class FakeHermes:
    def __init__(self, down=False):
        self.down = down
        self.sessions = [
            {"id": "s-voice", "source": "api_server", "title": "monosapiens-voice (claude)", "message_count": 4, "started_at": 1},
            {"id": "s-tg", "source": "telegram", "title": "Test chat", "message_count": 9, "started_at": 2},
            {"id": "s-topic", "source": "api_server", "title": "Trip to Japan", "message_count": 6, "started_at": 3},
        ]
        self.sent = []

    def _check(self):
        if self.down:
            raise pages_api.HermesDown()

    def list(self):
        self._check(); return list(self.sessions)

    def create(self, title):
        self._check(); self.sessions.append({"id": "s-new", "source": "api_server", "title": title, "message_count": 0, "started_at": 4}); return "s-new"

    def rename(self, sid, title):
        self._check(); next(s for s in self.sessions if s["id"] == sid)["title"] = title

    def delete(self, sid):
        self._check(); self.sessions = [s for s in self.sessions if s["id"] != sid]

    def messages(self, sid):
        self._check()
        return [{"role": "user", "content": "hi", "timestamp": "5"}, {"role": "tool", "content": "{}", "timestamp": "6"},
                {"role": "assistant", "content": "", "timestamp": "7"}, {"role": "assistant", "content": "Hello!", "timestamp": "8"}]

    def send(self, sid, text):
        self._check(); self.sent.append((sid, text)); return "Sure."


class ChatCfg:
    def __init__(self):
        self.t = "Main"

    def title(self):
        return self.t

    def set_title(self, t):
        self.t = t


@pytest.fixture
def chat(vault):
    fh, cfg = FakeHermes(), ChatCfg()
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, hermes=fh, chat_cfg=cfg, hidden_sessions=lambda: {"s-voice"},
                                             read_thread=lambda: [{"ts": 1.0, "via": "telegram", "user": "yo", "assistant": "hey"}]))
    return TestClient(app), fh, cfg


def test_chats_list_main_plus_topics_only(chat):
    c, _, _ = chat
    d = c.get("/api/chats").json()
    assert d["main"]["title"] == "Main" and [x["id"] for x in d["chats"]] == ["s-topic"]


def test_main_cannot_be_deleted_and_rename_saves_title(chat):
    c, _, cfg = chat
    assert c.delete("/api/chats/main").status_code == 400
    assert c.patch("/api/chats/main", json={"title": "Daily"}).status_code == 200 and cfg.t == "Daily"


def test_new_rename_delete_and_send(chat):
    c, fh, _ = chat
    sid = c.post("/api/chats", json={"title": "Budget"}).json()["id"]
    assert c.patch(f"/api/chats/{sid}", json={"title": "Budget 2027"}).status_code == 200
    assert c.post(f"/api/chats/{sid}/send", json={"input": "plan it"}).json()["text"] == "Sure."
    assert fh.sent == [("s-new", "plan it")]
    assert c.delete(f"/api/chats/{sid}").status_code == 200


def test_messages_are_user_and_assistant_text_only(chat):
    c, _, _ = chat
    assert [(m["role"], m["content"]) for m in c.get("/api/chats/s-topic/messages").json()["messages"]] == [("user", "hi"), ("assistant", "Hello!")]
    main = c.get("/api/chats/main/messages").json()["messages"]
    assert [(m["role"], m["content"], m["via"]) for m in main] == [("user", "yo", "telegram"), ("assistant", "hey", "telegram")]


def test_cannot_touch_hidden_or_other_sessions(chat):
    c, _, _ = chat
    assert c.delete("/api/chats/s-voice").status_code == 404
    assert c.delete("/api/chats/s-tg").status_code == 404


def test_hermes_down_is_503(vault):
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, hermes=FakeHermes(down=True), chat_cfg=ChatCfg(),
                                             hidden_sessions=set, read_thread=list))
    r = TestClient(app).get("/api/chats")
    assert r.status_code == 503 and "restarting" in r.json()["message"]


def test_unique_title():
    assert pages_api.unique_title("New chat", []) == "New chat"
    assert pages_api.unique_title("New chat", ["New chat", "New chat 2"]) == "New chat 3"


def test_second_new_chat_gets_a_unique_name(chat):
    c, fh, _ = chat
    c.post("/api/chats", json={"title": "Trip to Japan"})
    assert fh.sessions[-1]["title"] == "Trip to Japan 2"


class FakeJobs:
    def __init__(self, down=False):
        self.down, self.calls = down, []
        self.rows = [{"id": "j1", "name": "ms-morning-brief", "prompt": "Brief me", "schedule": {"expr": "30 7 * * *"},
                      "schedule_display": "30 7 * * *", "deliver": "telegram", "enabled": False, "state": "paused",
                      "next_run_at": None, "last_run_at": None, "last_status": None, "last_error": None}]

    def _c(self):
        if self.down:
            raise pages_api.HermesDown()

    def list(self):
        self._c(); return self.rows

    def create(self, body):
        self._c(); self.calls.append(("create", body)); return {"id": "j2"}

    def update(self, jid, body):
        self._c(); self.calls.append(("update", jid, body))

    def action(self, jid, what):
        self._c(); self.calls.append((what, jid))

    def delete(self, jid):
        self._c(); self.calls.append(("delete", jid))


@pytest.fixture
def auto(vault):
    fj = FakeJobs()
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, jobs=fj))
    return TestClient(app), fj


def test_automations_list_in_words(auto):
    c, _ = auto
    j = c.get("/api/automations").json()["automations"][0]
    assert j["schedule_words"] == "Every day at 07:30" and j["enabled"] is False and j["deliver"] == "telegram"


def test_create_from_preset_and_actions(auto):
    c, fj = auto
    r = c.post("/api/automations", json={"name": "Weekly review", "prompt": "Review my week",
                                         "preset": {"kind": "weekly", "day": "sun", "time": "18:00"}, "deliver": "telegram"})
    assert r.status_code == 200
    assert fj.calls[-1] == ("create", {"name": "Weekly review", "prompt": "Review my week", "schedule": "0 18 * * 0", "deliver": "telegram"})
    for what in ("pause", "resume", "run"):
        assert c.post(f"/api/automations/j1/{what}").status_code == 200
    assert c.delete("/api/automations/j1").status_code == 200 and fj.calls[-1] == ("delete", "j1")


def test_bad_preset_or_deliver_is_400(auto):
    c, _ = auto
    base = {"name": "x", "prompt": "y", "deliver": "local"}
    assert c.post("/api/automations", json={**base, "preset": {"kind": "daily", "time": "99:99"}}).status_code == 400
    assert c.post("/api/automations", json={**base, "preset": {"kind": "every", "minutes": 5}, "deliver": "email"}).status_code == 400
    assert c.post("/api/automations/j1/explode").status_code == 404


def test_jobs_down_is_503(vault):
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, jobs=FakeJobs(down=True)))
    assert TestClient(app).get("/api/automations").status_code == 503


class FakeCal:
    def __init__(self, connected=True, fail_create=False):
        self.connected, self.fail_create = connected, fail_create
        self.events = {"e1": {"id": "e1", "title": "Gym", "start": "2026-12-08T07:00:00+08:00", "end": "2026-12-08T08:00:00+08:00",
                              "all_day": False, "location": "", "description": ""}}
        self.n = 1

    def list(self, start, end):
        if not self.connected:
            raise pages_api.NotConnected()
        return list(self.events.values())

    def create(self, ev):
        if self.fail_create and ev.get("title") != "Gym":
            raise RuntimeError("Google said no")
        self.n += 1
        eid = f"e{self.n}"
        self.events[eid] = {**ev, "id": eid}
        return eid

    def delete(self, eid):
        self.events.pop(eid)


def cal_client(vault, cal):
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, calendar=cal))
    return TestClient(app)


def test_calendar_list_and_not_connected(vault):
    assert [e["title"] for e in cal_client(vault, FakeCal()).get("/api/calendar?start=2026-12-08&end=2026-12-09").json()["events"]] == ["Gym"]
    r = cal_client(vault, FakeCal(connected=False)).get("/api/calendar?start=2026-12-08&end=2026-12-09")
    assert r.status_code == 200 and r.json()["connected"] is False


def test_calendar_edit_is_delete_then_create(vault):
    cal = FakeCal()
    c = cal_client(vault, cal)
    r = c.put("/api/calendar/e1", json={"title": "Gym (legs)", "start": "2026-12-08T07:30:00+08:00", "end": "2026-12-08T08:30:00+08:00"})
    assert r.status_code == 200 and "e1" not in cal.events and [e["title"] for e in cal.events.values()] == ["Gym (legs)"]


def test_calendar_failed_edit_restores_original(vault):
    cal = FakeCal(fail_create=True)
    r = cal_client(vault, cal).put("/api/calendar/e1", json={"title": "Gym (legs)", "start": "2026-12-08T07:30:00+08:00", "end": "2026-12-08T08:30:00+08:00"})
    assert r.status_code == 502 and [e["title"] for e in cal.events.values()] == ["Gym"]


def test_calendar_edit_far_future_uses_original_from_page(vault):
    cal = FakeCal(fail_create=True)
    cal.list = lambda s, e: []          # the event isn't in the default window
    cal.events["e9"] = {"id": "e9", "title": "Trip", "start": "2027-03-01T09:00:00+08:00", "end": "2027-03-01T10:00:00+08:00"}
    r = cal_client(vault, cal).put("/api/calendar/e9", json={
        "title": "Trip!", "start": "2027-03-01T09:00:00+08:00", "end": "2027-03-01T11:00:00+08:00",
        "original": {"title": "Gym", "start": "2027-03-01T09:00:00+08:00", "end": "2027-03-01T10:00:00+08:00"}})
    assert r.status_code == 502 and any(e["title"] == "Gym" for e in cal.events.values())


def test_business_get_put(client, vault):
    d = client.get("/api/vault/business").json()
    assert d["ventures"] == []
    r = client.put("/api/vault/business", json={"ventures": [{"name": "Twiss", "subtitle": "Studio", "items": ["Torchweb"]}], "version": d["version"]})
    assert r.status_code == 200 and "## Twiss | Studio\n- Torchweb" in (vault / "pillars/00-core/ecosystem.md").read_text()


def test_projects_crud_and_retag(client, vault):
    v = client.get("/api/vault/projects").json()["version"]
    r = client.post("/api/vault/projects", json={"name": "Website relaunch", "status": "doing", "version": v})
    assert r.status_code == 200
    tv = client.get("/api/vault/tasks").json()["version"]
    client.post("/api/vault/tasks", json={"title": "Write copy", "project": "Website-relaunch", "version": tv})
    d = client.get("/api/vault/projects").json()
    p = d["projects"][0]
    assert p["tag"] == "Website-relaunch" and [t["text"] for t in p["tasks"]] == ["Write copy"]
    r = client.patch(f"/api/vault/projects/{p['id']}", json={"name": "Site v2", "status": "done", "version": d["version"]})
    assert r.status_code == 200 and "+Site-v2" in (vault / "pillars/00-core/tasks.md").read_text()
    d = client.get("/api/vault/projects").json()
    assert d["projects"][0]["status"] == "done"
    assert client.delete(f"/api/vault/projects/0", params={"version": d["version"]}).status_code == 200
    assert "+Site-v2" not in (vault / "pillars/00-core/tasks.md").read_text() and client.get("/api/vault/projects").json()["projects"] == []


@pytest.fixture
def lifevault(vault):
    for d in ("pillars/03-health", "inbox", "journal"):
        (vault / d).mkdir(parents=True, exist_ok=True)
    (vault / "pillars/03-health" / "README.md").write_text("---\ntype: pillar\nid: 03\ntitle: Health & Longevity\nwhy: \ngoals: \ncurrent_state: \nupdated: \n---\n# Health\n")
    (vault / "pillars/03-health" / "onboarding.md").write_text("---\ntype: onboarding\nupdated: \n---\n- Q: Sleep?\n  A: \n")
    (vault / "pillars/00-core" / "north-star.md").write_text("---\ntype: north-star\nupdated: \n---\n# North star\n")
    return vault


def test_pillar_get_put(client, lifevault):
    p = client.get("/api/vault/pillars/03-health").json()
    assert p["title"] == "Health & Longevity" and p["onboarding"] == [{"q": "Sleep?", "a": ""}]
    r = client.put("/api/vault/pillars/03-health", json={"why": "Energy", "answers": ["7 hours"], "version": p["version"], "onboarding_version": p["onboarding_version"]})
    assert r.status_code == 200 and "why: Energy" in (lifevault / "pillars/03-health/README.md").read_text()
    assert "A: 7 hours" in (lifevault / "pillars/03-health/onboarding.md").read_text()
    assert client.get("/api/vault/pillars/99-nope").status_code == 404


def test_core_doc_and_journal(client, lifevault):
    d = client.get("/api/vault/doc/north-star").json()
    assert client.put("/api/vault/doc/north-star", json={"body": "# North star\n\nBuild things that last.\n", "version": d["version"]}).status_code == 200
    assert "Build things that last." in (lifevault / "pillars/00-core/north-star.md").read_text()
    assert client.get("/api/vault/doc/../../etc").status_code == 404
    j = client.get("/api/vault/journal/2026-12-07").json()
    assert j["body"] == "" and client.put("/api/vault/journal/2026-12-07", json={"body": "Good day.", "version": j["version"]}).status_code == 200
    assert client.get("/api/vault/journal").json()["days"] == ["2026-12-07"]
    assert client.get("/api/vault/journal/2026-13-99").status_code == 404


@pytest.mark.parametrize("route,relative,patch", [
    ("doc/profile", "pillars/00-core/profile.md", {"meta": {"alias": "Sam"}}),
    ("notes/inbox/idea", "inbox/idea.md", {"title": "Renamed"}),
    ("journal/2026-12-07", "journal/2026-12-07.md", None),
])
def test_metadata_edits_keep_personal_text(client, lifevault, route, relative, patch):
    path = lifevault / relative
    path.parent.mkdir(exist_ok=True, parents=True)
    body = "\r\nMy notes\r\n\r\n---\r\nKeep this line.\r\n"
    path.write_bytes(("---\r\ntitle: Idea\r\ncustom: keep\r\n---\r\n" + body).encode())
    url = "/api/vault/" + route
    version = client.get(url).json()["version"]
    for payload in ({"body": None}, patch or {}):
        response = client.put(url, json={"version": version, **payload})
        if payload and payload == patch:
            assert response.status_code == 200
            version = response.json()["version"]
        else:
            assert response.status_code == 400
        assert path.read_bytes().endswith(body.encode())
    saved = client.put(url, json={"version": version, "body": body.replace("\r\n", "\n")})
    assert saved.status_code == 200
    assert b"custom: keep\r\n" in path.read_bytes()
    assert path.read_bytes().endswith(body.encode())
    assert client.put(url, json={"version": saved.json()["version"], "body": ""}).status_code == 200
    assert client.get(url).json()["body"] == ""


def test_notes_crud_and_move(client, lifevault):
    r = client.post("/api/vault/notes", json={"folder": "inbox", "title": "Idea", "body": "Try cold showers"})
    nid = r.json()["id"]
    assert nid == "inbox/idea"
    notes = client.get("/api/vault/notes").json()["notes"]
    assert [(n["id"], n["title"]) for n in notes] == [("inbox/idea", "Idea")]
    n = client.get("/api/vault/notes/inbox/idea").json()
    assert client.post("/api/vault/notes/inbox/idea/move", json={"to": "03-health", "version": n["version"]}).json()["id"] == "03-health/idea"
    assert (lifevault / "pillars/03-health/idea.md").exists() and not (lifevault / "inbox/idea.md").exists()
    n = client.get("/api/vault/notes/03-health/idea").json()
    assert client.delete("/api/vault/notes/03-health/idea", params={"version": n["version"]}).status_code == 200
    assert client.get("/api/vault/notes/03-health/README").status_code == 404


def test_upload_goes_to_inbox_files(client, lifevault):
    r = client.post("/api/vault/upload", params={"name": "Scan (1).PDF"}, content=b"%PDF-1.4 hi")
    assert r.status_code == 200 and (lifevault / "inbox/files/scan-1.pdf").read_bytes() == b"%PDF-1.4 hi"
    files = client.get("/api/vault/files?dir=inbox/files").json()["files"]
    assert [f["name"] for f in files] == ["scan-1.pdf"]
    assert client.get("/api/vault/files?dir=../..").status_code == 404


class FakeMemory:
    def __init__(self):
        self.m = {"memory": ["Likes short answers"], "user": ["Lives in Singapore"]}

    def list(self):
        return self.m

    def add(self, target, content):
        self.m[target].append(content)

    def replace(self, target, old, content):
        self.m[target][self.m[target].index(old)] = content

    def remove(self, target, old):
        self.m[target].remove(old)


def test_memory_routes(vault):
    fm = FakeMemory()
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, memory=fm))
    c = TestClient(app)
    assert c.get("/api/memory").json()["user"] == ["Lives in Singapore"]
    assert c.post("/api/memory", json={"target": "user", "content": "Has a dog"}).status_code == 200
    assert c.put("/api/memory", json={"target": "user", "old": "Has a dog", "content": "Has a dog named Mochi"}).status_code == 200
    assert c.request("DELETE", "/api/memory", json={"target": "memory", "old": "Likes short answers"}).status_code == 200
    assert fm.m == {"memory": [], "user": ["Lives in Singapore", "Has a dog named Mochi"]}
    assert c.post("/api/memory", json={"target": "secrets", "content": "x"}).status_code == 400


class FakeAdmin:
    def __init__(self, nous=False):
        self.nous, self.calls = nous, []

    def connectors(self):
        return {"nous": self.nous, "connectors": [{"id": "notion", "connected": False}], "accounts": []}

    def connect(self, app, alias=""):
        self.calls.append(("connect", app, alias))

    def rename(self, app, name, to):
        self.calls.append(("rename", app, name, to))

    def disconnect(self, app, alias=""):
        self.calls.append(("disconnect", app, alias))

    def mcp(self):
        return [{"name": "gh", "kind": "url", "target": "https://x", "enabled": True}]

    def mcp_add(self, name, url):
        self.calls.append(("mcp_add", name, url))

    def mcp_remove(self, name):
        self.calls.append(("mcp_remove", name))

    def hub_search(self, q):
        return [{"id": "acme/notes", "name": "notes", "description": "d"}]

    def hub_install(self, ident):
        self.calls.append(("install", ident))

    def hub_uninstall(self, name):
        self.calls.append(("uninstall", name))


def admin_client(vault, nous=False):
    fa = FakeAdmin(nous)
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, admin=fa))
    return TestClient(app), fa


def test_connect_needs_nous(vault):
    c, fa = admin_client(vault, nous=False)
    r = c.post("/api/connectors/notion/connect", json={})
    assert r.status_code == 409 and r.json()["needs"] == "nous" and fa.calls == []
    c, fa = admin_client(vault, nous=True)
    assert c.post("/api/connectors/notion/connect", json={"alias": "work"}).status_code == 200 and fa.calls == [("connect", "notion", "work")]


def test_connector_ids_validated(vault):
    c, _ = admin_client(vault, nous=True)
    assert c.post("/api/connectors/no%20pe/connect", json={}).status_code == 404


def test_mcp_only_urls(vault):
    c, fa = admin_client(vault)
    assert c.post("/api/mcp", json={"name": "gh2", "url": "https://example.com/mcp"}).status_code == 200
    assert c.post("/api/mcp", json={"name": "bad", "url": "file:///etc/passwd"}).status_code == 400
    assert c.post("/api/mcp", json={"name": "x y", "url": "https://e.com"}).status_code == 400
    assert c.delete("/api/mcp/gh2").status_code == 200 and fa.calls[-1] == ("mcp_remove", "gh2")


def test_hub_search_install(vault):
    c, fa = admin_client(vault)
    assert c.get("/api/skills/hub?q=notes").json()["results"][0]["id"] == "acme/notes"
    assert c.post("/api/skills/hub/install", json={"id": "acme/notes"}).status_code == 200
    assert c.delete("/api/skills/hub/notes").status_code == 200


def test_task_patch_with_wrong_expect_is_409(client, vault):
    d = client.get("/api/vault/tasks").json()
    tid = d["tasks"][0]["id"]
    r = client.patch(f"/api/vault/tasks/{tid}", json={"done": True, "expect": "Something else", "version": d["version"]})
    assert r.status_code == 409 and "- [ ] Call bank" in (vault / "pillars/00-core/tasks.md").read_text()


def test_project_rename_with_stale_version_keeps_task_tags(client, vault):
    v = client.get("/api/vault/projects").json()["version"]
    client.post("/api/vault/projects", json={"name": "Site", "version": v})
    tv = client.get("/api/vault/tasks").json()["version"]
    client.post("/api/vault/tasks", json={"title": "Copy", "project": "Site", "version": tv})
    r = client.patch("/api/vault/projects/0", json={"name": "Site v2", "version": "stale"})
    assert r.status_code == 409 and "+Site" in (vault / "pillars/00-core/tasks.md").read_text() and "+Site-v2" not in (vault / "pillars/00-core/tasks.md").read_text()


def test_calendar_edit_uses_update_not_delete(vault):
    cal = FakeCal()
    cal.update = lambda eid, ev: cal.events[eid].update(ev)
    c = cal_client(vault, cal)
    r = c.put("/api/calendar/e1", json={"title": "Gym (legs)", "start": "2026-12-08T07:30:00+08:00", "end": "2026-12-08T08:30:00+08:00"})
    assert r.status_code == 200 and cal.events["e1"]["title"] == "Gym (legs)"


def test_runtime_error_from_hermes_is_503(vault):
    fh = FakeHermes()
    def boom(*a): raise RuntimeError("Hermes HTTP 500")
    fh.list = boom
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, hermes=fh, chat_cfg=ChatCfg(), hidden_sessions=set, read_thread=list))
    assert TestClient(app).get("/api/chats").status_code == 503


def test_pillar_get_carries_level_and_known(lifevault):
    stats = {"03": {"pct": 40, "level": 2, "xp": 170, "into": 20, "need": 150}}
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: lifevault, pillar_pct=lambda: stats))
    c = TestClient(app)
    p = c.get("/api/vault/pillars/03-health").json()
    assert (p["pct"], p["level"], p["xp"], p["into"], p["need"]) == (40, 2, 170, 20, 150)
    assert [x["pct"] for x in c.get("/api/vault/pillars").json()["pillars"] if x["id"] == "03-health"] == [40]


def test_pillar_pct_accepts_async_cache_and_reuses_it(lifevault):
    """Opening Life OS (pillars list) then a single pillar must not recompute the life snapshot
    twice: production wires pillar_pct to a swr.Stale cache (server.py's _PILLAR_PCT), whose
    `.get()` is async and only calls the slow fetch once per TTL window. This is the fix for the
    ~3s single-pillar load: before it, pillar_get and pillars_list each called a synchronous
    pillar_pct() straight on the event loop, recomputing the full snapshot from scratch every time."""
    calls = []

    def slow_fetch():
        calls.append(1)
        return {"03": {"pct": 40, "level": 2, "xp": 170, "into": 20, "need": 150}}

    cache = Stale(slow_fetch, ttl=60)
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: lifevault, pillar_pct=cache.get))
    c = TestClient(app)

    listed = c.get("/api/vault/pillars").json()
    detail = c.get("/api/vault/pillars/03-health").json()

    assert [x["pct"] for x in listed["pillars"] if x["id"] == "03-health"] == [40]
    assert (detail["pct"], detail["level"]) == (40, 2)
    assert len(calls) == 1  # one real fetch served both requests


def test_hermes_error_message_reads_every_shape():
    assert pages_api.hermes_error({"error": {"message": "job not found"}}, "raw") == "job not found"
    assert pages_api.hermes_error({"error": "cannot pause a running job"}, "raw") == "cannot pause a running job"
    assert pages_api.hermes_error({"detail": "Not allowed"}, "raw") == "Not allowed"
    assert pages_api.hermes_error("plain text", "plain text") == "plain text"
    assert pages_api.hermes_error(None, "fallback") == "fallback"


def test_approval_body_speaks_hermes_choice_vocabulary():
    assert pages_api.approval_body("allow", "req-1") == {"choice": "once", "request_id": "req-1"}
    assert pages_api.approval_body("approve", None) == {"choice": "once"}
    assert pages_api.approval_body("once", "") == {"choice": "once"}
    assert pages_api.approval_body("deny", "r") == {"choice": "deny", "request_id": "r"}
    assert pages_api.approval_body("whatever", None) == {"choice": "deny"}   # anything unclear is a refusal
    # Hermes session-authority runs want exactly {request_id, execution_generation, choice}, taken from the request
    req = {"request_id": "ap_9", "execution_generation": 3, "command": "rm -rf /tmp/x"}
    assert pages_api.approval_body("allow", None, req) == {"choice": "once", "request_id": "ap_9", "execution_generation": 3}
    assert pages_api.approval_body("deny", "ap_9", {"request_id": "ap_9"}) == {"choice": "deny", "request_id": "ap_9"}


def test_entities_routes_and_people_save_keeps_orgs(client, vault):
    import entities as ents
    ents.upsert(vault, "org", "Twiss", {"kind": "employer"})
    ppl = vault / "library" / "people"
    ppl.mkdir(parents=True, exist_ok=True)
    pid = client.post("/api/vault/people", json={"name": "Clarissa", "circle": "work"}).json()["id"]
    ents.link(vault, "Clarissa", "orgs", "Twiss")
    got = client.get(f"/api/vault/people/{pid}").json()
    assert got["orgs"] == ["twiss"]
    r = client.put(f"/api/vault/people/{pid}", json={"name": "Clarissa", "circle": "work", "notes": "- hi\n",
                                                    "version": got["version"]})
    assert r.status_code == 200 and '"[[twiss]]"' in (ppl / f"{pid}.md").read_text()
    c = client.get("/api/entities/clarissa").json()["entity"]
    assert {p["id"] for p in c["pillars"]} == {"05", "07", "09"} and c["links"][0]["id"] == "twiss"
    assert {e["id"] for e in client.get("/api/pillars/07/entities").json()["entities"]} == {"twiss", "clarissa"}
    assert client.get("/api/entities/nobody").status_code == 404


def test_ai_provider_routes(vault):
    from fastapi import FastAPI

    class FakeProviders:
        calls = []
        def list(self):
            return {"ok": True, "providers": [{"id": "anthropic", "name": "Anthropic"}], "accounts": {}, "typing": {}, "fallbacks": []}
        def add_key(self, p, k, label=""):
            self.calls.append(("key", p, k, label)); return {"ok": True}
        def remove(self, p, t):
            self.calls.append(("rm", p, t)); return {"ok": p == "anthropic", "message": "no such account"}
        def set_fallbacks(self, chain):
            self.calls.append(("fb", chain)); return {"ok": True}

    fp = FakeProviders()
    app = FastAPI()
    app.include_router(pages_api.make_router(lambda: vault, providers=fp))
    c = TestClient(app)
    assert c.get("/api/providers").json()["providers"][0]["name"] == "Anthropic"
    assert c.post("/api/providers/deepseek/key", json={"key": "sk-abc123", "label": "work"}).status_code == 200
    assert fp.calls[-1] == ("key", "deepseek", "sk-abc123", "work")
    assert c.post("/api/providers/deepseek/key", json={"key": "two words"}).status_code == 400
    assert c.post("/api/providers/Bad!/key", json={"key": "sk"}).status_code == 400
    assert c.delete("/api/providers/anthropic/accounts/2").status_code == 200
    assert c.delete("/api/providers/xai/accounts/1").json()["message"] == "no such account"
    assert c.put("/api/providers/fallbacks", json={"chain": [{"provider": "openrouter", "model": "x"}]}).status_code == 200
    assert c.put("/api/providers/fallbacks", json={"chain": [{}] * 7}).status_code == 400


def test_all_pillars_use_current_room_sources(client, vault):
    import entities
    import room_sync
    rev = "/api/vault/room-revision"
    original = client.get(rev).json()["revision"]
    for pid, name in entities.load_schema()["pillars"].items():
        if name in ("People", "Faith"):
            continue
        folder = pid+"-"+name.lower()
        directory = vault/"pillars"/folder
        directory.mkdir(exist_ok=True)
        (directory/"README.md").write_text("---\nupdated: 2026-12-30\n---\n")
        title = name+" · 2026-12-30 · Example "+name
        if name=="Learning":
            title = "Certificate · 2026-12-30 · Certificate · Frame 1 · Negotiation"
        response = client.post("/api/vault/notes",json=dict(folder=folder,title=title,
                               body="Memory Lane · 1798603200000\n\n> example"))
        assert response.status_code==200, response.text
    entities.upsert(vault,"person","Jess Lee",{},source="you")
    (vault/"journal").mkdir(exist_ok=True)
    (vault/"journal/2026-12-30.md").write_text("A private reflection")
    assert client.get(rev).json()["revision"]!=original
    idx = entities.Index(vault)
    assert len([r for r in idx.entities if r.get("room")])==11
    for pid in entities.load_schema()["pillars"]:
        assert idx.pillar(pid),pid
    assert "A private reflection" not in repr(idx.entities)
    assert "A private reflection" not in client.get("/api/vault/notes?view=rooms").text
    with pytest.raises(entities.EntityError):
        entities.upsert(vault,"credential","Negotiation",{})
    assert len(entities.Index(vault).entities)==len(idx.entities)
    entities.upsert(vault,"credential","Public certificate",dict(kind="certificate",date="2026-12-30"),source="you")
    entities.upsert(vault,"credential","Guess",dict(kind="certificate",date="2026-12-30"))
    rows=client.get("/api/vault/notes?view=rooms").json()["roomRows"]
    assert not any(row["title"]=="Guess" for row in rows)
    certs=[r for r in rows if r["title"]=="Public certificate"]
    assert {r["pillar"] for r in certs}=={"Career","Learning"}
    assert len({r["sourceId"] for r in certs})==1
    season=vault/"pillars/00-core/current-season.md"
    season.write_text("""<!-- monosapien-strategy -->
## Work · 90-day plan
- Goal: First pilot
- Start: 2026-12-30
- Measure: 3 clients
- Phase 1: Explore
- Phase 2: Test
- Phase 3: Review
- First action: Call Alex
- Action date: 2026-12-31
- Minutes: 30
- Review: 2027-01-06
- Task tag: strategy-work-abc-xyz
<!-- /monosapien-strategy -->""",encoding="utf-8")
    plans=[r for r in room_sync.project(entities.Index(vault)) if r["title"]=="First pilot"]
    assert any(r["pillar"]=="Work" and r["fields"]["review"]=="2027-01-06" for r in plans)
    season.write_text("")
    assert not entities.Index(vault).find("First pilot","goal")
