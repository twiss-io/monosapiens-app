#!/usr/bin/env bash
# Monosapiens installer for macOS: Python, voice server, Hermes, the Monosapiens
# profile, the vault, and a login service. Safe to run again: every stage checks
# what is already done and skips it.
#
#   install/install.sh                    run every stage, asking questions in the terminal
#   install/install.sh --manifest         print the stage list as JSON (used by the app)
#   install/install.sh --stage NAME       run one stage
#   install/install.sh --stage NAME --json   ... and end with one JSON result line
#   --non-interactive                     never prompt; answers come from env vars:
#       MS_ELEVENLABS_API_KEY, MS_ELEVENLABS_VOICE_ID   (voice; leave unset to skip)
#       MS_MOVE_OLD_VAULT=1                (allow moving a non-Monosapiens ~/monosapiens aside)
#       MS_REPLACE_PORT=1                  (allow stopping another voice server on port 8765)
#       MS_MODEL_PROVIDER, MS_MODEL         (model step: provider the person just signed in to)
#   MS_DRY_RUN=1                          walk through the stages without changing anything
#
# Nothing here prints or logs secret values.
set -u

REPO="$(cd "$(dirname "$0")/.." && pwd)"
SERVER="$REPO/server"
MS_HOME="${MONOSAPIENS_HOME:-$HOME/.monosapiens}"
VAULT="${MONOSAPIENS_VAULT:-$HOME/monosapiens}"
VENV="$SERVER/.venv"
LOG="$HOME/Library/Logs/monosapiens-install.log"
UV_VERSION="0.13.5"
PY_VERSION="3.12"
PROFILE="${MS_PROFILE:-monosapiens}"
API_PORT="${MS_API_PORT:-8642}" # Hermes's one shared gateway; each profile lives under /p/<name>/
_hp="$(grep -s '^API_SERVER_PORT=' "$HOME/.hermes/.env" | cut -d= -f2-)"; [ -n "$_hp" ] && [ -z "${MS_API_PORT:-}" ] && API_PORT="$_hp"
HERMES_URL="http://127.0.0.1:$API_PORT/p/$PROFILE"
VOICE_PORT="8765"
LABEL="com.monosapiens.voice"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
HERMES_INSTALL_URL="https://hermes-agent.nousresearch.com/install.sh"

STAGES=(preflight uv python packages hermes profile model gateway config voice certs whisper vault service verify)
title() {
  case "$1" in
    preflight) echo "Checking this Mac" ;;           uv) echo "Getting the Python installer" ;;
    python) echo "Installing Python $PY_VERSION" ;;  packages) echo "Installing voice packages" ;;
    hermes) echo "Installing Hermes" ;;              profile) echo "Installing the Monosapiens profile" ;;
    model) echo "Connecting an AI model" ;;          gateway) echo "Starting the Monosapiens agent" ;; config) echo "Writing settings" ;;
    voice) echo "Connecting your voice (ElevenLabs)" ;; certs) echo "Creating the HUD certificate" ;;
    whisper) echo "Downloading the speech model" ;;  vault) echo "Creating your vault" ;;
    service) echo "Starting Monosapiens at login" ;; verify) echo "Checking everything works" ;;
  esac
}

JSON=0; INTERACTIVE=1; ONLY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --manifest)
      printf '{"stages":['; sep=""
      for s in "${STAGES[@]}"; do printf '%s{"id":"%s","title":"%s"}' "$sep" "$s" "$(title "$s")"; sep=","; done
      printf ']}\n'; exit 0 ;;
    --stage) ONLY="${2:-}"; shift ;;
    --json) JSON=1 ;;
    --non-interactive) INTERACTIVE=0 ;;
    -h|--help) sed -n 2,17p "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
[ -t 0 ] || INTERACTIVE=0

mkdir -p "$MS_HOME/bin" "$(dirname "$LOG")"
export PATH="$MS_HOME/bin:$HOME/.local/bin:$PATH"
UV="$MS_HOME/bin/uv"

# Answers the person left in ~/.monosapiens/elevenlabs.env (env vars win). Values never printed.
if [ -f "$MS_HOME/elevenlabs.env" ]; then
  while IFS='=' read -r k v; do
    v="$(printf '%s' "$v" | tr -d ' \r"'"'"'')"
    case "$k" in MS_ELEVENLABS_API_KEY|MS_ELEVENLABS_VOICE_ID)
      [ -z "${!k:-}" ] && [ -n "$v" ] && export "$k=$v" ;;
    esac
  done < <(grep -E '^MS_ELEVENLABS_[A-Z_]+=' "$MS_HOME/elevenlabs.env")
fi

