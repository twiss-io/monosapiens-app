"""Offline English voice for the Windows trial. All audio is 16 kHz mono PCM16.

Run this file once with --setup to fetch pinned Whisper dependencies. Use
setup_narrator.py to install the optional local neural voice. Normal turns
send data over local pipes only. No recording files or external service.
"""
from __future__ import annotations

import argparse
import atexit
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import threading
import time
import wave
import zipfile


ROOT = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Cockpit-Trial" / "speech"
SYSTEM = Path(os.environ["SystemRoot"]) / "System32"
SHELL = SYSTEM / "WindowsPowerShell" / "v1.0" / "powershell.exe"
CLI = ROOT / "whisper-b5907" / "whisper-cli.exe"
MODEL = ROOT / "ggml-base.en.bin"
VAD = ROOT / "ggml-silero-v6.2.0.bin"
RATE = 16_000
NARRATOR = ROOT.parent.parent / "Monosapiens-Full/narrator"
NODE = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "nodejs/node.exe"


class _Narrator:
    """One CPU worker per host. Keep the model warm across sentences."""

    def __init__(self):
        self.process = None
        self.lock = threading.Lock()
        self.wasm = False

    def _start(self):
        worker = NARRATOR / "narrator.mjs"
        if not worker.is_file() or not NODE.is_file():
            raise RuntimeError("Local neural speech is not installed.")
        # Never pass vault credentials, user-supplied node options or search
        # paths to the voice engine. Only stdin carries text to synthesize.
        env = {key: os.environ[key] for key in
               ("SystemRoot", "WINDIR", "ProgramFiles", "TEMP", "TMP", "NUMBER_OF_PROCESSORS")
               if key in os.environ}
        env["PATH"] = str(SYSTEM)
        self.process = subprocess.Popen(
            [NODE, worker, *(["--wasm"] if self.wasm else [])],
            cwd=NARRATOR, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW,
        )

    def _stop(self):
        process, self.process = self.process, None
        if process:
            if process.poll() is None:
                process.kill()
            process.wait(timeout=5)
            process.stdin.close()
            process.stdout.close()

    def close(self):
        with self.lock:
            self._stop()

    def _request(self, data, timeout):
        if self.process is None:
            self._start()
        process = self.process
        watchdog = threading.Timer(timeout, process.kill)
        watchdog.daemon = True
        watchdog.start()
        try:
            process.stdin.write(data)
            process.stdin.flush()
            header = process.stdout.read(4)
            if len(header) != 4:
                raise EOFError("Voice worker closed unexpectedly.")
            size = int.from_bytes(header, "little")
            if size > 150 * RATE * 2 or size % 2:
                raise RuntimeError("Unexpected voice frame.")
            pcm = process.stdout.read(size)
            if len(pcm) != size:
                raise EOFError("Voice reply interrupted.")
            return pcm
        finally:
            watchdog.cancel()
            watchdog.join()

    def speak(self, text):
        if len(text) > 1800:
            raise ValueError("Send at most one spoken paragraph at a time.")
        data = (json.dumps(text, ensure_ascii=False) + "\n").encode("utf-8")
        # Bound queueing when a long reply is interrupted by another request.
        if not self.lock.acquire(timeout=12):
            raise RuntimeError("The local voice is busy.")
        try:
            if self.process and self.process.poll() is not None:
                self._stop()
            fresh = self.process is None
            timeout = min(75, max(25, len(text) * .24))
            started = time.monotonic()
            try:
                pcm = self._request(data, timeout)
            except (EOFError, BrokenPipeError):
                # Fall back to WASM only on a failed native initialization.
                # Do not retry a slow request or a failed in-flight turn.
                self._stop()
                if self.wasm or not fresh or time.monotonic()-started > 8:
                    raise RuntimeError("The local voice worker stopped.") from None
                self.wasm = True
                pcm = self._request(data, timeout)
            if not pcm:
                raise RuntimeError("The local voice could not read this line.")
            return pcm
        except (EOFError, OSError, subprocess.SubprocessError, RuntimeError) as exc:
            self._stop()
            raise RuntimeError("Local neural speech unavailable.") from exc
        finally:
            self.lock.release()


_narrator = _Narrator()
atexit.register(_narrator.close)


def synthesize_neural(text: str) -> bytes:
    """Speak via the offline Kokoro voice, failing explicitly if unavailable."""
    text = " ".join(text.split())
    return _narrator.speak(text) if text else b""

