"""Run Johannsen's Monosapiens profile in the pinned Hermes API gateway on this PC."""
from pathlib import Path
import json, os, sys, asyncio, secrets, socket, faulthandler, shutil

BASE = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full"
HOME = BASE / "home"
ROOT = HOME / ".hermes"
PROFILE = ROOT / "profiles" / "monosapiens"
VAULT = BASE / "Vault"
URL = "http://127.0.0.1:18644/v1"
MODEL = "qwen3.5-4b-instruct"


def install_cockpit_extensions(profile):
    """Sync only the bundled Windows plugin and the distribution-owned coach."""
    source = Path(__file__).resolve().parent
    profile = profile.resolve()
    files = [(source / "cockpit_tasks" / name, profile / "plugins/cockpit_tasks" / name)
             for name in ("plugin.yaml", "filing_guard.py", "__init__.py")]
    skill = source / "ms-coach/SKILL.md"
    if skill.is_file():
        files.append((skill, profile / "skills/monosapiens/ms-coach/SKILL.md"))
    for src, target in files:
        if target.resolve() != target:
            raise RuntimeError("The cockpit extension path must stay inside this profile.")
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists() or src.read_bytes() != target.read_bytes():
            shutil.copyfile(src, target)


def configure():
    if not (PROFILE / "plugins/monosapiens/plugin.yaml").is_file() or not (VAULT / ".system/vault.yaml").is_file():
        raise RuntimeError("Install the Monosapiens profile and provision its vault first.")
    # This process gets an isolated profile, no inherited cloud account credentials.
    for k in list(os.environ):
        if k.upper().endswith(("_API_KEY", "_TOKEN", "_KEY", "_SECRET", "_PROXY")) or k.upper().startswith(
                ("HERMES_", "OPENAI_", "ANTHROPIC_", "CLAUDE_", "GOOGLE_", "AZURE_", "AWS_", "TELEGRAM_", "DISCORD_")):
            os.environ.pop(k,None)
    # On Windows the CRT treats an IANA TZ variable as UTC. Keep the PC clock.
    os.environ.pop("TZ", None)
    os.environ.update(USERPROFILE=str(HOME), HOME=str(HOME), HERMES_HOME=str(ROOT),
          MONOSAPIENS_HOME=str(HOME / ".monosapiens"), MONOSAPIENS_VAULT=str(VAULT),
          MS_THREAD_FILE=str(HOME / ".monosapiens/chat/thread.jsonl"),
          JARVIS_SUMMON_URL="http://127.0.0.1:18765/api/summon", PYTHONUTF8="1",
          NO_PROXY="127.0.0.1,localhost", GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never",
          HERMES_NO_TELEMETRY="1", HERMES_SKIP_UPDATE_CHECK="1",
          VIRTUAL_ENV=sys.prefix, PATH=str(Path(sys.executable).parent)+os.pathsep+os.environ["PATH"])
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import native_settings
    native_settings.load_agent_keys(BASE)
    keys = json.loads((BASE / "private.json").read_text(encoding="utf-8-sig"))
    import yaml
    install_cockpit_extensions(PROFILE)
    # The default listener routes the profile's own key to /p/monosapiens.
    for where in (ROOT, PROFILE):
        dest=where / ".env"
        if not dest.exists():
            values={"OPENAI_BASE_URL":URL,"OPENAI_API_KEY":keys["model"],
                    "API_SERVER_KEY":keys["api"] if where==PROFILE else secrets.token_urlsafe(42)}
            if where==ROOT: values.update(API_SERVER_HOST="127.0.0.1",API_SERVER_PORT="18642")
            else: values.update(JARVIS_HUD_TOKEN=keys["hud"])
            with dest.open("x",encoding="utf-8",newline="\n") as f:
                for k,v in values.items(): f.write(k+"="+v+"\n")
        config=where/"config.yaml"
        original=yaml.safe_load(config.read_text(encoding="utf-8")) if config.exists() else {}
        if not original.get("model") or (original["model"].get("base_url")==URL and
                original["model"].get("default")=="qwen2.5-1.5b-instruct"):
            original.setdefault("plugins",{})["enabled"] = ["monosapiens"] if where==PROFILE else []
            original.update(model=dict(provider="custom",default=MODEL,base_url=URL,context_length=65536,
                            max_tokens=1024,streaming=True,api_mode="chat_completions"),
                agent=dict(max_turns=4),tools=dict(tool_search=dict(enabled=False)),
                timezone="Asia/Singapore",
                platform_toolsets={"api_server":["memory","monosapiens"] if where==PROFILE else ["memory"]},
                approvals=dict(mode="manual"),gateway=dict(multiplex_profiles=True),
                auxiliary={"monosapiens_extract":{"provider":"custom","base_url":URL,"model":MODEL}})
            config.write_text(yaml.safe_dump(original,allow_unicode=True,sort_keys=False),encoding="utf-8")
        if where == PROFILE and "monosapiens" not in original.get("plugins",{}).get("enabled",[]):
            raise RuntimeError("Enable the Monosapiens profile plugin first.")
        if original["model"].get("base_url")!=URL or set(original["platform_toolsets"]["api_server"])-{"memory","monosapiens","cockpit_tasks"}:
            raise RuntimeError("Unexpected model or agent tools in the test profile.")
        if where == PROFILE:
            changed=False
            # The extractor shares a local GPU with the foreground chat.
            extractor=original.setdefault("auxiliary",{}).setdefault("monosapiens_extract",{})
            if extractor.get("base_url")==URL and extractor.get("model") in (MODEL, "qwen2.5-1.5b-instruct"):
                extractor["model"]="monosapien-extract"
                changed=True
            if "timeout" not in extractor:
                extractor["timeout"]=120
                changed=True
            for group in [original["plugins"]["enabled"], original["platform_toolsets"]["api_server"]]:
                if "cockpit_tasks" not in group:
                    group.append("cockpit_tasks")
                    changed=True
            if changed:
                config.write_text(yaml.safe_dump(original,allow_unicode=True,sort_keys=False),encoding="utf-8")
    os.chdir(ROOT)
    import hermes_bootstrap
    import gateway.run
    return gateway.run

if __name__=="__main__":
    faulthandler.enable()
    with socket.socket() as check:
        if check.connect_ex(("127.0.0.1",18642))==0:
            raise SystemExit("A gateway is already listening on 18642.")
    run=configure()
    print("Starting Hermes on loopback for the Monosapiens profile.",flush=True)
    try:
        sys.exit(0 if asyncio.run(run.start_gateway()) else 1)
    except KeyboardInterrupt:
        pass
