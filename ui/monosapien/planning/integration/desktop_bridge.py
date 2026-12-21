"""No arguments from web content. The one-use launcher URL only goes to the parent pipe."""
import contextlib
from pathlib import Path
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import start_native as runtime


def run():
    if sys.argv[1:] == ["--restart-host"]:
        # The previous host has already requested a graceful shutdown. Never
        # terminate a process or claim a port that belongs to another program.
        limit = time.monotonic() + 120
        while runtime.owners(runtime.SERVICES["host"]):
            if time.monotonic() > limit:
                raise TimeoutError()
            time.sleep(.35)
        runtime.start("host")
        return
    if sys.argv[1:] != ["--launch"] or sys.stdout.isatty():
        raise ValueError("Only the desktop launcher can request a ticket.")
    import native_host
    with contextlib.redirect_stdout(sys.stderr):
        for service in runtime.SERVICES:
            runtime.start(service)
    print(native_host.ORIGIN+"/_open#"+native_host.open_ticket(native_host.load_keys()[0]), flush=True)


if __name__ == "__main__":
    run()
