"""Small, reviewed Mac actions for the cockpit.

plan() has no side effects. Keep its result server-side and show only title and
detail. The caller authenticates the Mac and obtains a fresh, single-use approval
before passing the stored plan to execute(). No shell, generic scripting, DOM
access, simulated typing, app quitting or shortcut keys.
"""
from __future__ import annotations

import re
import subprocess
import sys
from urllib.parse import urlencode


# LaunchServices resolves only fixed bundle identifiers, never a spoken path.
_APPS = {
    "Safari": "com.apple.Safari", "Google Chrome": "com.google.Chrome",
    "Calculator": "com.apple.calculator", "Notes": "com.apple.Notes",
    "Calendar": "com.apple.iCal", "Reminders": "com.apple.reminders",
    "Maps": "com.apple.Maps", "Mail": "com.apple.mail", "Finder": "com.apple.finder",
    "Photos": "com.apple.Photos", "Preview": "com.apple.Preview",
    "Messages": "com.apple.MobileSMS", "Music": "com.apple.Music",
    "Pages": "com.apple.iWork.Pages", "Numbers": "com.apple.iWork.Numbers",
    "Keynote": "com.apple.iWork.Keynote", "TextEdit": "com.apple.TextEdit",
}
_ALIASES = {name.lower(): name for name in _APPS}
_ALIASES.update({"chrome": "Google Chrome", "text edit": "TextEdit"})
_SITES = {
    "google": "www.google.com", "youtube": "www.youtube.com", "gmail": "mail.google.com",
    "google maps": "maps.google.com", "google drive": "drive.google.com",
    "google calendar": "calendar.google.com", "google docs": "docs.google.com",
    "wikipedia": "www.wikipedia.org", "github": "github.com", "apple": "www.apple.com",
    "linkedin": "www.linkedin.com", "chatgpt": "chatgpt.com", "bbc": "www.bbc.com",
    "notion": "www.notion.so", "example.com": "example.com",
}
# Accept the same host names spoken as "youtube dot com", never arbitrary
# schemes, ports, paths, redirect query strings, credentials or local hosts.
for _host in tuple(_SITES.values()):
    _SITES[_host] = _SITES[_host.removeprefix("www.")] = _host

_BROWSER = r"(?:safari|(?:google )?chrome)"
_TAB = rf"(?:(?:a|one|another) )?(?:new |blank )?(?:(?P<tab_browser>{_BROWSER}) |browser )?tab"
_SEARCH = r"(?:(?:search|look) (?:the (?:web|internet) |google )?for|look up|google)"
_PREFIX = re.compile(r"(?:(?:can|could|would) you )?(?:please )?", re.I)
_PRIVATE = re.compile(
    r"\b(?:passwords?|passcodes?|api[ _-]?keys?|secrets?|tokens?|verification codes?|"
    r"one[ -]time (?:codes?|passwords?)|otp|pin|credit cards?|bank account|social security|"
    r"private keys?|credentials?|my (?:files?|emails?|inbox|contacts|notes|calendar|messages))\b"
    r"|@|://|[\\/#=<>;|]|(?:\d[ -]?){6}|[a-zA-Z0-9_-]{25,}", re.I
)
_CHAIN = re.compile(r"\b(?:then|(?:and|also) (?:open|close|send|delete|run|buy|book|pay|search|click))\b", re.I)


def _browser(name: str | None) -> str:
    return _ALIASES[(name or "safari").lower()]


