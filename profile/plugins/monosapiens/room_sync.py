"""Read-through projections. One source file, no copied personal data or sync jobs."""
from datetime import date
import re

ROOMS = ("Faith", "Identity", "Health", "Time", "People", "Learning", "Career", "Brand",
         "Work", "Finance", "Lifestyle", "Legacy")
KIND = {"Identity":"chapter", "Health":"event", "Time":"event", "Career":"chapter",
        "Brand":"content", "Work":"opportunity", "Finance":"goal", "Lifestyle":"event", "Legacy":"chapter"}
TOPICS = {"From":"issuer_label", "Skill":"skill_label", "What I learnt":"takeaway",
          "What changed for me":"changed", "How I will use it":"apply"}


def _date(raw):
    try:
        return date.fromisoformat(str(raw)[:10]).isoformat()
    except ValueError:
        return ""


def _regular(vault, file):
    return file.is_file() and not file.is_symlink() and file.resolve().is_relative_to(vault.resolve())


def revision(vault):
    """Return only a change token, never a list of vault paths."""
    import hashlib
    token = hashlib.sha256()
    for top in ("library", "pillars", "journal"):
        for path in sorted((vault / top).rglob("*.md")):
            if path.is_symlink():
                continue
            try:
                stat = path.stat()
            except FileNotFoundError:
                continue
            token.update(f"{path.relative_to(vault)}:{stat.st_size}:{stat.st_mtime_ns}\n".encode())
    return token.hexdigest()


def _plans(vault, read):
    """Read approved strategy blocks in the same format as strategyExecute.ts."""
    path = "pillars/00-core/current-season.md"
    if not _regular(vault, vault / path):
        return
    body = read(vault / path).replace("\r\n", "\n")
    fields = ("Goal", "Start", "Measure", "Phase 1", "Phase 2", "Phase 3",
              "First action", "Action date", "Minutes", "Review", "Task tag")
    for block in re.findall(r"<!-- monosapien-strategy -->\n(.*?)\n<!-- /monosapien-strategy -->", body, re.S):
        lines = block.splitlines()
        if len(lines) != 1 + len(fields):
            continue
        heading = re.fullmatch(r"## (\w+) · (\d{1,3})-day plan", lines[0])
        if not heading or heading[1] not in ROOMS or not 7 <= int(heading[2]) <= 366:
            continue
        if not all(line.startswith("- "+key+": ") for key,line in zip(fields,lines[1:])):
            continue
        values = [line.split(": ",1)[1] for line in lines[1:]]
        goal, start, measure, first, second, third, step, action, minutes, review, tag = values
        if (not all(values) or not re.fullmatch("strategy-"+heading[1].lower()+r"-[a-z0-9]+-[a-z0-9]+", tag)
                or not all(_date(d)==d for d in (start, action, review)) or not start<=action<review
                or (date.fromisoformat(review)-date.fromisoformat(start)).days >= int(heading[2])
                or not re.fullmatch(r"\d{2,3}", minutes) or not 15<=int(minutes)<=120):
            continue
        yield dict(type="goal", id=tag, name=goal, room="This season", path=path,
                   fields=dict(pillars=[f"{ROOMS.index(heading[1])+1:02}"], date=start,
                               target=measure, phases=[first,second,third], next_step=step,
                               action_date=action, minutes=int(minutes), review=review, days=int(heading[2])))


