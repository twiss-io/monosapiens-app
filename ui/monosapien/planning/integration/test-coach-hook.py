"""Exercise the Windows pre-LLM hook in a disposable profile without starting Hermes."""
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch


HERE = Path(__file__).resolve().parent


class Hooks:
    def __init__(self):
        self.hooks = {}
        self.tools = []

    def register_hook(self, name, callback):
        self.hooks[name] = callback

    def register_tool(self, **kw):
        self.tools.append(kw["name"])


def offline(event, args):
    if event in {"socket.connect", "socket.getaddrinfo"}:
        raise AssertionError("No network permitted in this test.")


def exercise(root):
    sys.path.insert(0, str(HERE))
    with patch.dict(os.environ, LOCALAPPDATA=str(root)):
        import native_gateway
    profile = root / "test-profile"
    personal = profile / "skills/personal/my-skill/SKILL.md"
    personal.parent.mkdir(parents=True)
    personal.write_text("User-authored content", encoding="utf-8")
    native_gateway.install_cockpit_extensions(profile)
    skill = profile / "skills/monosapiens/ms-coach/SKILL.md"
    source = HERE / "ms-coach/SKILL.md"
    assert skill.read_bytes() == source.read_bytes()
    sys.path.insert(0, str(profile / "plugins"))
    import cockpit_tasks
    assert Path(cockpit_tasks.__file__).is_relative_to(profile)
    hooks = Hooks()
    cockpit_tasks.register(hooks)
    assert hooks.tools == ["list_tasks", "save_task"]
    assert set(hooks.hooks) == {"pre_llm_call","post_llm_call"}
    assert hooks.hooks["post_llm_call"] is cockpit_tasks.answer_ready
    hook = hooks.hooks["pre_llm_call"]

    def context(message):
        return hook(platform="api_server", user_message=message, session_id="test")["context"]

    normal = context("Show my tasks")
    assert "save_task" in normal and "list_tasks" in normal
    assert "Answer briefly" not in normal and "begin with the sentence" not in normal
    assert "No tools" in context("Thinking out loud, tell me the trade-offs")
    assert "one open question" not in context("Thinking out loud, tell me the trade-offs")
    assert hook(platform="telegram", user_message="Coach me") is None
    assert hook(platform="cli", user_message="Plan my day") is None
    body = source.read_text(encoding="utf-8-sig").partition("\n---\n")[2].strip()
    assert body and body not in normal
    structured = ("Coach me on my learning goal for the next 4 weeks. My goal is “Complete a course”. "
                  "Give advice only. Leave scheduling, saving and sending to me.")
    requests = [structured, "Coach me", "Please be my career coach", "Plan my day", "Help me set a goal",
                "Hey, Monosapien, could you please start a new season?", "Let’s review my progress.",
                "Can you help me plan this week?", "What should I focus on today?",
                "I need help planning my day", "Help me break down my goal", "I want to start my first season",
                "Help me plan for tomorrow", "Plan my next 12 weeks",
                '[note: your previous spoken reply was cut off by the user after you said: "Hi"]\nCoach me']
    for message in requests:
        assert context(message) == normal + "\n\n" + body, message
    for message in ["Make a reminder to plan my day", "I met my running coach.", "Summarise my calendar",
                    "Please don’t coach me", "My appointment is next week", "Send Pat the note: Coach me",
                    "Add a task", "Show my day", "Open another skill", "", None, {"text": "Coach me"}]:
        assert context(message) == normal, message
    # A missing or invalid distribution file must not suppress the existing plugin.
    skill.unlink()
    assert context(structured) == normal
    for data in [b"---\nname: unrelated\n---\nOther skill", b"missing metadata", b"\xff", b"x" * 17000]:
        skill.write_bytes(data)
        assert context(structured) == normal
    native_gateway.install_cockpit_extensions(profile)
    assert context(structured) == normal + "\n\n" + body
    assert personal.read_text(encoding="utf-8") == "User-authored content"


if __name__ == "__main__":
    sys.addaudithook(offline)
    with tempfile.TemporaryDirectory() as folder:
        exercise(Path(folder).resolve())
    print("PASS Windows coach skill, explicit requests, preserved hooks, narrow tools and isolated profile")
