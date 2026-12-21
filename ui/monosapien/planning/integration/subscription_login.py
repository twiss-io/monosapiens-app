"""Run the installed Hermes browser login under the isolated Windows profile."""
import _thread
import os
import runpy
import signal
import sys
import threading


def main():
    # A double click or a closed launcher must not open a sign-in window.
    if sys.argv[1:] != ["300"] or sys.stdin.isatty() or os.read(0, 1) != b"1":
        return 1
    # The Windows venv executable is a redirector. Its interpreter owns the
    # loopback listener, so interrupt this interpreter on EOF from its parent.
    def watch():
        try:
            os.read(0, 1)
        finally:
            _thread.interrupt_main()

    signal.signal(signal.SIGINT, signal.default_int_handler)
    threading.Thread(target=watch, daemon=True).start()
    sys.argv = ["hermes", "auth", "add", "openai-codex", "--type", "oauth",
                "--browser", "--timeout", sys.argv[1], "--label", "Monosapien"]
    runpy.run_module("hermes_cli.main", run_name="__main__", alter_sys=True)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