# Read the message as data, never as part of the command. System.Speech uses
# the current user's installed Windows voice without opening an audio device.
_TTS = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()))
$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$pcm = [IO.MemoryStream]::new()
try {
    $fmt = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,'Sixteen','Mono')
    $voice.SetOutputToAudioStream($pcm,$fmt)
    $voice.Speak($text)
    $voice.SetOutputToNull()
    $pcm.WriteTo([Console]::OpenStandardOutput())
} finally {
    $pcm.Dispose()
    $voice.Dispose()
}
"""


def synthesize(text: str) -> bytes:
    """Use the same voice as the welcome, with the Windows voice as backup."""
    text = " ".join(text.split())
    if not text:
        return b""
    try:
        return synthesize_neural(text)
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
        return _windows_voice(text)


def _windows_voice(text: str) -> bytes:
    result = subprocess.run(
        [SHELL, "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", _TTS],
        input=base64.b64encode(text.encode("utf-8")), capture_output=True,
        timeout=30, check=True, creationflags=subprocess.CREATE_NO_WINDOW,
    )
    if not result.stdout or len(result.stdout) % 2:
        raise RuntimeError("Windows did not produce a voice reply.")
    return result.stdout


def transcribe(pcm: bytes) -> str:
    """Transcribe a finished microphone turn. An empty result means no speech."""
    if len(pcm) % 2:
        raise ValueError("Incomplete PCM16 frame.")
    if len(pcm) < RATE // 2 or not any(pcm):
        return ""
    if not all(p.is_file() for p in (CLI, MODEL, VAD)):
        raise RuntimeError("Local speech files are missing. Run win_speech.py --setup.")
    wav = io.BytesIO()
    with wave.open(wav, "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(RATE)
        stream.writeframes(pcm)
    result = subprocess.run(
        [CLI, "-m", MODEL, "--vad", "-vm", VAD, "-l", "en", "-np", "-nt",
         "-sns", "-nf", "-otxt", "-of", "-", "-f", "-"],
        input=wav.getvalue(), cwd=CLI.parent, capture_output=True, check=True,
        timeout=75, creationflags=subprocess.CREATE_NO_WINDOW,
    )
    return " ".join(result.stdout.decode("utf-8").split())


def _fetch(path: Path, url: str, sha: str) -> Path:
    def verify(file: Path) -> bool:
        with file.open("rb") as src:
            return hashlib.file_digest(src, "sha256").hexdigest() == sha

    if path.is_file():
        if not verify(path):
            raise RuntimeError(f"Unexpected contents in {path}. Existing file preserved.")
        return path
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        part = Path(tmp) / "download"
        subprocess.run(
            [SYSTEM / "curl.exe", "-q", "-fsSL", "--proto", "=https",
             "--retry", "2", "--max-time", "360", url, "-o", part], check=True,
        )
        if not verify(part):
            raise RuntimeError(f"Download failed integrity check for {path.name}.")
        part.rename(path)
    return path


def setup() -> None:
    """Install dependencies in the user's trial folder without system changes."""
    ROOT.mkdir(parents=True, exist_ok=True)
    archive = _fetch(
        ROOT / "whisper-bin-x64-b5907.zip",
        "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip",
        "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b",
    )
    _fetch(
        MODEL,
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/"
        "5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en.bin",
        "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002",
    )
    _fetch(
        VAD,
        "https://huggingface.co/ggml-org/whisper-vad/resolve/"
        "9ffd54a1e1ee413ddf265af9913beaf518d1639b/ggml-silero-v6.2.0.bin",
        "2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987",
    )
    # Keep the Microsoft runtime beside this CLI. No global install or PATH edit.
    packages = [
        ("vc14_runtime", "14.52.37029-h0e191be_46",
         "8291fefd950b3cab8770327ce3db243bb9c6cbe9a4fb9e635dd260bb2bb514d7",
         ["msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"]),
        ("vcomp14", "14.52.37029-h54d7a3b_46",
         "a4f93f374563607c7411bd1538e49bcfee42f82fb07bfd7891cb692937aafff8",
         ["vcomp140.dll"]),
    ]
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        dest = Path(tmp)
        with zipfile.ZipFile(archive) as z:
            for name in z.namelist():
                if re.fullmatch(r"Release/(ggml[\w-]*\.dll|whisper\.dll|whisper-cli\.exe)", name):
                    (dest / Path(name).name).write_bytes(z.read(name))
        for pkg, version, sha, files in packages:
            path = _fetch(ROOT / f"{pkg}.conda",
                          f"https://conda.anaconda.org/conda-forge/win-64/{pkg}-{version}.conda", sha)
            with zipfile.ZipFile(path) as z:
                tar = z.extract(f"pkg-{pkg}-{version}.tar.zst", dest)
            subprocess.run([SYSTEM / "tar.exe", "-xf", tar, "-C", dest, *files], check=True)
        CLI.parent.mkdir(exist_ok=True)
        for src in [*dest.glob("*.dll"), dest / CLI.name]:
            target = CLI.parent / src.name
            if not target.exists():
                src.rename(target)
            elif target.read_bytes() != src.read_bytes():
                raise RuntimeError(f"Unexpected local file {target}. Existing file preserved.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--setup", action="store_true")
    args = parser.parse_args()
    if args.setup:
        setup()
    example = "Today I met Daniel Lee for lunch. Please follow up tomorrow."
    result = transcribe(synthesize(example))
    print(result)
    if "daniel lee" not in result.lower() or "follow up tomorrow" not in result.lower():
        raise RuntimeError("The generated speech test could not be transcribed accurately.")
    if transcribe(bytes(2 * RATE)):
        raise RuntimeError("Silence was transcribed as speech.")
