"""Keep day summaries and questions about the assistant out of passive filing."""
from functools import wraps
from pathlib import Path
import re
import sys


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

    @wraps(start)
    def guarded(session_id, said):
        if not read_only_query(said):
            return start(session_id, said)

    guarded._cockpit_filing_guard = True
    filer.start = guarded