log()  { printf '%s  %s\n' "$(date '+%H:%M:%S')" "$*" | tee -a "$LOG" >&2; }
done_() { STAGE_MSG="$*"; return 0; }
fail()  { STAGE_MSG="$*"; return 1; }   # use as: { fail "why"; return; }
ask()  { # ask "question" -> 0 for yes
  [ "$INTERACTIVE" = 1 ] || return 1
  printf '%s [y/N] ' "$1" >&2; read -r a; [[ "$a" =~ ^[Yy] ]]
}
envset() { # envset FILE KEY VALUE: add or replace one line, file stays 600
  local f="$1" k="$2" v="$3"; touch "$f"; chmod 600 "$f"
  if grep -q "^$k=" "$f"; then
    /usr/bin/sed -i '' "s|^$k=.*|$k=$v|" "$f"
  else
    printf '%s=%s\n' "$k" "$v" >> "$f"
  fi
}
envhas() { [ -f "$1" ] && grep -q "^$2=." "$1"; }
token() { "$VENV/bin/python" -c "import secrets,sys;print(sys.argv[1]+secrets.token_urlsafe(24))" "${1:-}" 2>/dev/null \
          || printf '%s%s\n' "${1:-}" "$(/usr/bin/openssl rand -hex 24)"; }
port_owner() { /usr/sbin/lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1; }

