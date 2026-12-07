"""Monosapiens plugin: HUD control, the XP ledger, and one conversation across HUD, voice and Telegram."""
import logging

from . import schemas, thread, tools

log = logging.getLogger(__name__)
# Places that share the one conversation. The HUD and voice reach Hermes through its API server;
# the voice server records those exchanges itself (it knows typed from spoken).
SHARED = {"telegram", "api_server"}


def _before_answer(session_id="", platform="", turn_id="", user_message="", **_):
    """Hand Monosapiens what was said in the other places, so it's one conversation. A phone
    message is also put on the HUD right away, before the (sometimes slow) reply."""
    if platform not in SHARED:
        return None
    if platform == "telegram" and turn_id:
        try:
            thread.append(thread.THREAD, "telegram", session_id, user_message, "", turn=turn_id)
        except Exception:
            log.warning("monosapiens: couldn't record a phone message", exc_info=True)
    try:
        ctx = thread.context_for(session_id, thread.read(thread.THREAD))
    except Exception:  # never block a reply over this
        log.warning("monosapiens: shared thread unreadable", exc_info=True)
        return None
    return {"context": ctx} if ctx else None


def _after_answer(session_id="", platform="", turn_id="", user_message="", assistant_response="", **_):
    """Record Telegram exchanges so the HUD shows them and the desk knows about them."""
    if platform != "telegram" or not assistant_response:
        return
    try:
        thread.append(thread.THREAD, "telegram", session_id, user_message, assistant_response, turn=turn_id)
    except Exception:
        log.warning("monosapiens: couldn't record a Telegram exchange", exc_info=True)


def register(ctx):
    for name, schema in schemas.ALL.items():
        ctx.register_tool(name=name, toolset="monosapiens", schema=schema, handler=getattr(tools, name))
    ctx.register_hook("pre_llm_call", _before_answer)
    ctx.register_hook("post_llm_call", _after_answer)
