"""Offline account handoff tests. Never load a user profile or run real Hermes."""
from concurrent.futures import ThreadPoolExecutor
import io
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import native_dashboard as dashboard


class Worker:
    def __init__(self):
        self.stdin = io.BytesIO()
        self.code = None

    def poll(self):
        return self.code

    def wait(self, timeout):
        assert self.stdin.closed and timeout > 0
        self.code = 130
        return self.code


def state_checks():
    start = dashboard.subscription_login_start
    status = dashboard.subscription_login_status
    cancel = dashboard.subscription_login_cancel
    with patch.object(dashboard, "account_models", return_value={}) as catalog, \
            patch.object(dashboard, "_callback_available", return_value=False) as free, \
            patch.object(dashboard, "_login", Worker()) as other, \
            patch.object(dashboard.subprocess, "Popen", side_effect=lambda *a, **k: Worker()) as launch:
        assert status() == cancel() == "idle"
        assert start() == "busy"
        catalog.return_value = {"openai-codex": ["fake-model"]}
        assert start() == status() == cancel() == "connected"
        launch.assert_not_called()
        catalog.return_value = {"hermes-anthropic": ["another-fake-model"]}
        free.return_value = True
        with ThreadPoolExecutor(4) as pool:
            assert list(pool.map(lambda _: start(), range(8))) == ["pending"] * 8
        launch.assert_called_once()
        args, kwargs = launch.call_args
        assert args[0] == [dashboard.EXE, "-I", "-B", "-X", "utf8", dashboard._subscription_script, "300"]
        assert kwargs["cwd"] == dashboard.PROFILE
        assert kwargs["env"]["HERMES_HOME"] == str(dashboard.PROFILE)
        assert kwargs["stdin"] == subprocess.PIPE and kwargs["stdout"] == kwargs["stderr"] == subprocess.DEVNULL
        assert kwargs["creationflags"] == subprocess.CREATE_NO_WINDOW
        assert dashboard._subscription_worker.stdin.getvalue() == b"1"
        assert status() == "pending" and cancel() == status() == "cancelled"
        assert not other.stdin.closed
        assert start() == "pending"
        dashboard._subscription_worker.code = 0
        assert status() == "failed", "Process exit alone should never confirm a grant"
        assert start() == "pending"
        dashboard._subscription_started -= 301
        dashboard._subscription_worker.code = 1
        assert status() == "expired"
        assert start() == "pending"
        dashboard._subscription_started -= 331
        assert status() == "pending" and dashboard._subscription_worker.stdin.closed
        dashboard._subscription_worker.code = 130
        assert status() == "expired"
        assert start() == "pending"
        dashboard._subscription_worker.code = 0
        catalog.return_value = {"openai-codex": ["fake-model"]}
        assert cancel() == status() == "connected"
        catalog.return_value = {}
        assert status() == "idle"
        launch.side_effect = FileNotFoundError("Simulated missing CLI")
        assert start() == status() == "failed"


def pipe_check():
    # Only the script under test runs. Reject Hermes imports, network access
    # and child processes, then replace the CLI dispatcher with an inert loop.
    code = """
import runpy, sys, time
def guard(event, args):
    if event.startswith(('socket.', 'subprocess.', 'os.startfile')) or (
        event == 'import' and str(args[0]).startswith('hermes')):
        raise AssertionError('Unexpected external access')
sys.addaudithook(guard)
def fake(name, **kw):
    assert name == 'hermes_cli.main' and kw['run_name'] == '__main__'
    assert sys.argv[1:] == ['auth','add','openai-codex','--type','oauth','--browser',
                           '--timeout','300','--label','Monosapien']
    print('waiting', flush=True)
    for _ in range(50):
        time.sleep(.1)
runpy.run_module = fake
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name='__main__')
"""
    command = [sys.executable, "-I", "-B", "-X", "utf8", "-c", code, dashboard._subscription_script, "300"]
    redirected = dict(creationflags=subprocess.CREATE_NO_WINDOW, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    stopped = subprocess.run(command, input=b"", timeout=8, **redirected)
    assert stopped.returncode == 1 and not stopped.stdout
    with subprocess.Popen(command, stdin=subprocess.PIPE, **redirected) as child:
        child.stdin.write(b"1")
        child.stdin.flush()
        assert child.stdout.readline().strip() == b"waiting"
        child.stdin.close()
        assert child.wait(timeout=5) == 130


if __name__ == "__main__":
    state_checks()
    pipe_check()
    print("PASS isolated ChatGPT browser launcher, profile, duplicate guard, cancellation, expiry and verified status")