# ------------------------------------------------------------------ stages
# ---- service helpers: launchd won't always start what we ask, so check and nudge ----
voice_start() { # (re)load the voice server's login service and make sure it actually runs
  launchctl bootout "gui/$(id -u)" "$PLIST" >/dev/null 2>&1 || true
  for _ in $(seq 1 20); do launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || break; sleep 0.5; done   # bootout is asynchronous
  launchctl bootstrap "gui/$(id -u)" "$PLIST" >>"$LOG" 2>&1 || return 1
  launchctl kickstart "gui/$(id -u)/$LABEL" >>"$LOG" 2>&1 || true    # a fresh bootstrap can stay loaded but never run
}
DASH_LABEL="com.monosapiens.dashboard"
DASH_PLIST="$HOME/Library/LaunchAgents/$DASH_LABEL.plist"
dashboard_start() { # Hermes's own web dashboard on 127.0.0.1:9119, every Hermes setting; the HUD proxies it on :9443
  local hermes_bin; hermes_bin="$(command -v hermes)" || return 1
  cat > "$DASH_PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$DASH_LABEL</string>
  <key>ProgramArguments</key><array><string>$hermes_bin</string><string>-p</string><string>$PROFILE</string><string>dashboard</string><string>--no-open</string><string>--host</string><string>127.0.0.1</string><string>--port</string><string>9119</string></array>
  <key>RunAtLoad</key><true/>
  <!-- \`hermes dashboard\` starts one machine-wide dashboard in the background and exits ("already running"
       when it is), so launchd can't watch the process: re-run it every 5 minutes to restart it if it died. -->
  <key>StartInterval</key><integer>300</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/monosapiens-dashboard.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/monosapiens-dashboard.log</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$HOME/.monosapiens/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
</dict></plist>
PLIST
  launchctl bootout "gui/$(id -u)" "$DASH_PLIST" >/dev/null 2>&1 || true
  for _ in $(seq 1 20); do launchctl print "gui/$(id -u)/$DASH_LABEL" >/dev/null 2>&1 || break; sleep 0.5; done
  launchctl bootstrap "gui/$(id -u)" "$DASH_PLIST" >>"$LOG" 2>&1 || return 1
  launchctl kickstart "gui/$(id -u)/$DASH_LABEL" >>"$LOG" 2>&1 || true
}
gateway_up() { # restart Hermes's gateway and wait until it answers for the profile ($1 = bearer key, $2 = url)
  hermes gateway restart >>"$LOG" 2>&1 || true
  local code=""
  for i in $(seq 1 90); do
    code="$(/usr/bin/curl -s -o /dev/null -w '%{http_code}' --max-time 2 -H "Authorization: Bearer $1" "$2/v1/capabilities")"
    [ "$code" = 200 ] && return 0
    # the gateway's KeepAlive only revives a crash, not a clean exit, so a restart can leave it stopped
    if [ "$i" = 10 ] || [ "$i" = 40 ]; then pgrep -f "hermes.*gateway" >/dev/null 2>&1 || hermes gateway start >>"$LOG" 2>&1 || true; fi
    sleep 1
  done
  echo "$code"; return 1
}

stage_preflight() {
  [ "$(uname -s)" = Darwin ] || { fail "This installer is for macOS."; return; }
  local major; major="$(sw_vers -productVersion | cut -d. -f1)"
  [ "$major" -ge 12 ] || { fail "macOS 12 or newer is needed (this Mac has $(sw_vers -productVersion))."; return; }
  local free_gb; free_gb=$(df -g "$HOME" | awk 'NR==2{print $4}')
  [ "$free_gb" -ge 3 ] || { fail "Need about 3 GB free; only ${free_gb} GB available."; return; }
  /usr/bin/curl -fsI --max-time 10 https://pypi.org >/dev/null || { fail "No internet connection (couldn't reach pypi.org)."; return; }
  done_ "macOS $(sw_vers -productVersion) on $(uname -m), ${free_gb} GB free."
}

stage_uv() {
  if [ -x "$UV" ] && "$UV" --version 2>/dev/null | grep -q "$UV_VERSION"; then { done_ "uv $UV_VERSION already installed."; return; }; fi
  log "Downloading uv $UV_VERSION"
  /usr/bin/curl -LsSf "https://astral.sh/uv/$UV_VERSION/install.sh" \
    | env UV_INSTALL_DIR="$MS_HOME/bin" UV_NO_MODIFY_PATH=1 INSTALLER_NO_MODIFY_PATH=1 sh >>"$LOG" 2>&1 \
    || { fail "Couldn't download uv. See $LOG."; return; }
  [ -x "$UV" ] || { fail "uv didn't install where expected ($UV)."; return; }
  done_ "uv $UV_VERSION installed in $MS_HOME/bin."
}

stage_python() {
  if [ -x "$VENV/bin/python" ] && "$VENV/bin/python" -c "import sys;assert sys.version_info[:2]==(3,12)" 2>/dev/null; then
    { done_ "Python $("$VENV/bin/python" -V | cut -d' ' -f2) ready."; return; }
  fi
  log "Installing Python $PY_VERSION (private copy, system Python untouched)"
  "$UV" python install "$PY_VERSION" >>"$LOG" 2>&1 || { fail "Python install failed. See $LOG."; return; }
  "$UV" venv --python "$PY_VERSION" "$VENV" >>"$LOG" 2>&1 || { fail "Couldn't create the Python environment. See $LOG."; return; }
  done_ "Python $("$VENV/bin/python" -V | cut -d' ' -f2) ready."
}

stage_packages() {
  log "Installing packages (torch is large; this can take a few minutes)"
  "$UV" pip install --python "$VENV/bin/python" -r "$SERVER/requirements.txt" >>"$LOG" 2>&1 \
    || { fail "Package install failed. See $LOG."; return; }
  "$UV" pip install --python "$VENV/bin/python" --no-deps "realtimestt==1.2.0" >>"$LOG" 2>&1 \
    || { fail "RealtimeSTT install failed. See $LOG."; return; }
  "$VENV/bin/python" -c "import sys;sys.modules['pyaudio']=None;from RealtimeSTT import AudioToTextRecorder;import fastapi,faster_whisper,qrcode" >>"$LOG" 2>&1 \
    || { fail "Packages installed but don't import. See $LOG."; return; }
  done_ "All voice packages installed."
}

stage_hermes() {
  if command -v hermes >/dev/null 2>&1; then { done_ "Hermes already installed."; return; }; fi
  log "Installing Hermes from $HERMES_INSTALL_URL"
  /usr/bin/curl -fsSL "$HERMES_INSTALL_URL" | bash -s -- --non-interactive >>"$LOG" 2>&1 \
    || { fail "Hermes install failed. See $LOG, or install the Hermes app and run this again."; return; }
  command -v hermes >/dev/null 2>&1 || { fail "Hermes installed but 'hermes' isn't on PATH yet. Open a new terminal and run this again."; return; }
  done_ "Hermes installed."
}

stage_profile() {
  if hermes profile list 2>/dev/null | grep -qw "$PROFILE"; then
    log "Updating the $PROFILE profile from this repo"
    hermes profile install "$REPO/profile" --name "$PROFILE" --force -y >>"$LOG" 2>&1 || { fail "Profile update failed. See $LOG."; return; }
  else
    hermes profile install "$REPO/profile" --name "$PROFILE" -y >>"$LOG" 2>&1 || { fail "Profile install failed. See $LOG."; return; }
  fi
  hermes -p "$PROFILE" plugins enable "$PROFILE" >>"$LOG" 2>&1 || { fail "Couldn't enable the Monosapiens tools. See $LOG."; return; }
  # plugin tools (entity_get, log_event, hud_open…) must be visible every turn, not behind tool search
  hermes -p "$PROFILE" config set tools.tool_search.enabled off >>"$LOG" 2>&1 || true
  # Hermes improves itself in the background (memory every ~10 messages, skills every ~10 tool steps). The
  # product's skills are versioned in this repo and replaced on every install, so lock them: lessons go to
  # personal/ms-learned instead, which is the person's own and never overwritten.
  for s in "$REPO"/profile/skills/monosapiens/*/; do
    hermes -p "$PROFILE" curator lock "$(basename "$s")" >>"$LOG" 2>&1 || true
  done
  local learned="$HOME/.hermes/profiles/$PROFILE/skills/personal/ms-learned"
  if [ ! -f "$learned/SKILL.md" ]; then
    mkdir -p "$learned" && cp "$REPO/profile/personal/ms-learned/SKILL.md" "$learned/SKILL.md"
  fi
  # The profile carries only Monosapiens's skills (plus Google's, below); stop Hermes updates seeding its bundled ones
  hermes -p "$PROFILE" skills opt-out >>"$LOG" 2>&1 || true
  # Where updates come from (install/update.sh): this checkout, when it is one
  [ -d "$REPO/.git" ] && { mkdir -p "$MS_HOME"; echo "$REPO" > "$MS_HOME/source"; }
  # older installs used readable cron ids that Hermes's jobs API rejects; rename them (idempotent)
  python3 "$REPO/install/migrate_cron_ids.py" "$HOME/.hermes/profiles/$PROFILE/cron/jobs.json" >>"$LOG" 2>&1 || true
  for j in ca1e5c000001 0b5e7ed00001 5e3e9d000001 3c1f0e000001 bac0b0000001; do hermes -p "$PROFILE" cron resume "$j" >>"$LOG" 2>&1 || true; done
  # Google: Hermes's own google-workspace add-on, copied in on its own (the profile carries no
  # other bundled skills), plus its libraries. Optional: a problem here never stops the install.
  . "$REPO/install/hermes-python.sh"
  local gsrc="$HERMES_AGENT/skills/productivity/google-workspace" gdst="$HOME/.hermes/profiles/$PROFILE/skills/productivity/google-workspace"
  if [ -d "$gsrc" ] && [ -n "$HERMES_PY" ]; then
    mkdir -p "$gdst" && rsync -a --delete "$gsrc/" "$gdst/"
    HERMES_HOME="$HOME/.hermes/profiles/$PROFILE" "$HERMES_PY" -I -c 'import sys,runpy; sys.path.insert(0, sys.argv[1]); import hermes_bootstrap; sys.argv=[sys.argv[2], "--install-deps"]; runpy.run_path(sys.argv[0], run_name="__main__")' \
      "$HERMES_AGENT" "$gdst/scripts/setup.py" >>"$LOG" 2>&1 || log "  (Google libraries didn't install; Connect Google will retry them)"
  else
    log "  (Hermes's Google add-on not found; Connect Google won't be available)"
  fi
  # Your Mac's apps: Hermes's own Apple and computer-use skills (the profile skips its other bundled skills),
  # and computer use for the HUD and voice too (Hermes leaves it out of the API server by default).
  # Each action inside an app still asks first; the two macOS permissions are granted in Setup or Settings.
  for s in apple/apple-notes apple/apple-reminders apple/imessage apple/findmy productivity/maps autonomous-ai-agents/computer-use; do
    if [ -d "$HERMES_AGENT/skills/$s" ]; then
      mkdir -p "$HOME/.hermes/profiles/$PROFILE/skills/$s" && rsync -a --delete "$HERMES_AGENT/skills/$s/" "$HOME/.hermes/profiles/$PROFILE/skills/$s/"
    fi
  done
  hermes -p "$PROFILE" config set platform_toolsets.api_server '["hermes-api-server", "computer_use"]' >>"$LOG" 2>&1 || true
  bash "$REPO/install/computer-use.sh" ensure >>"$LOG" 2>&1 || log "  (computer use didn't install; apps can still be opened)"
  done_ "Profile '$PROFILE' installed: 10 skills + Mac app skills, 12 tools, computer use, calendar, wiki, nightly sweep and noticed jobs on."
}

# ---- model: which AI the agent thinks with. Sign-in lives in the profile's own Hermes
# auth.json (installed profiles don't share the default one); this step picks provider + model.
# If nothing is signed in it fails with needs=signin, and the app shows its sign-in screen.
default_model() {
  case "$1" in
    openai-codex|openai-api) echo "gpt-6.2-sol" ;;
    anthropic)  echo "claude-opus-5-5" ;;            # typing: the strongest; voice gets Sonnet (below)
    openrouter) echo "anthropic/claude-opus-5.5" ;;
    nous)       echo "z-ai/glm-5.3" ;;               # Hermes's own free-tier default
  esac
}
provider_label() {
  case "$1" in
    openai-codex) echo "ChatGPT" ;; anthropic) echo "Claude" ;; openrouter) echo "OpenRouter" ;;
    openai-api) echo "OpenAI API" ;; nous) echo "Nous Portal" ;; *) echo "$1" ;;
  esac
}
signed_in() { hermes -p "$PROFILE" auth list 2>/dev/null | grep -E '^[a-z0-9-]+ \([0-9]+ credentials?\)' | cut -d' ' -f1; }
pget() { hermes -p "$1" config get "$2" 2>/dev/null | tail -1; }   # empty when unset
set_model() { # provider model [base_url]
  hermes -p "$PROFILE" config set model.provider "$1" >>"$LOG" 2>&1 || return 1
  # Hermes ships provider SDKs as extras; without this a Claude sign-in can't answer (ImportError: anthropic)
  [ "$1" = anthropic ] && { hermes pm install --extra anthropic >>"$LOG" 2>&1 || log "  (couldn't add the Anthropic library; see the log)"; }
  hermes -p "$PROFILE" config set model.default "$2" >>"$LOG" 2>&1 || return 1
  if [ -n "${3:-}" ]; then hermes -p "$PROFILE" config set model.base_url "$3" >>"$LOG" 2>&1
  else hermes -p "$PROFILE" config unset model.base_url >>"$LOG" 2>&1 || true; fi
}
use() { set_model "$@" || { fail "Couldn't save the model choice. See $LOG."; return; }; done_ "Thinking with $(provider_label "$1") · $2."; }

stage_model() {
  hermes profile list 2>/dev/null | grep -qw "$PROFILE" || { fail "Run the profile stage first."; return; }
  local have p; have="$(signed_in)"
  is_in() { printf '%s\n' "$have" | grep -qx "$1"; }
  if [ -n "${MS_MODEL_PROVIDER:-}" ]; then            # the app just signed in to this one
    p="$MS_MODEL_PROVIDER"
    is_in "$p" || { NEEDS=signin; fail "Sign-in to $(provider_label "$p") didn't finish. Try again."; return; }
    use "$p" "${MS_MODEL:-$(default_model "$p")}"; return
  fi
  p="$(pget "$PROFILE" model.provider)"               # already chosen earlier
  if [ -n "$p" ] && [ "$p" != auto ] && is_in "$p"; then
    done_ "Thinking with $(provider_label "$p") · $(pget "$PROFILE" model.default)."; return
  fi
  p="$(pget default model.provider)"                  # reuse what the default profile uses
  if [ -n "$p" ] && is_in "$p"; then
    local m; m="$(pget default model.default)"
    use "$p" "${m:-$(default_model "$p")}" "$(pget default model.base_url)"; return
  fi
  for p in openai-codex anthropic openrouter openai-api nous; do
    is_in "$p" && { use "$p" "$(default_model "$p")"; return; }
  done
  if [ "$INTERACTIVE" = 1 ]; then                     # terminal: Hermes's own picker signs in + picks
    log "No AI model signed in yet. Opening Hermes's model picker…"
    hermes -p "$PROFILE" model </dev/tty >/dev/tty 2>&1
    p="$(pget "$PROFILE" model.provider)"
    [ -n "$p" ] && [ "$p" != auto ] && { done_ "Thinking with $(provider_label "$p") · $(pget "$PROFILE" model.default)."; return; }
  fi
  NEEDS=signin; fail "Sign in to an AI model so Monosapiens can think."
}

stage_gateway() {
  # Hermes runs ONE gateway per Mac (owned by the default profile) that serves every profile.
  # Monosapiens is reached through it at /p/monosapiens/. We switch on its HTTP API and start it.
  hermes profile list 2>/dev/null | grep -qw "$PROFILE" || { fail "Run the profile stage first."; return; }
  local henv="$HOME/.hermes/.env" penv="$HOME/.hermes/profiles/$PROFILE/.env"
  envset "$henv" API_SERVER_ENABLED true
  envhas "$henv" API_SERVER_PORT || envset "$henv" API_SERVER_PORT "$API_PORT"
  API_PORT="$(grep '^API_SERVER_PORT=' "$henv" | cut -d= -f2-)"; HERMES_URL="http://127.0.0.1:$API_PORT/p/$PROFILE"
  envhas "$henv" API_SERVER_KEY || envset "$henv" API_SERVER_KEY "$(token)"
  # leftovers from the old one-gateway-per-profile layout would fight the shared gateway
  [ -f "$penv" ] && /usr/bin/sed -i '' -E '/^API_SERVER_(ENABLED|PORT)=/d' "$penv"
  envset "$penv" MONOSAPIENS_VAULT "$VAULT"
  # requests under /p/monosapiens/ are checked against the PROFILE's own key
  envhas "$penv" API_SERVER_KEY || envset "$penv" API_SERVER_KEY "$(token)"
  hermes config set gateway.multiplex_profiles true >>"$LOG" 2>&1 || true
  # the voice server uses the monosapiens profile's key
  local key; key="$(grep '^API_SERVER_KEY=' "$penv" | cut -d= -f2-)"
  envset "$SERVER/.env" MS_API_SERVER_KEY "$key"
  envhas "$SERVER/.env" JARVIS_HUD_TOKEN || envset "$SERVER/.env" JARVIS_HUD_TOKEN "$(token ms-)"
  hermes gateway install --if-missing --start-on-login --no-start-now >>"$LOG" 2>&1 || true
  local code
  if code="$(gateway_up "$key" "$HERMES_URL")"; then done_ "Monosapiens agent running at $HERMES_URL."; return; fi
  fail "Hermes didn't answer for the monosapiens profile (HTTP ${code:-none}). See $LOG."
}

stage_config() {
  local cfg="$SERVER/config/server.yaml"
  [ -f "$cfg" ] || cp "$SERVER/config/server.example.yaml" "$cfg"
  "$VENV/bin/python" "$REPO/install/configure.py" "$cfg" \
      --hermes-url "$HERMES_URL" --key-env MS_API_SERVER_KEY --vault "$VAULT" >>"$LOG" 2>&1 \
    || { fail "Couldn't write $cfg. See $LOG."; return; }
  # Voice answers on Claude Sonnet when the profile is signed in to Claude (~2 s to first word
  # vs ~18 s through ChatGPT's tool lookups); otherwise voice uses the profile's own model.
  if [ -n "${MS_VOICE_PROVIDER+x}" ]; then          # the app's choice ("" = same as typing)
    /usr/bin/sed -i '' -E "s|^(  voice_provider:).*|\1 ${MS_VOICE_PROVIDER:-\"\"}|; s|^(  voice_model:).*|\1 ${MS_VOICE_MODEL:-\"\"}|" "$cfg"
  elif signed_in | grep -qx anthropic; then
    /usr/bin/sed -i '' -E 's/^(  voice_provider:).*/\1 anthropic/; s/^(  voice_model:).*/\1 claude-sonnet-5-5/' "$cfg"
  else
    /usr/bin/sed -i '' -E 's/^(  voice_provider:).*/\1 ""/; s/^(  voice_model:).*/\1 ""/' "$cfg"
  fi
  done_ "Settings written to server/config/server.yaml."
}

stage_voice() {
  local envf="$SERVER/.env" cfg="$SERVER/config/server.yaml"
  local key="${MS_ELEVENLABS_API_KEY:-}" vid="${MS_ELEVENLABS_VOICE_ID:-}"
  if [ -z "$key" ] && ! envhas "$envf" ELEVENLABS_API_KEY && [ "$INTERACTIVE" = 1 ]; then
    printf 'ElevenLabs API key (Enter to skip; Monosapiens will reply in text only): ' >&2
    read -rs key; echo >&2
  fi
  [ -n "$key" ] && envset "$envf" ELEVENLABS_API_KEY "$key"
  if [ -z "$vid" ] && [ "$INTERACTIVE" = 1 ] && grep -q "YOUR_ELEVENLABS_VOICE_ID" "$cfg"; then
    printf 'ElevenLabs voice ID (from the voice page, Enter to skip): ' >&2; read -r vid
  fi
  [ -n "$vid" ] && "$VENV/bin/python" "$REPO/install/configure.py" "$cfg" --voice-id "$vid" >>"$LOG" 2>&1
  if [ -z "$vid" ] && envhas "$envf" ELEVENLABS_API_KEY && grep -q "YOUR_ELEVENLABS_VOICE_ID" "$cfg"; then
    # Key but no voice: ask ElevenLabs which voices this account has and take a ready-made one.
    local pick; pick="$("$VENV/bin/python" "$REPO/install/pick_voice.py" "$envf" 2>>"$LOG")"
    if [ -n "$pick" ]; then
      "$VENV/bin/python" "$REPO/install/configure.py" "$cfg" --voice-id "${pick%%	*}" --voice-name "${pick#*	}" >>"$LOG" 2>&1
      log "Picked the ElevenLabs voice '${pick#*	}' (change voice_id in server.yaml any time)"
    fi
  fi
  if envhas "$envf" ELEVENLABS_API_KEY && ! grep -q "YOUR_ELEVENLABS_VOICE_ID" "$cfg"; then
    done_ "ElevenLabs connected ($(grep -m1 'voice_name:' "$cfg" | sed -E 's/.*voice_name: *"?([^"]*)"?.*/\1/'))."
  else
    done_ "Skipped: no ElevenLabs key/voice yet. Listening works; spoken replies are off until you add them."
  fi
}

stage_certs() {
  if [ -f "$SERVER/certs/cert.pem" ] && [ -f "$SERVER/certs/key.pem" ]; then { done_ "Certificate already exists."; return; }; fi
  bash "$SERVER/scripts/make-certs.sh" >>"$LOG" 2>&1 || { fail "Certificate creation failed. See $LOG."; return; }
  done_ "Certificate created (the browser needs HTTPS for the microphone)."
}

stage_whisper() {
  local model; model="$("$VENV/bin/python" -c "import yaml,sys;print(yaml.safe_load(open(sys.argv[1]))['stt']['model'])" "$SERVER/config/server.yaml" 2>/dev/null || echo small.en)"
  log "Fetching Whisper model $model (about 0.5 GB the first time)"
  "$VENV/bin/python" -c "from faster_whisper import WhisperModel;import sys;WhisperModel(sys.argv[1],device='cpu',compute_type='int8')" "$model" >>"$LOG" 2>&1 \
    || { fail "Speech model download failed. See $LOG."; return; }
  done_ "Speech model '$model' ready."
}

stage_vault() {
  if [ -f "$VAULT/.system/vault.yaml" ]; then { done_ "Vault already at $VAULT."; return; }; fi
  if [ -f "$VAULT/vault.yaml" ]; then   # an older vault: tidy it into pillars/ and library/ (backs up first)
    MONOSAPIENS_VAULT="$VAULT" "$VENV/bin/python" "$REPO/profile/scripts/ms_init_vault.py" >>"$LOG" 2>&1 || { fail "Vault tidy-up failed. See $LOG."; return; }
    done_ "Vault at $VAULT tidied into pillars/ and library/."; return
  fi
  if [ -e "$VAULT" ] && [ -n "$(ls -A "$VAULT" 2>/dev/null)" ]; then
    local aside="$VAULT-before-monosapiens-$(date +%Y%m%d-%H%M)"
    if [ "${MS_MOVE_OLD_VAULT:-}" = 1 ] || ask "$VAULT already exists and isn't a Monosapiens vault. Move it to $(basename "$aside") (nothing is deleted)?"; then
      mv "$VAULT" "$aside" || { fail "Couldn't move $VAULT aside."; return; }
      log "Moved old folder to $aside"
    else
      { fail "$VAULT already exists. Move it, or rerun with MS_MOVE_OLD_VAULT=1 to move it aside automatically."; return; }
    fi
  fi
  MONOSAPIENS_VAULT="$VAULT" "$VENV/bin/python" "$REPO/profile/scripts/ms_init_vault.py" >>"$LOG" 2>&1 || { fail "Vault creation failed. See $LOG."; return; }
  done_ "Vault created at $VAULT."
}

stage_service() {
  local owner; owner="$(port_owner "$VOICE_PORT")"
  if [ -n "$owner" ] && ! launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
    local what; what="$(ps -o command= -p "$owner" | cut -c1-80)"
    if [ "${MS_REPLACE_PORT:-}" = 1 ] || ask "Another voice server is using port $VOICE_PORT ($what). Stop it and use Monosapiens instead?"; then
      for old in "$HOME"/Library/LaunchAgents/com.jarvis.voice*.plist; do
        [ -f "$old" ] && launchctl bootout "gui/$(id -u)" "$old" >>"$LOG" 2>&1 || true
      done
      kill "$owner" 2>/dev/null; sleep 2
    else
      { fail "Port $VOICE_PORT is in use by: $what"; return; }
    fi
  fi
  mkdir -p "$(dirname "$PLIST")"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$VENV/bin/python</string><string>$SERVER/server.py</string></array>
  <key>WorkingDirectory</key><string>$SERVER</string>
  <key>ProcessType</key><string>Interactive</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>SoftResourceLimits</key><dict><key>NumberOfFiles</key><integer>8192</integer></dict>
  <key>HardResourceLimits</key><dict><key>NumberOfFiles</key><integer>8192</integer></dict>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/monosapiens-voice.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/monosapiens-voice.log</string>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>$MS_HOME/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>MONOSAPIENS_VAULT</key><string>$VAULT</string>
  </dict>
</dict></plist>
EOF
  voice_start || { fail "Couldn't start the login service. See $LOG."; return; }
  dashboard_start || log "  (Hermes's dashboard didn't start; Settings → Everything in Hermes won't open until it does)"
  done_ "Voice server starts at login (logs: ~/Library/Logs/monosapiens-voice.log)."
}

stage_verify() {
  local tok; tok="$(grep '^JARVIS_HUD_TOKEN=' "$SERVER/.env" 2>/dev/null | cut -d= -f2-)"
  for i in $(seq 1 90); do
    [ "$i" = 15 ] && launchctl kickstart "gui/$(id -u)/$LABEL" >>"$LOG" 2>&1   # still nothing after ~30 s: start it
    if /usr/bin/curl -fs --max-time 3 -H "X-Jarvis-Token: $tok" "http://127.0.0.1:$VOICE_PORT/api/life" | grep -q '"ok": *true'; then
      { done_ "All good. Open http://localhost:8765/hud/ and enter the HUD code (in server/.env as JARVIS_HUD_TOKEN)"; return; }
    fi
    sleep 2
  done
  fail "The voice server didn't answer within 3 minutes. See ~/Library/Logs/monosapiens-voice.log"
}

# ------------------------------------------------------------------ runner
run_stage() {
  local s="$1" rc; STAGE_MSG=""; NEEDS=""
  declare -F "stage_$s" >/dev/null || { echo "unknown stage: $s" >&2; return 2; }
  log "▸ $(title "$s")"
  if [ "${MS_DRY_RUN:-}" = 1 ] && [ "$s" = model ] && [ -z "${MS_MODEL_PROVIDER:-}" ]; then
    sleep 1; NEEDS=signin; STAGE_MSG="Dry run: sign in to an AI model."; rc=1
  elif [ "${MS_DRY_RUN:-}" = 1 ]; then   # UI testing: pretend, change nothing
    sleep 1; log "  (dry run) $(title "$s")"; STAGE_MSG="Dry run: $(title "$s") would run here."; rc=0
  else
    "stage_$s"; rc=$?
  fi
  if [ $rc = 0 ]; then log "  ✓ $STAGE_MSG"; else log "  ✗ $STAGE_MSG"; fi
  if [ "$JSON" = 1 ]; then
    local m=${STAGE_MSG//\\/\\\\}; m=${m//\"/\\\"}
    printf '{"stage":"%s","ok":%s,"message":"%s","needs":"%s"}\n' "$s" "$([ $rc = 0 ] && echo true || echo false)" "$m" "$NEEDS"
  fi
  return $rc
}

# Terminal version of the Setup app's Connect Google screen (Hermes's Google add-on does the work).
connect_google_terminal() {
  local cg="$REPO/install/connect-google.sh" f
  cat <<'STEPS'

You make your own private Google sign-in for Monosapiens. Open each link:
  1. Create a project named Monosapiens:  https://console.cloud.google.com/projectcreate
  2. Switch on Gmail, Calendar, Drive, Docs, Sheets, Contacts:
     https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,docs.googleapis.com,sheets.googleapis.com,people.googleapis.com
  3. Sign-in screen: app name Monosapiens, your email, audience External:  https://console.cloud.google.com/auth/branding
  4. Publish it (so you aren't logged out weekly):  https://console.cloud.google.com/auth/audience
  5. Create a client, type Desktop app, download its file:  https://console.cloud.google.com/auth/clients/create
STEPS
  f="$(bash "$cg" find-file --json 2>/dev/null | sed -n 's/.*"path": "\([^"]*\)".*/\1/p' | tail -1)"
  printf 'Path to the downloaded file%s: ' "${f:+ [Enter = $(basename "$f")]}"
  local ans; read -r ans || ans=""; ans="${ans:-$f}"
  [ -n "$ans" ] || { log "No file given. Run install/install.sh again to connect Google later."; return; }
  bash "$cg" store "$ans" || return
  echo "Google will say it hasn't verified this app: it's your own. Click Advanced, then Go to Monosapiens."
  bash "$cg" sign-in || true
}

if [ -n "$ONLY" ]; then run_stage "$ONLY"; exit $?; fi
log "Monosapiens install · repo $REPO"
i=0
for s in "${STAGES[@]}"; do
  i=$((i+1)); log "[$i/${#STAGES[@]}]"
  run_stage "$s" || { log "Stopped at '$s'. Fix the problem above and run install/install.sh again; finished steps are skipped."; exit 1; }
done
log "Monosapiens is installed."
if [ "$INTERACTIVE" = 1 ]; then
  printf '\nConnect Telegram so you can message Monosapiens from your phone? [y/N] '
  read -r ans || ans=""
  case "$ans" in [yY]*)
      printf 'Already have a bot from @BotFather? [y/N] ' >&2; read -r own </dev/tty || own=""
      case "$own" in [yY]*) bash "$(dirname "$0")/connect-telegram.sh" token </dev/tty || true ;;
        *) bash "$(dirname "$0")/connect-telegram.sh" || true ;; esac ;;
    *) log "Skipped. Connect later with: install/connect-telegram.sh" ;; esac
  printf '\nConnect Google (Calendar, Gmail, Drive)? About 10 minutes, once. [y/N] '
  read -r ans || ans=""
  case "$ans" in [yY]*) connect_google_terminal ;;
    *) log "Skipped. Connect later from the Setup app, or run install/install.sh again." ;; esac
fi
