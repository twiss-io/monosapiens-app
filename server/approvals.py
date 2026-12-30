"""Hermes's approval mode for the Monosapiens profile (approvals.mode in its config.yaml).

  manual - ask the person before any risky command
  smart  - Hermes's reviewer model approves low-risk commands, asks about the rest (Hermes default here)
  off    - run everything without asking

Edits only the `mode:` line of the top-level `approvals:` block, so comments and the rest of the file survive.
Hermes reads its config live, so a change applies to the next command."""
from __future__ import annotations

import os
import re
from pathlib import Path

import yaml

MODES = ("manual", "smart", "off")
DEFAULT = "smart"


def read_mode(path: Path) -> str:
    try:
        data = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return DEFAULT
    mode = (data.get("approvals") or {}).get("mode", DEFAULT)
    if mode is False:            # YAML 1.1: bare off
        return "off"
    return mode if mode in MODES else DEFAULT


def _private_windows_file(path: Path) -> None:
    """Restrict the empty temporary file before writing any configuration."""
    import ctypes
    from ctypes import wintypes
    adv = ctypes.WinDLL("advapi32", use_last_error=True)
    convert = adv.ConvertStringSecurityDescriptorToSecurityDescriptorW
    convert.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, ctypes.POINTER(ctypes.c_void_p), ctypes.c_void_p]
    apply = adv.SetNamedSecurityInfoW
    apply.argtypes = [wintypes.LPWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                      ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
    descriptor = ctypes.c_void_p()
    # Protected DACL, full control only for the object's owner (OWNER RIGHTS).
    if not convert("D:P(A;;FA;;;OW)", 1, ctypes.byref(descriptor), None):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        present, defaulted, acl = wintypes.BOOL(), wintypes.BOOL(), ctypes.c_void_p()
        if not adv.GetSecurityDescriptorDacl(descriptor, ctypes.byref(present), ctypes.byref(acl),
                                             ctypes.byref(defaulted)) or not present.value or not acl.value:
            raise ctypes.WinError(ctypes.get_last_error())
        error = apply(str(path), 1, 0x80000004, None, None, acl, None)
        if error:
            raise ctypes.WinError(error)
    finally:
        ctypes.windll.kernel32.LocalFree(descriptor)


def write_mode(path: Path, mode: str) -> None:
    if mode not in MODES:
        raise ValueError(f"approval mode must be one of {', '.join(MODES)}")
    path = Path(path)
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    value = f"  mode: '{mode}'"
    start = next((i for i, l in enumerate(lines) if re.match(r"^approvals:\s*(#.*)?$", l)), None)
    if start is None:
        lines += ["approvals:", value]
    else:
        end = next((i for i in range(start + 1, len(lines)) if lines[i] and not lines[i][0].isspace() and not lines[i].startswith("#")), len(lines))
        hit = next((i for i in range(start + 1, end) if re.match(r"^\s+mode:", lines[i])), None)
        if hit is None:
            lines.insert(start + 1, value)
        else:
            lines[hit] = value
    import tempfile
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".approval-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            if os.name == "nt":
                _private_windows_file(Path(tmp))
            fh.write("\n".join(lines) + "\n")
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)
