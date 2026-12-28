"""Check the real Hermes reply hook without loading a vault or starting the filer."""
import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch


class GuidanceHooks(unittest.TestCase):
    def setUp(self):
        source = Path(__file__).resolve().parents[2] / "profile/plugins/monosapiens/__init__.py"
        spec = importlib.util.spec_from_file_location("test_profile_hooks", source)
        self.plugin = importlib.util.module_from_spec(spec)
        self.filer = types.SimpleNamespace(LAST_ASKED={})
        stubs = {spec.name: self.plugin, "filer": self.filer}
        for name in ("schemas", "thread", "tools"):
            stubs[f"{spec.name}.{name}"] = types.ModuleType(name)
        with patch.dict(sys.modules, stubs):
            spec.loader.exec_module(self.plugin)

    def test_only_visible_question_reaches_next_extraction(self):
        question = "Which two evenings work for you?"
        for tail in ('<ms-next>{"action":"time"}</ms-next>', "<ms-ne", "&lt;ms-next&gt;broken",
                     "```json\n<ms-next>broken\n```", "<ms-next>" + "x" * 1900):
            with self.subTest(tail=tail[:30]):
                self.plugin._after_answer("s", "api_server", assistant_response=question + "\n" + tail)
                self.assertEqual(self.filer.LAST_ASKED["s"], question)

    def test_plain_reply_limit_and_metadata_only(self):
        self.plugin._after_answer("s", "api_server", assistant_response="a" * 1600)
        self.assertEqual(self.filer.LAST_ASKED["s"], "a" * 1500)
        self.plugin._after_answer("s", "api_server", assistant_response="<ms-next>{}</ms-next>")
        self.assertFalse(self.filer.LAST_ASKED.get("s"))
        self.plugin._after_answer("elsewhere", "other", assistant_response="Private reply")
        self.assertNotIn("elsewhere", self.filer.LAST_ASKED)


if __name__ == "__main__":
    unittest.main()