def from_rooms(vault, read, split):
    yield from _plans(vault, read)
    # Never index private reflection bodies. Dates are sufficient for activity.
    for file in sorted((vault / "journal").glob("????-??-??.md")):
        if not _date(file.stem) or not _regular(vault, file):
            continue
        if split(read(file))[1].strip():
            yield dict(type="event", id="journal-"+file.stem, name="Reflection "+file.stem,
                       fields=dict(pillars=["01"], date=file.stem, status="done", kind="practice"),
                       room="Faith", path=file.relative_to(vault).as_posix())
    for file in sorted((vault / "pillars").glob("[0-9][0-9]-*/*.md")):
        pid = file.parent.name[:2]
        if pid in ("00","01","05") or not 1 <= int(pid) <= 12 or not _regular(vault, file):
            continue
        room = ROOMS[int(pid)-1]
        if file.parent.name != pid+"-"+room.lower() or file.stem.startswith(("_",".")):
            continue
        pairs, body = split(read(file))
        meta = dict(pairs)
        title = meta.get("title", "")
        sections = body.strip().replace("\r\n","\n").split("\n\n")
        if not sections[0].startswith("Memory Lane · ") or "Archived" in sections[0]:
            continue
        values = {}
        for part in sections[1:]:
            k, sep, val = part.partition("\n> ")
            if sep and "\n" not in k:
                values[k] = val.replace("\n> ", "\n").strip()
        if values.get("filedAway") == "yes":
            continue
        parts = title.split(" · ")
        day = _date(parts[1]) if len(parts)>1 else ""
        f = {"pillars":[pid]}
        if room == "Learning":
            if not day and len(parts)==3 and parts[1].startswith("Frame "):
                parts = [parts[0],meta.get("updated",""),parts[0],parts[1],parts[2]]
                day = _date(parts[1])
            if len(parts)<5 or not day or parts[2] not in ("Certificate","Practice","Book","Course"):
                continue
            kind = parts[2].lower()
            name = " · ".join(parts[4:])
            t = {"certificate":"credential","practice":"event"}.get(kind,"resource")
            f.update({label:values[key] for key,label in TOPICS.items() if values.get(key)})
            f.update(kind=kind, date=day, status="done")
            if kind == "certificate":
                f["pillars"].append("07")
        else:
            if not day or len(parts)<3 or parts[0] != room or not re.fullmatch(r"Memory Lane · \d+", sections[0]):
                continue
            t = KIND[room]
            name = " · ".join(parts[2:])
            f.update({k:v for k,v in values.items() if k in (
                "hours","energy","training","milestone","company","location","step","review",
                "channel","audience","currency","target","amount","place","to","chapter","example",
                "year","activity","owner","stage","start","revisit","favourite","role") and v})
            f["date"] = day
            if room in ("Health","Time","Lifestyle"):
                f["kind"] = {"Health":"workout" if f.get("training") else "checkup","Time":"deep_work","Lifestyle":"hobby"}[room]
                if room=="Health" and not f.get("training"):
                    f.pop("kind")
                state = values.get("status") or values.get("trip") or ""
                f["status"] = ("cancelled" if state in ("Cancelled", "Skipped") else
                               "done" if state in ("Done", "Completed", "Enjoyed") or (room=="Health" and not state)
                               else "planned")
                minutes = values.get("minutes" if room=="Time" else "duration","")
                if minutes.isdigit() and len(minutes)<=4 and 0<int(minutes)<=1440:
                    f["duration_min"] = int(minutes)
            elif room in ("Brand","Work"):
                f["stage"] = values.get("status","")
            elif room=="Finance":
                kind = {"Asset":"asset","Liability":"debt","Inflow":"income","Outflow":"expense"}.get(values.get("kind"))
                if kind:
                    t = "money"
                    f.update(kind=kind, account=values.get("account",""))
                    f.pop("target",None)
                else:
                    f["saved"] = f.pop("amount","")
        if name.strip():
            yield dict(type=t,id="room-"+pid+"-"+file.stem, name=name,fields=f,room=room,
                       path=file.relative_to(vault).as_posix())


