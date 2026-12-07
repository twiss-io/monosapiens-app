"""Print "<voice_id>\t<name>" for a ready-made voice on this ElevenLabs account.
Reads the key from the .env file given as the only argument, so it never appears on a command line."""
import sys
import requests

key = ""
for line in open(sys.argv[1], encoding="utf-8"):
    if line.startswith("ELEVENLABS_API_KEY="):
        key = line.split("=", 1)[1].strip()
if not key:
    sys.exit(1)
r = requests.get("https://api.elevenlabs.io/v1/voices", headers={"xi-api-key": key}, timeout=15)
if r.status_code != 200:
    sys.exit(f"ElevenLabs answered {r.status_code}: check the API key")
voices = r.json().get("voices", [])
# Prefer a voice the person made or saved; else a ready-made one. Calm, clear narrators first.
order = {"cloned": 0, "generated": 0, "professional": 1, "premade": 2}
voices.sort(key=lambda v: order.get(v.get("category"), 3))
if voices:
    print(f'{voices[0]["voice_id"]}\t{voices[0].get("name", "ElevenLabs voice")}')
