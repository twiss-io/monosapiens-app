"""Companion-device approval for the existing owner-authenticated private Site.

The desktop and the PC relay share a local SQLite file. Only publish() creates it.
The QR and manual code claim the same short-lived invitation. Neither grants access
without a second, explicit approval in the signed-in Windows app.
"""
from __future__ import annotations

from contextlib import closing, contextmanager
import hashlib
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import urlsplit


TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
MANUAL = re.compile(r"[0-9]{8}")
UNAVAILABLE = "Device pairing is unavailable on this PC. Reconnect the private session."
INVALID = "That pairing code is invalid or has expired. Request a new one on the PC."


def _file(path):
    if path is not None:
        return Path(path).absolute()
    base = os.environ.get("LOCALAPPDATA")
    if not base:
        raise ValueError(UNAVAILABLE)
    return Path(base) / "Monosapiens-Full" / "companion.sqlite3"


def _marker(file):
    # A missing/recreated registry must not silently disable device approval.
    return file.with_name(file.name + ".required")


def _origin(value):
    try:
        url = urlsplit(value) if isinstance(value, str) else None
        if (url and value.isascii() and value.isprintable() and value == value.strip()
                and "#" not in value and "?" not in value and url.scheme == "https"
                and url.path in ("", "/") and not url.query and not url.fragment
                and re.fullmatch(r"[A-Za-z0-9.-]{1,253}(?::[0-9]{1,5})?", url.netloc)
                and all(re.fullmatch(r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?", part)
                        for part in url.hostname.split(".")) and url.port != 0):
            return "https://" + url.netloc.lower()
    except (ValueError, AttributeError):
        pass
    raise ValueError("Use the private HTTPS site address.")


def _hash(value):
    return hashlib.sha256(value.encode("ascii")).digest()


def _digest(token):
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        raise ValueError("Open this link in a supported browser to pair.")
    return _hash(token)


@contextmanager
def _registry(path, create=False):
    file = _file(path)
    try:
        uri = file.as_uri() + ("?mode=rwc" if create else "?mode=rw")
        with closing(sqlite3.connect(uri, uri=True, timeout=5)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA secure_delete = ON")
            # Serialize claims, approvals and revocations across the two processes.
            db.execute("BEGIN IMMEDIATE")
            if create:
                db.execute("""CREATE TABLE IF NOT EXISTS session (
                    id INTEGER PRIMARY KEY CHECK(id=1), origin TEXT NOT NULL, until INTEGER NOT NULL,
                    required INTEGER NOT NULL, misses INTEGER DEFAULT 0, reset INTEGER DEFAULT 0)""")
                db.execute("""CREATE TABLE IF NOT EXISTS invite (
                    id INTEGER PRIMARY KEY CHECK(id=1), secret TEXT, code TEXT, expires INTEGER)""")
                db.execute("""CREATE TABLE IF NOT EXISTS devices (
                    digest BLOB PRIMARY KEY, id TEXT UNIQUE, label TEXT, status TEXT,
                    match TEXT, expires INTEGER, paired INTEGER, seen INTEGER)""")
                db.execute("CREATE UNIQUE INDEX IF NOT EXISTS waiting ON devices(status) WHERE status='pending'")
                db.execute("CREATE TABLE IF NOT EXISTS issued (digest BLOB PRIMARY KEY)")
            yield db, int(time.time()), _marker(file)
    except (sqlite3.Error, OSError):
        raise ValueError(UNAVAILABLE) from None


def publish(origin: str, expires: int, path=None):
    """Called only after the owner-only Site accepts a new private PC session."""
    host = _origin(origin)
    if type(expires) is not int or not 0 < expires < 2**63:
        raise ValueError("Invalid private session expiry.")
    with _registry(path, create=True) as (db, now, marker):
        previous = db.execute("SELECT * FROM session").fetchone()
        required = marker.exists() or bool(previous and previous["required"])
        if previous and previous["origin"] != host:
            db.execute("UPDATE devices SET status='revoked', label='', match=NULL")
        if not previous or previous["until"] != expires or previous["origin"] != host:
            db.execute("DELETE FROM invite")
            db.execute("UPDATE devices SET status='expired', match=NULL WHERE status='pending'")
        db.execute("""INSERT INTO session(id,origin,until,required) VALUES (1,?,?,?)
                      ON CONFLICT(id) DO UPDATE SET origin=excluded.origin,
                      until=excluded.until, required=excluded.required""", (host, expires, required))


def _session(db, now):
    info = db.execute("SELECT * FROM session").fetchone()
    if not info:
        raise ValueError(UNAVAILABLE)
    db.execute("DELETE FROM invite WHERE expires<=?", (now,))
    db.execute("UPDATE devices SET status='expired', match=NULL WHERE status='pending' AND expires<=?", (now,))
    db.execute("DELETE FROM devices WHERE status IN ('expired','denied') AND expires<=?", (now - 86400,))
    return info


def _qr(url):
    import qrcode  # Only the Windows desktop process needs the encoder.
    qr = qrcode.QRCode(border=4)
    qr.add_data(url)
    qr.make(fit=True)
    return ["".join("1" if cell else "0" for cell in row) for row in qr.get_matrix()]


def _issue(db, generator):
    # Never issue an old manual code or invitation secret a second time.
    for _ in range(12):
        value = generator()
        if db.execute("INSERT OR IGNORE INTO issued VALUES (?)", (_hash(value),)).rowcount:
            return value
    raise ValueError("Could not make a new pairing code. Please try again.")


def _state(db, now):
    info = _session(db, now)
    invitation = db.execute("SELECT * FROM invite").fetchone()
    pending = db.execute("SELECT id,label,match,expires FROM devices WHERE status='pending'").fetchone()
    devices = db.execute("SELECT id,label,paired,seen AS lastSeen FROM devices WHERE status='paired' ORDER BY seen DESC,id")
    invite = None
    if invitation:
        url = info["origin"] + "/?open=pair#pair=" + invitation["secret"]
        invite = dict(url=url, code=invitation["code"], expires=invitation["expires"], qr=_qr(url))
    return dict(online=info["until"] > now, origin=info["origin"], until=info["until"],
                required=bool(info["required"]), invite=invite,
                pending=dict(pending) if pending else None, devices=[dict(d) for d in devices])


def desktop(action: str, body: dict, path=None):
    by_id = action in ("approve", "deny", "revoke")
    if (action not in ("list", "start", "approve", "deny", "revoke", "cancel")
            or not isinstance(body, dict) or set(body) != ({"id"} if by_id else set())
            or by_id and (not isinstance(body["id"], str) or not re.fullmatch(r"[0-9a-f]{32}", body["id"]))):
        raise ValueError("Choose a device action.")
    if action == "list" and not _file(path).exists():
        return dict(online=False, origin="", until=0, required=_marker(_file(path)).exists(),
                    invite=None, pending=None, devices=[])
    with _registry(path) as (db, now, marker):
        info = _session(db, now)
        if action in ("start", "approve") and info["until"] <= now:
            raise ValueError("Start a private session on this PC first.")
        if action == "start":
            if db.execute("SELECT 1 FROM devices WHERE status='pending'").fetchone():
                raise ValueError("Review the waiting device first.")
            secret = _issue(db, lambda: secrets.token_urlsafe(32))
            manual = _issue(db, lambda: f"{secrets.randbelow(100000000):08d}")
            expires = min(now + 300, info["until"])
            db.execute("INSERT OR REPLACE INTO invite VALUES(1,?,?,?)", (secret, manual, expires))
            db.execute("UPDATE session SET required=1, misses=0, reset=0")
        elif action == "cancel":
            db.execute("DELETE FROM invite")
            db.execute("UPDATE devices SET status='denied', match=NULL WHERE status='pending'")
        elif by_id:
            if action == "approve":
                changed = db.execute("""UPDATE devices SET status='paired', match=NULL, paired=?, seen=?
                                        WHERE status='pending' AND id=?""", (now, now, body["id"]))
            else:
                old, new = ("pending", "denied") if action == "deny" else ("paired", "revoked")
                changed = db.execute("UPDATE devices SET status=?, label='', match=NULL WHERE status=? AND id=?",
                                     (new, old, body["id"]))
            if changed.rowcount != 1:
                raise ValueError("This device request has changed or expired. Refresh the list.")
        result = _state(db, now)
        if action == "start":
            marker.touch(exist_ok=True)
        return result


def _status(row, required):
    result = dict(required=required, status=row["status"] if row else "unpaired")
    if row and row["status"] in ("pending", "paired"):
        result["label"] = row["label"]
        if row["status"] == "pending":
            result.update(match=row["match"], expires=row["expires"])
    return result


def remote(action: str, body: dict, token: str, path=None):
    digest = _digest(token)
    if (action not in ("request", "status") or not isinstance(body, dict)
            or set(body) != ({"code", "label"} if action == "request" else set())):
        raise ValueError("Invalid pairing request.")
    with _registry(path) as (db, now, _):
        info = _session(db, now)
        required = bool(info["required"])
        if info["until"] <= now:
            return dict(status="expired", required=required)
        row = db.execute("SELECT * FROM devices WHERE digest=?", (digest,)).fetchone()
        if action == "status" or row and row["status"] in ("pending", "paired", "revoked"):
            return _status(row, required)
        label, code = body["label"], body["code"]
        if (not isinstance(label, str) or not label.strip() or len(label) > 64
                or not label.isprintable() or token in label):
            raise ValueError("Choose a device name of up to 64 characters.")
        if info["reset"] > now and info["misses"] >= 5:
            raise ValueError("Too many attempts. Wait one minute before trying again.")
        invite = db.execute("SELECT * FROM invite").fetchone()
        if (required and invite and isinstance(code, str)
                and (TOKEN.fullmatch(code) and secrets.compare_digest(code, invite["secret"])
                     or MANUAL.fullmatch(code) and secrets.compare_digest(code, invite["code"]))):
            db.execute("DELETE FROM invite")
            db.execute("DELETE FROM devices WHERE digest=?", (digest,))
            match = f"{secrets.randbelow(1000000):06d}"
            expires = min(now + 120, info["until"])
            db.execute("""INSERT INTO devices(digest,id,label,status,match,expires)
                          VALUES(?,?,?,'pending',?,?)""",
                       (digest, secrets.token_hex(16), label.strip(), match, expires))
            return dict(status="pending", match=match, label=label.strip(), required=True, expires=expires)
        if info["reset"] <= now:
            db.execute("UPDATE session SET misses=1, reset=?", (now + 60,))
        else:
            db.execute("UPDATE session SET misses=misses+1")
    # Commit the failed-attempt counter before reporting an invalid code.
    raise ValueError(INVALID)


def allowed(token: str, path=None) -> bool:
    """The Site's existing owner check is always required independently of this one."""
    if not isinstance(token, str) or token and not TOKEN.fullmatch(token):
        return False
    try:
        with _registry(path) as (db, now, marker):
            info = db.execute("SELECT until,required FROM session").fetchone()
            if not info or info["until"] <= now:
                return False
            if not info["required"]:
                return not marker.exists()
            digest = _digest(token)
            if not db.execute("SELECT 1 FROM devices WHERE digest=? AND status='paired'", (digest,)).fetchone():
                return False
            db.execute("UPDATE devices SET seen=? WHERE digest=? AND seen<?", (now, digest, now))
            return True
    except (ValueError, OSError):
        return False
