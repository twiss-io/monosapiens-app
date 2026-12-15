#!/usr/bin/env bash
# Update Monosapiens and Hermes together, then prove it still works.
#
#   install/update.sh --check     print what's installed and what's available (JSON), change nothing
#   install/update.sh             update: new Monosapiens code, Hermes up to the version this code was
#                                 tested with, the profile, packages if they changed; restart; check
#
# Hermes is never moved past install/hermes-version: a new Hermes reaches you only after Monosapiens has
# been tested with it and the pin raised. Hermes keeps a backup before it updates (state-snapshots/).
# Progress goes to ~/.monosapiens/update.json so Settings can show it while the voice server restarts.
set -u
MS_HOME="${MONOSAPIENS_HOME:-$HOME/.monosapiens}"
APP="$MS_HOME/app"
STATE="$MS_HOME/update.json"
LOG="$HOME/Library/Logs/monosapiens-update.log"
PROFILE="${MS_PROFILE:-monosapiens}"
# Updates come from the team repo, whatever the local checkout calls its own remotes. Private: the Mac needs a GitHub
# sign-in with access (gh auth login, or Git's keychain). MS_ORIGIN_URL overrides it.
ORIGIN_URL="${MS_ORIGIN_URL:-https://github.com/twiss-io/monosapiens-app.git}"
BRANCH="${MS_BRANCH:-main}"
UPSTREAM="refs/remotes/monosapiens/$BRANCH"
fetch_upstream() { git -C "$SRC" fetch -q "$ORIGIN_URL" "+refs/heads/$BRANCH:$UPSTREAM"; }
export PATH="$HOME/.local/bin:$MS_HOME/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"

# Where the code comes from: a git checkout recorded at install time, else our own clone.
SRC="$(cat "$MS_HOME/source" 2>/dev/null)"; [ -d "$SRC/.git" ] || SRC="$MS_HOME/src"

state() {   # state STEP STATUS MESSAGE
  python3 - "$STATE" "$1" "$2" "$3" <<'PY'
import json, sys, time
path, step, status, msg = sys.argv[1:]
try: d = json.load(open(path))
except Exception: d = {}
if step == "start": d = {"started": time.time(), "steps": []}
else: d.setdefault("steps", []).append({"step": step, "status": status, "message": msg, "at": time.time()})
d.update(status=status, message=msg, updated=time.time())
if status in ("done", "failed"): d["finished"] = time.time()
json.dump(d, open(path, "w"))
PY
}
die() { state "${1}" failed "$2"; echo "FAILED: $2" | tee -a "$LOG"; exit 1; }

hermes_installed() { hermes --version 2>/dev/null | head -1 | sed -nE 's/.*v([0-9]+\.[0-9]+\.[0-9]+).*/\1/p'; }
hermes_tested() { tr -d ' \n' < "$SRC/install/hermes-version" 2>/dev/null || tr -d ' \n' < "$APP/install/hermes-version" 2>/dev/null; }
hermes_latest() { hermes update --check 2>/dev/null | sed -nE 's/.*release available: [a-z]+ v([0-9.]+).*/\1/p' | head -1; }
older() { [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | head -1)" = "$1" ]; }   # is $1 older than $2

if [ "${1:-}" = "--check" ]; then
  behind=""; commit=""; date=""; dirty=0; latest_commit=""
  if [ -d "$SRC/.git" ]; then
    fetch_upstream 2>/dev/null
    behind="$(git -C "$SRC" rev-list --count "HEAD..$UPSTREAM" 2>/dev/null)"
    latest_commit="$(git -C "$SRC" rev-parse --short "$UPSTREAM" 2>/dev/null)"
    commit="$(git -C "$SRC" rev-parse --short HEAD)"; date="$(git -C "$SRC" log -1 --format=%cs)"
    [ -n "$(git -C "$SRC" status --porcelain --untracked-files=no)" ] && dirty=1
  fi
  installed="$(cat "$APP/.version" 2>/dev/null)"
  latest="$(hermes_latest)"; [ -z "$latest" ] && latest="$(hermes_installed)"
  python3 -c 'import json,sys; a=sys.argv[1:]; print(json.dumps({"ok": True,
    "monosapiens": {"source": a[0], "commit": a[1], "date": a[2], "behind": int(a[3] or 0), "dirty": a[4]=="1", "installed": a[5],
                    "latest": a[9], "from": a[10]},
    "hermes": {"installed": a[6], "tested": a[7], "latest": a[8]}}))' \
    "$SRC" "$commit" "$date" "${behind:-0}" "$dirty" "$installed" "$(hermes_installed)" "$(hermes_tested)" "$latest" "$latest_commit" "$ORIGIN_URL"
  exit 0