def plan(text: str) -> dict | None:
    """Recognise one complete, explicit request after the optional assistant name."""
    if not isinstance(text, str) or not text.isprintable() or len(text) > 320:
        return None
    request = _PREFIX.sub("", " ".join(text.split()), count=1).rstrip(" .,?!")
    request = re.sub(r",? (?:please|lah|ah)$", "", request, flags=re.I)
    if re.match(r"(?:open|launch|start|create|visit|go to|take me to)\b", request, re.I):
        request = re.sub(r" on (?:my|this|the) mac(?:book)?$", "", request, flags=re.I)
    if not request:
        return None

    # An app name on its own is not a command. Avoid stealing in-app navigation
    # such as "show my calendar" and "open my notes".
    app = re.fullmatch(r"(?:open|launch|start) (?:the )?(?:apple )?(.+?)(?: app)?", request, re.I)
    if app and (name := _ALIASES.get(app[1].lower())):
        return {"kind": "app", "app": name, "title": f"Open {name}",
                "detail": f"Bring {name} to the front on this Mac."}

    # Handle "open Safari and ...", "... in Chrome", and "... in a new tab".
    target = request
    browser = None
    explicit_tab = False
    prefix = re.fullmatch(rf"(?:open|launch) ({_BROWSER})(?:,? and|,) (.+)", target, re.I)
    if prefix:
        browser, target = _browser(prefix[1]), prefix[2]
    # Both "in Chrome in a new tab" and "in a new tab in Chrome" are common.
    for _ in range(2):
        suffix = re.search(rf" (?:(?:in|on|using|with) (?P<browser>{_BROWSER})|in {_TAB})$", target, re.I)
        if not suffix:
            break
        requested = suffix["browser"] or suffix["tab_browser"]
        if requested:
            if browser is not None:
                return None
            browser = _browser(requested)
        if not suffix["browser"]:
            explicit_tab = True
        target = target[:suffix.start()]
    tab = re.fullmatch(
        rf"(?:open|create|start) {_TAB}(?: in (?P<browser>{_BROWSER}))?(?:(?:,? and|,) (?P<rest>.+))?",
        target, re.I,
    )
    if tab:
        for requested in (tab["tab_browser"], tab["browser"]):
            if requested:
                if browser is not None:
                    return None
                browser = _browser(requested)
        if not tab["rest"]:
            browser = browser or "Safari"
            return {"kind": "tab", "browser": browser, "new_tab": True,
                    "title": f"Open a blank tab in {browser}",
                    "detail": f"Create one new tab in {browser} on this Mac. No search or website."}
        target, explicit_tab = tab["rest"], True
    browser = browser or "Safari"
    where = f"a new {browser} tab" if explicit_tab else browser
    search = re.fullmatch(rf"{_SEARCH} (.+)", target, re.I)
    if search:
        query = search[1].strip()
        if not query or len(query) > 160 or _PRIVATE.search(query) or _CHAIN.search(query):
            return None
        return {"kind": "search", "browser": browser, "new_tab": explicit_tab, "query": query,
                "title": f"Search Google in {where}",
                "detail": f"Send “{query}” to Google Search and show the results on this Mac."}
    site = re.fullmatch(r"(?:open|visit|go to|take me to) (?:https://)?(.+?)/?", target, re.I)
    if site and (host := _SITES.get(site[1].lower().replace(" dot ", "."))):
        return {"kind": "site", "browser": browser, "new_tab": explicit_tab, "host": host,
                "title": f"Open {host}", "detail": f"Visit https://{host}/ in {where} on this Mac."}
    return None


# The URL is always a separate argv value. Chrome and Safari have different
# scripting dictionaries. Never target a current tab for navigation or close
# a tab by index, title or URL. A new browser window may be needed on launch.
_NEW_TAB = {
    "Safari": """
on run argv
    set targetURL to item 1 of argv
    tell application id "com.apple.Safari"
        activate
        if (count of windows) is 0 then
            make new document with properties {URL:targetURL}
        else
            tell front window
                set current tab to (make new tab with properties {URL:targetURL})
            end tell
        end if
    end tell
end run
""",
    "Google Chrome": """
on run argv
    set targetURL to item 1 of argv
    tell application id "com.google.Chrome"
        activate
        if (count of windows) is 0 then make new window
        tell front window
            make new tab with properties {URL:targetURL}
        end tell
    end tell
end run
""",
}


def execute(action: dict) -> dict:
    """Dispatch only the approved, server-held plan. Run on a worker thread."""
    if sys.platform != "darwin":
        return {"ok": False, "message": "This action needs the Mac running Monosapiens."}
    bad = {"ok": False, "message": "That action is unavailable. Please ask again."}
    if not isinstance(action, dict):
        return bad
    kind = action.get("kind")
    browser = action.get("browser")
    script = None
    if kind == "app":
        name = action.get("app")
        if not isinstance(name, str) or name not in _APPS:
            return bad
        args = ["/usr/bin/open", "-b", _APPS[name]]
        message = f"I asked your Mac to open {name}."
    elif kind in ("search", "site", "tab") and browser in ("Safari", "Google Chrome"):
        name = browser
        if kind == "search":
            query = action.get("query")
            if (not isinstance(query, str) or not query.strip() or not query.isprintable()
                    or len(query) > 160 or _PRIVATE.search(query) or _CHAIN.search(query)):
                return bad
            url = "https://www.google.com/search?" + urlencode({"q": query})
            message = f"I sent your search to {browser}."
        elif kind == "site":
            host = action.get("host")
            if host not in _SITES.values():
                return bad
            url = f"https://{host}/"
            message = f"I asked {browser} to open {host}."
        else:
            url = "about:blank"
            message = f"I opened a new tab in {browser}."
        if kind == "tab" or action.get("new_tab") is True:
            args = ["/usr/bin/osascript", "-", url]
            script = _NEW_TAB[browser]
        else:
            args = ["/usr/bin/open", "-b", _APPS[browser], url]
    else:
        return bad
    try:
        result = subprocess.run(args, input=script, capture_output=True, text=True, timeout=45, check=False)
    except subprocess.TimeoutExpired:
        return {"ok": False, "message": f"I couldn’t confirm that. Check {name} before trying again."}
    except OSError:
        return {"ok": False, "message": "Your Mac couldn’t start the action. Please try again."}
    if result.returncode == 0:
        return {"ok": True, "message": message}
    if script and any(code in (result.stderr or "") for code in ("-1743", "-1744")):
        return {"ok": False, "message": f"On your Mac, open System Settings → Privacy & Security → "
                f"Automation. Allow the requesting app to control {browser}, then try again."}
    if script:
        return {"ok": False, "message": f"I couldn’t confirm a new tab. Check {browser} and any Mac "
                "Automation prompt before trying again."}
    return {"ok": False, "message": f"I couldn’t open {name}. Check that it’s installed on this Mac."}
