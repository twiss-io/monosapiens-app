"""Separate lookups and explicit contact corrections from passive extraction."""
from functools import wraps
from pathlib import Path
import re
import sys
from contextvars import ContextVar
from threading import Event, Lock
from time import monotonic
from weakref import WeakValueDictionary

# The Windows model has one generation queue. Reserve the first pass for
# the answer. The original filer still enqueues the receipt synchronously
# and copies this context into its ordered worker. Never wait under a vault lock.
_priority = ContextVar("ms_answer_priority", default=None)
_pending = WeakValueDictionary()
_guard = Lock()


def answer_ready(session_id="", **_):
    with _guard:
        ready = _pending.pop(session_id, None)
    if ready is not None:
        ready.set()


def _yield_to_answer():
    priority = _priority.get()
    if priority:
        ready, deadline = priority
        # Cancellation and old hosts might never deliver post_llm_call.
        ready.wait(max(0., deadline - monotonic()))



# A full utterance, never a keyword search. If there is any extra information
# (a name, a correction, a second instruction), pass the original turn through.
_READ_ONLY = re.compile(
    r"(?:(?:hey|hi) )?(?:monosapiens? )?(?:(?:can|could|would) you )?(?:please )?"
    r"(?:"
    r"(?:show(?: me)?|walk me through|tell me about|pull up|open|recap|summari[sz]e) (?:my day|today)"
    r"|(?:(?:show(?: me)?|open|give me|pull up|read me) )?(?:(?:my|the|a|an) )?(?:"
    r"(?:daily|morning|evening|today's) (?:overview|briefing|recap|summary|highlights|key points)"
    r"|(?:overview|briefing|recap|summary|highlights|key points) (?:for|of) (?:my day|today)|overview)"
    r"|how(?:'s| is| was) my day(?: going)?|how does my day look|how did my day go|what happened today"
    r"|what(?:'s| is) my day like|what does my day look like"
    r"|what(?:'s| is) on (?:(?:my (?:schedule|calendar|agenda|plate) )?(?:for )?today|my (?:schedule|calendar|agenda|plate))"
    r"|what (?:are|were) (?:my |the )?(?:priorities|highlights|key points) (?:for )?today"
    r"|(?:what|which) (?:(?:open|pending|outstanding|overdue) )?(?:tasks|to-?dos|reminders) "
    r"(?:do i have(?: left)?|are (?:still )?(?:open|pending|outstanding|overdue|left))"
    r"|(?:what are|show(?: me)?|list|read(?: me)?|pull up) (?:all )?my "
    r"(?:(?:open|pending|outstanding|overdue|remaining) )?(?:tasks|to-?dos|reminders|task list)"
    r"(?: (?:for )?(?:today|tomorrow|this week))?"
    r"|today at a glance|brief me on (?:my day|today)"
    r"|who are you|what are you called|what should i call you"
    r"|(?:what(?:'s| is)|tell me) your (?:name|version|system(?: prompt| version)?|model(?: name| version)?)"
    r"|(?:what|which) (?:ai model|language model|model|llm|version|system) "
    r"(?:are you(?: currently)?(?: using| running(?: on)?| based on)?|is (?:currently )?(?:being used|in use|running))"
    r"(?: (?:right )?now)?"
    r")(?: please)?"
)


def read_only_query(said):
    if not isinstance(said, str):
        return False
    if said.startswith("Coach me on my ") and "Give advice only. Leave scheduling, saving and sending to me." in said:
        return True
    # Voice prepends this single metadata line when the user interrupts a reply.
    text = re.sub(r'^\[note: your previous spoken reply was cut off by the user after you said: "[^\r\n]*"\]\r?\n',
                  "", said, count=1)
    text = " ".join(text.casefold().replace("’", "'").replace(",", " ").split()).strip(" .?!")
    return bool(_READ_ONLY.fullmatch(text))


_CADENCE = r"(weekly|monthly|quarterly|yearly)"
_CORRECTION = re.compile(
    r"(?:correction for ([^\W\d_][\w'’\-]*(?: [^\W\d_][\w'’\-]*){1,5})[.,:] +"
    r"(?:please )?(?:change|update) (?:his|her|their)|"
    r"(?:please )?(?:change|update) ([^\W\d_][\w'’\-]*(?: [^\W\d_][\w'’\-]*){1,5})['’]s)"
    r" (?:catch[- ]up |contact )?(?:cadence|frequency) from " + _CADENCE + r" to " + _CADENCE + r"[.!]?",
    re.IGNORECASE)


def _correction(said):
    if not isinstance(said,str) or len(said)>300:
        return None
    m = _CORRECTION.fullmatch(" ".join(said.split()))
    if not m:
        return None
    return ((m[1] or m[2]).casefold(), m[3].casefold(), m[4].casefold())


def _contact_change(idx, requested):
    name, previous, target = requested
    matches = [e for e in idx.entities if e["type"] == "person"
               and str(e["fields"].get("name", "")).casefold() == name]
    if (len(matches) != 1 or matches[0]["fields"].get("cadence") != previous
            or idx.find(matches[0]["name"], "person") is not matches[0]):
        return {"entries":[],"questions":["Please confirm the full contact name and their current catch-up frequency."]}
    return {"entries":[{"type":"person","name":matches[0]["name"],"fields":{"cadence":target},"source":"you"}]}


def _guard_corrections(filer):
    # Keep the shipped logging, forget rules and atomic merge. Resolve the name
    # and check the original cadence inside the filer's existing write lock.
    original = filer.extract
    apply = filer.apply
    # The current filer grounds the extraction before entering its lock.
    # Use an empty extraction with a private type, unique to each request.
    class ContactCorrection(dict):
        pass

    class Extractor:
        def __getattr__(self, name):
            return getattr(original, name)

        def extract(self, *args, **kwargs):
            if not kwargs.get("creates") and _correction(kwargs.get("said")):
                return ContactCorrection(entries=[], questions=[])
            _yield_to_answer()
            return original.extract(*args, **kwargs)

    @wraps(apply)
    def checked(v, result, *, said, today=None, onboarding=None):
        if isinstance(result, ContactCorrection):
            result = _contact_change(filer.entities.Index(v), _correction(said))
            onboarding = None
        return apply(v, result, said=said, today=today, onboarding=onboarding)

    filer.apply = checked
    filer.extract = Extractor()


def guard_passive_filing():
    """Adapt only the sibling plugin's background entry point, in this process.

    Hermes loads plugins in registration order. If Monosapiens loads first its
    filer is already here at register(). Otherwise our pre_llm_call runs first.
    Never import the filer ahead of its owner or modify another profile's code.
    """
    filer = sys.modules.get("filer")
    start = getattr(filer, "start", None)
    if not callable(start) or getattr(start, "_cockpit_filing_guard", False):
        return
    expected = Path(__file__).resolve().parents[1] / "monosapiens" / "filer.py"
    if Path(getattr(filer, "__file__", "") or "").resolve() != expected:
        return
    _guard_corrections(filer)

    @wraps(start)
    def guarded(session_id, said):
        if read_only_query(said):
            return
        if not session_id:
            return start(session_id, said)
        ready = Event()
        with _guard:
            prior = _pending.get(session_id)
            if prior is not None:
                prior.set()
            _pending[session_id] = ready
        token = _priority.set((ready, monotonic() + 8.0))
        try:
            return start(session_id, said)
        finally:
            _priority.reset(token)

    guarded._cockpit_filing_guard = True
    filer.start = guarded
