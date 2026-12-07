"""Set a few values in server/config/server.yaml without losing its comments.

    python configure.py server.yaml --hermes-url URL --key-env NAME --vault PATH --voice-id ID

Only the given options change. Each edit targets `key:` inside its `section:` block.
"""
import argparse
import re
import sys
from pathlib import Path


def set_key(text: str, section: str, key: str, value: str) -> str:
    """Replace `key: ...` inside `section:`; add the key (or the section) if missing."""
    m = re.search(rf"^{section}:[^\n]*\n((?:[ \t]+[^\n]*\n|\n)*)", text, flags=re.M)
    if not m:
        return text.rstrip("\n") + f"\n\n{section}:\n  {key}: {value}\n"
    block = m.group(1)
    line = re.compile(rf"^([ \t]+){key}:[ \t]*([^#\n]*?)([ \t]*#[^\n]*)?$", flags=re.M)
    if line.search(block):
        new_block = line.sub(lambda g: f"{g.group(1)}{key}: {value}{g.group(3) or ''}", block, count=1)
    else:
        new_block = f"  {key}: {value}\n" + block
    return text[:m.start(1)] + new_block + text[m.end(1):]


ap = argparse.ArgumentParser()
ap.add_argument("config")
ap.add_argument("--hermes-url")
ap.add_argument("--key-env")
ap.add_argument("--vault")
ap.add_argument("--voice-id")
ap.add_argument("--voice-name", default="Monosapiens")
a = ap.parse_args()

p = Path(a.config)
t = p.read_text(encoding="utf-8")
if a.hermes_url:
    t = set_key(t, "hermes", "base_url", a.hermes_url)
    t = set_key(t, "hermes", "conversation", "monosapiens-main")
    t = set_key(t, "hermes", "session_key", "monosapiens:user:main")
if a.key_env:
    t = set_key(t, "hermes", "api_key_env", a.key_env)
if a.vault:
    t = set_key(t, "monosapiens", "vault", a.vault)
if a.voice_id:
    if not re.fullmatch(r"[A-Za-z0-9]{10,40}", a.voice_id):
        sys.exit("voice id should be letters and numbers only, as shown on the ElevenLabs voice page")
    t = set_key(t, "voice", "voice_id", a.voice_id)
    name = re.sub(r'[^A-Za-z0-9 ._-]', '', a.voice_name)[:40] or "Monosapiens"
    t = set_key(t, "voice", "voice_name", f'"{name}"')
p.write_text(t, encoding="utf-8")
print(f"updated {p}")