def project(index):
    """Only approved entities and a small explicit field set may leave the index."""
    rows = []
    for e in index.entities:
        if e.get("unconfirmed") or e["type"]=="person":
            continue
        t, f = e["type"], e["fields"]
        if f.get("status") in ("archive","archived","cancelled"):
            continue
        def field(key):
            value = f.get(key)
            if value is None or isinstance(value, dict):
                return ""
            if isinstance(value,list):
                value = ", ".join(map(str,value))
            return str(value).replace("[[","").replace("]]","")[:500]
        def ref(key):
            values = [index.by_key[k]["name"] for attr,k in index.links.get(index.key(e),[]) if attr==key]
            return ", ".join(values) if values else field(key)
        day = _date(f.get("date")) or _date(f.get("updated")) or _date(f.get("since"))
        # Preserve undated entries in the entity browser without inventing a date.
        if not day:
            continue
        for p in e["pillars"]:
            name = p["name"]
            if name==e.get("room") or name=="People":
                continue
            if name not in ROOMS:
                continue
            title = e["name"]
            if not isinstance(title,str):
                continue
            detail = dict(source=t)
            if e.get("room")=="This season":
                detail.update(review=field("review"),step=field("next_step"),measure=field("target"))
            if name=="Health" and t=="event":
                detail.update(energy=field("energy"),training=field("training") or ("Workout" if field("kind")=="workout" else ""),
                              duration=field("duration_min"),hours=field("hours"))
            if name=="Time" and t=="event":
                detail.update(minutes=field("duration_min"),start=field("start"),
                              status="Planned" if field("status")=="planned" else "Done")
            if name in ("Career","Work"):
                detail.update(company=ref("org") or field("company") or (title if t=="org" else ""),role=field("my_role") or field("role"),
                              year=day[:4],step=field("next_step") or field("step"),stage=field("status") or field("stage"),
                              status=field("status"),kind=t.title(),location=field("location"),owner=ref("with"))
            if name=="Brand":
                detail.update(channel=field("channel"),audience=field("reach"),status=field("status"))
            if name=="Finance":
                if t=="money":
                    kinds = {"asset":"Asset","debt":"Liability","loan":"Liability","income":"Inflow","expense":"Outflow"}
                    detail.update(kind=kinds.get(field("kind"),field("kind").title() or "Other"),
                                  account=field("account"), currency=field("currency"), amount=field("amount"),
                                  frequency=field("frequency"))
                else:
                    detail.update(currency=field("currency"),amount=field("saved"),target=field("target") if t=="goal" else "")
            if name=="Lifestyle":
                detail.update(activity=field("kind"),place=field("place"),trip="Planned" if field("status")=="planned" else "Enjoyed" if t=="event" else "", **{"with":ref("with")})
            if name=="Legacy":
                detail.update(to=ref("with") or field("to"),kind=field("kind"))
            if name=="Identity":
                detail.update(chapter=field("period") or t.title(),example=field("lesson") or field("statement"))
            text = " · ".join([t.title()]+[field(k) for k in ("statement","lesson","takeaway","context","next_step","reflection","target","level","kind") if field(k)])
            if t=="money":
                text += " · "+ " ".join([field("currency") or "Unspecified",field("amount"),field("frequency")])
            row=dict(id="hermes/"+p["id"]+"/"+t+"/"+e["id"], date=day, title=title, pillar=name, text=text,
                     fields={k:v for k,v in detail.items() if v}, readOnly=True, updated=(date.fromisoformat(day)-date(1970,1,1)).days*86400000)
            row["sourceId"] = (e["path"].removeprefix("pillars/").removesuffix(".md")
                               if e.get("room") and e["room"]!="This season" else "entity/"+t+"/"+e["id"])
            if name=="Learning":
                if t not in ("credential","resource","event","skill"):
                    continue
                row.update(kind="certificate" if t=="credential" else field("kind") if field("kind") in ("book","course") else "practice",
                           issuer=ref("issuer") or field("issuer_label") or ref("by"),skill=ref("skill") or field("skill_label") or (title if t=="skill" else ""),
                           learnt=field("takeaway") or field("lesson"),changed=field("changed"),apply=field("apply"))
            if name=="Faith":
                row.update(kind="reflection",excerpt=text)
            rows.append(row)
    return rows
