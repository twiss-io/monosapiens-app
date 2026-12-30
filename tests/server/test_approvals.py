import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))

import approvals


def test_mode_defaults_to_smart_when_unset(tmp_path):
    f = tmp_path / "config.yaml"
    f.write_text("model:\n  default: x\n")
    assert approvals.read_mode(f) == "smart"
    assert approvals.read_mode(tmp_path / "missing.yaml") == "smart"


def test_write_mode_adds_block_and_keeps_the_rest(tmp_path):
    f = tmp_path / "config.yaml"
    f.write_text("# my comment\nmodel:\n  default: x\n")
    approvals.write_mode(f, "manual")
    text = f.read_text()
    assert "# my comment" in text and "default: x" in text
    assert approvals.read_mode(f) == "manual"


def test_write_mode_replaces_existing_mode_only(tmp_path):
    f = tmp_path / "config.yaml"
    f.write_text("approvals:\n  mode: smart\n  timeout: 300\nother: 1\n")
    approvals.write_mode(f, "off")
    assert approvals.read_mode(f) == "off"
    assert "timeout: 300" in f.read_text() and "other: 1" in f.read_text()
    assert "mode: 'off'" in f.read_text() or 'mode: "off"' in f.read_text()   # quoted: bare off is YAML false


def test_write_mode_rejects_unknown(tmp_path):
    import pytest
    with pytest.raises(ValueError):
        approvals.write_mode(tmp_path / "c.yaml", "yolo")


def test_written_config_is_private(tmp_path):
    f = tmp_path / "config.yaml"
    approvals.write_mode(f, "manual")
    if sys.platform != "win32":
        assert f.stat().st_mode & 0o777 == 0o600
        return
    # Windows st_mode cannot distinguish public files from private ones.
    # Read the actual DACL and assert only the owner receives access.
    import ctypes
    adv = ctypes.windll.advapi32
    size = ctypes.c_ulong()
    adv.GetFileSecurityW(str(f), 4, None, 0, ctypes.byref(size))
    sd = ctypes.create_string_buffer(size.value)
    assert adv.GetFileSecurityW(str(f), 4, sd, size.value, ctypes.byref(size))
    sddl = ctypes.c_wchar_p()
    assert adv.ConvertSecurityDescriptorToStringSecurityDescriptorW(sd, 1, 4, ctypes.byref(sddl), None)
    try:
        # AI records that inheritance was processed, P keeps the DACL
        # protected. Both forms have precisely one owner-only permission.
        assert sddl.value in ("D:P(A;;FA;;;OW)", "D:PAI(A;;FA;;;OW)")
    finally:
        ctypes.windll.kernel32.LocalFree(sddl)
    assert approvals.read_mode(f) == "manual"