fi

echo "=== update $(date)" >>"$LOG"
state start running "Starting"

# 1. Code
state code running "Getting the latest Monosapiens"
if [ ! -d "$SRC/.git" ]; then
  git clone -q --branch "$BRANCH" "$ORIGIN_URL" "$SRC" >>"$LOG" 2>&1 || die code "Couldn't download Monosapiens (is GitHub reachable and signed in?)."
fi
[ -n "$(git -C "$SRC" status --porcelain --untracked-files=no)" ] && die code "The code folder ($SRC) has unsaved changes; commit or stash them first."
fetch_upstream >>"$LOG" 2>&1 || die code "Couldn't reach GitHub (is this Mac signed in with access to the Monosapiens repo?)."
git -C "$SRC" checkout -q "$BRANCH" >>"$LOG" 2>&1 && git -C "$SRC" merge -q --ff-only "$UPSTREAM" >>"$LOG" 2>&1 \
  || die code "Couldn't move to the latest code (local commits that aren't on GitHub?)."
state code ok "Code at $(git -C "$SRC" rev-parse --short HEAD)"

# 2. Install it into the app folder (settings, keys, certificates, logs and the Python env stay)
state files running "Installing the new files"
req_before="$(shasum "$APP/server/requirements.txt" 2>/dev/null | cut -d' ' -f1)"
for d in server install profile; do
  rsync -a --delete --exclude .venv --exclude .env --exclude config/server.yaml --exclude certs --exclude logs \
    --exclude __pycache__ "$SRC/$d/" "$APP/$d/" >>"$LOG" 2>&1 || die files "Couldn't copy $d into $APP."
done
git -C "$SRC" rev-parse --short HEAD > "$APP/.version"
state files ok "Installed"

# 3. Hermes, up to the tested version (never past it)
want="$(hermes_tested)"; have="$(hermes_installed)"; avail="$(hermes_latest)"
if [ -n "$want" ] && [ -n "$have" ] && older "$have" "$want" && [ -n "$avail" ] && [ "$avail" != "$want" ]; then
  # `hermes update` can only go to Hermes's newest release; if that isn't the tested one, wait for a pin bump
  state hermes ok "Hermes $have kept: $avail is out, but this Monosapiens was tested with $want"
elif [ -n "$want" ] && [ -n "$have" ] && older "$have" "$want"; then
  state hermes running "Updating Hermes $have → $want (backup first)"
  hermes update --yes --no-gateway-restart >>"$LOG" 2>&1 || die hermes "Hermes didn't update. Nothing else was changed; see $LOG."
  state hermes ok "Hermes $(hermes_installed)"
else
  state hermes ok "Hermes $have (tested: ${want:-any})"
fi

# 4. Packages only if they changed; the profile always (skills, plugin, jobs)
if [ "$req_before" != "$(shasum "$APP/server/requirements.txt" | cut -d' ' -f1)" ]; then
  state packages running "Installing new voice packages"
  bash "$APP/install/install.sh" --stage packages --non-interactive >>"$LOG" 2>&1 || die packages "Package install failed; see $LOG."
fi
state profile running "Updating the agent's skills, tools and jobs"
bash "$APP/install/install.sh" --stage profile --non-interactive >>"$LOG" 2>&1 || die profile "The profile didn't install; see $LOG."
state profile ok "Profile updated"
bash "$APP/install/install.sh" --stage vault --non-interactive >>"$LOG" 2>&1 || die profile "The vault tidy-up failed; see $LOG."   # older vaults move into pillars/ + library/
bash "$APP/install/computer-use.sh" ensure >>"$LOG" 2>&1 || true     # CuaDriver in /Applications follows Hermes's pin

# 5. Restart and check
state restart running "Restarting Hermes and the voice server"
bash "$APP/install/restart.sh" >>"$LOG" 2>&1 || die restart "Something didn't come back after the restart; see $LOG."
state done done "Up to date: Monosapiens $(cat "$APP/.version"), Hermes $(hermes_installed)."
echo "done" >>"$LOG"
