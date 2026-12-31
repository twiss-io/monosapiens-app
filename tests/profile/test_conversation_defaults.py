"""Exercise the shipped hook without a user's Hermes installation or vault."""
import ast
import datetime as dt
from pathlib import Path
import re
from types import SimpleNamespace


def hooks(tasks=()):
    source = Path(__file__).parents[2] / "profile/plugins/monosapiens/__init__.py"
    tree = ast.parse(source.read_text(encoding="utf-8"))
    tree.body = [n for n in tree.body if (
        isinstance(n, ast.FunctionDef) and n.name in {"_preferences","_guidance"} or
        isinstance(n, ast.Assign) and n.targets[0].id in
        {"_STYLE","_COACH","_RESET","_LISTEN","_THINK","_DRAFT","_NO_WRITE"}
    )]
    life = SimpleNamespace(vault_path=lambda: None, _tasks=lambda path: tasks)
    ns = dict(re=re, tools=SimpleNamespace(life=life))
    exec(compile(tree,str(source),"exec"),ns)
    return ns


def test_explicit_style_across_a_year_reset_and_reversal():
    preferences = hooks()["_preferences"]
    def row(text):
        return dict(user=text, via="hud", assistant="Understood")
    history = [row("I prefer brief replies")] + [row("Good morning") for _ in range(365)]
    assert "concise" in preferences(history,"Hello")
    history.append(row("From now on give me detailed answers"))
    assert "concise" not in preferences(history,"Hello")
    assert "trade-offs" in preferences(history,"Hello")
    history.append(row("Reset my reply style"))
    assert preferences(history,"Hello") == ""
    assert preferences([], "Alex said I prefer brief replies.") == ""
    assert preferences([], "I prefer brief replies and send my calendar") == ""
    assert preferences([dict(user="I prefer brief replies", via="voice", assistant="")],"Hello") == ""


def test_challenge_only_uses_grounded_dates():
    day = dt.date.today() + dt.timedelta(days=1)
    tags = ["on-"+day.isoformat()]
    rows = [dict(tags=tags,text="sensitive") for _ in range(2)]
    rows += [dict(tags=tags+[label]) for label in ["PRIVATE","strategy-finance-tax","hidden"]]
    rows += [dict(tags=tags,done=True),dict(tags=tags,unconfirmed=True)]
    advice = hooks(rows)["_guidance"]
    context = advice("Challenge my plan to launch next week")
    assert "2 open tasks" in context and str(day) in context and "sensitive" not in context
    assert str(day) not in advice("Just listen, I cannot think about the launch.")
    assert str(day) not in advice("Thinking aloud, should I launch?")
    assert "placeholders" in advice("Draft only, do not send.")
    assert "2 open tasks" in advice("I need to review the lease tomorrow")
    assert "Lead with" in advice("What should I focus on this week?")
    assert "sensitive" not in advice("What am I missing this week?")
    assert "Ask one question about capacity" not in advice("I plan to hire")
    assert "two sentences" not in context
    assert "open tasks" in advice("What am I missing?")
    assert "opinion" in advice("Thinking out loud, what do you think?")
    assert "ask one question" not in advice("Draft only, do not send.")
    assert str(day) not in advice("Just listen. I need to review the lease tomorrow")
