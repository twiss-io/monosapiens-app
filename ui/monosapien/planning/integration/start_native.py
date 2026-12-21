"""Start the isolated Windows backend on demand. Never enable remote access automatically."""
import argparse, ctypes, json, os, socket, subprocess, sys, time
from pathlib import Path

import psutil, requests

BASE = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full"
HERE = Path(__file__).resolve().parent
RUNTIMES = {"model":BASE.parent/"Monosapiens-Cockpit-Trial/venv",
            "gateway":BASE/"agent314","host":BASE/"venv"}
SERVICES = {"model":18644, "gateway":18642, "host":18765}
client = requests.Session()
client.trust_env=False

def owners(port):
    return [x for x in psutil.net_connections(kind="tcp") if x.status=="LISTEN" and x.laddr.port==port]

def status(name, timeout):
    port=SERVICES[name]
    alive=owners(port)
    if not alive:return False
    script="native_"+name+".py"
    for service in alive:
        if service.laddr.ip!="127.0.0.1" or not service.pid:
            raise RuntimeError(f"Unexpected listener on port {port}.")
        p=psutil.Process(service.pid)
        if not any(Path(s).name==script and (Path(p.cwd())/s).resolve()==(HERE/script).resolve() for s in p.cmdline()):
            raise RuntimeError(f"Port {port} is in use by another program.")
    key=json.loads((BASE/"private.json").read_text(encoding="utf-8-sig"))
    path={"model":"/v1/models","host":"/api/native/health","gateway":"/p/monosapiens/v1/toolsets"}[name]
    headers=({"X-Jarvis-Token":key["hud"]} if name=="host" else
             {"Authorization":"Bearer "+key["api" if name=="gateway" else "model"]})
    try:
        r=client.get(f"http://127.0.0.1:{port}"+path,headers=headers,timeout=timeout,allow_redirects=False)
        if r.status_code!=200:return False
        data=r.json()
        if name=="gateway":return any(t["name"]=="monosapiens" and t["enabled"] for t in data["data"])
        if name=="model":
            return any(m.get("id")=="qwen3.5-4b-instruct" for m in data.get("data",[]))
        return data.get("native") and data.get("vault")
    except (requests.RequestException,KeyError,ValueError):
        return False

def start(name):
    exe=RUNTIMES[name]/"Scripts/python.exe"
    script=HERE/("native_"+name+".py")
    if not owners(SERVICES[name]):
        print(f"Starting {name}...",flush=True)
        with (BASE/(name+".launch.log")).open("ab") as log:
            proc=subprocess.Popen([str(exe),"-I","-B","-X","utf8",str(script)], cwd=BASE, stdin=subprocess.DEVNULL,
                         stdout=log,stderr=log,creationflags=subprocess.CREATE_NO_WINDOW)
    else:proc=None
    until=time.monotonic()+125
    while time.monotonic()<until:
        if status(name,5):
            print(name.capitalize()+" ready.",flush=True)
            return
        if proc and proc.poll() is not None:break
        time.sleep(1)
    raise RuntimeError("Unable to verify "+name+". Check the local Monosapiens-Full runtime logs.")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--devices",action="store_true",help="Open the desktop pairing window")
    parser.add_argument("--check",action="store_true",help="Test running services without launching any")
    args=parser.parse_args()
    for component in SERVICES:
        if args.check:
            ok=status(component,8)
            print(component,"ready" if ok else "unavailable")
            if not ok:sys.exit(1)
        else:start(component)
    if not args.check:
        subprocess.run([sys.executable,"-I","-B","-X","utf8",str(HERE/"native_host.py"),"--open",
                        *(["--devices"] if args.devices else [])],check=True)
