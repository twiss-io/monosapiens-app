#!/bin/bash
# Install or restore one additional static page on the Mac that already runs Monosapiens.
set -eu
unset CDPATH
export PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=C
umask 077
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ "$(uname -s)" == Darwin && $EUID != 0 ]] || fail 'Run this on the Monosapiens Mac as its usual user, without sudo.'
[[ ${HOME:-} == /* && $HOME != / ]] || fail 'No usable home directory.'
home=$(cd -P "$HOME" && pwd -P) || fail 'Cannot locate your home directory.'
[[ $home != / ]] || fail 'Cannot install in the root directory.'
package=$(cd -P "$(dirname "$0")" && pwd -P) || fail 'Unzip the entire package before running this file.'
# The repo launcher uses the tracked, prebuilt HTML. The standalone ZIP
# continues to check the digest embedded at packaging time.
checkout=0
if [[ ${1:-} == --from-checkout ]]; then
  checkout=1
  package=$(cd -P "$package/../../../.." && pwd -P)
fi
base="$home/.monosapiens"
server="$base/app/server"
hud="$server/hud"
dest="$hud/cockpit"
source_page="$package/server/hud/cockpit/index.html"
page="$dest/index.html"
operation='@COCKPIT_ACTION@'
expected='@COCKPIT_SHA256@'
# Previous side-by-side package, verified against the original archive.
legacy='955f45ee8828b83444b40ff48d166b550d57f951a238e181734f320d87019382'
# 38a0490 shipped this page inside Setup.app before standalone receipts.
previous_setup='33ad2fc13932519badf5370bb1e15d19a18ee6956be7facf2574640687c9578a'
state="$base/cockpit-versions"
regular() { [[ -f "$1" && ! -L "$1" && -s "$1" ]]; }
plain_dir() { [[ -d "$1" && ! -L "$1" ]]; }
digest() {
  local result
  regular "$1" || return 1
  result=$(shasum -a 256 < "$1") || return 1
  result=${result%% *}
  [[ $result =~ ^[0-9a-f]{64}$ ]] || return 1
  printf '%s' "$result"
}
verify() { [[ "$(digest "$1")" == "$2" ]]; }
if [[ "$checkout" == 1 ]]; then
  # Only the checked-in source template supports this mode.
  [[ "$operation" == @* && "$expected" == @* ]] || fail 'Use the dashboard updater in the repository.'
  operation=${2:-install}
  relative=server/hud/cockpit/index.html
  ref=$(git -C "$package" rev-parse --verify "HEAD:$relative") || fail 'Open the updater from the Git checkout.'
  [[ "$(git -C "$package" hash-object --no-filters -- "$source_page")" == "$ref" ]] ||
    fail 'The dashboard differs from the checked-in build. Your installed files are unchanged.'
  expected=$(digest "$source_page") || fail 'The dashboard package could not be read.'
fi
[[ "$operation" == install || "$operation" == restore ]] || fail 'Run the extracted package, not the source template.'
for d in "$base" "$base/app" "$server" "$hud"; do
  plain_dir "$d" || fail 'Use the Mac with the existing Monosapiens installation. Linked directories are unsupported.'
done
regular "$server/server.py" && regular "$hud/index.html" || fail 'Missing server or original dashboard.'
[[ ! -L "$dest" && ! -L "$page" && ! -L "$state" ]] || fail 'Cannot use a linked cockpit or history.'
if [[ "$operation" == install ]]; then
  for d in "$package/server" "$package/server/hud" "$package/server/hud/cockpit"; do
    plain_dir "$d" || fail 'Unzip the entire package before running the installer.'
  done
  verify "$source_page" "$expected" || fail 'The bundled page failed verification. Extract a fresh copy of the package.'
  [[ "$source_page" != "$page" ]] || fail 'Extract the package outside the installation.'
# No curl configuration, proxies, cookies, redirects or remote probes.
local_status() {
  /usr/bin/curl -q --silent --noproxy '*' --resolve localhost:8765:127.0.0.1 \
    --connect-timeout 2 --max-time 6 --output /dev/null --write-out '%{http_code}' "$@"
}
origin=http://localhost:8765
status=$(local_status "$origin/api/life") || status=000
case "$status" in
  401) printf '%s\n' 'The local server requires sign-in.' ;;
  2??) fail 'The local API accepted a request without a HUD code. The cockpit was left as it was. Enable dashboard authentication in Monosapiens before using remote access.' ;;
  000) fail 'The local API is offline. Start Monosapiens on this Mac, then run Open-Cockpit.command again.' ;;
  *) fail 'Could not verify local HUD authentication. Check Monosapiens, then run this file again.' ;;
esac
else
  plain_dir "$state" || fail 'No installation history found. Nothing was changed.'
fi

# Keep immutable page archives and parent receipts outside the served HUD.
if [[ ! -e "$state" ]]; then mkdir "$state" || fail 'Cannot create installation history.'; fi
plain_dir "$state" || fail 'Unsafe installation history.'
mkdir "$state/busy" 2>/dev/null || fail 'Another update may be in progress. Check the cockpit-versions folder.'
temp=''
cleanup() {
  if [[ -n "$temp" ]]; then rm -f "$temp"; fi
  rmdir "$state/busy"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
[[ ! -e "$dest" ]] || plain_dir "$dest" || fail 'Unsafe cockpit directory.'
current=absent
if [[ -e "$page" ]]; then current=$(digest "$page") || fail 'Cannot read the existing cockpit safely.'; fi

archive() {
  local file=$1 sha=$2 saved="$state/$2.html"
  if [[ -e "$saved" || -L "$saved" ]]; then
    verify "$saved" "$sha" || fail 'A saved cockpit failed verification. No page was changed.'
    return
  fi
  temp=$(mktemp "$state/.copy.XXXXXXXX")
  cat "$file" > "$temp" && verify "$temp" "$sha" || fail 'Could not verify the archive.'
  ln "$temp" "$saved" || fail 'Could not preserve the archive.'
  rm -f "$temp"
  temp=''
}
publish() {
  local file=$1 sha=$2
  if [[ ! -e "$dest" ]]; then mkdir "$dest" || fail 'Cannot create the cockpit directory.'; fi
  plain_dir "$dest" && [[ ! -L "$page" ]] || fail 'Unsafe cockpit path.'
  temp=$(mktemp "$dest/.stage.XXXXXXXX")
  cat "$file" > "$temp" && verify "$temp" "$sha" || fail 'Could not verify the staged page.'
  if [[ "$current" == absent ]]; then
    ln "$temp" "$page" || fail 'Another cockpit appeared. It was preserved.'
    rm -f "$temp"
  else
    verify "$page" "$current" || fail 'The page changed. It was left in place.'
    mv -f "$temp" "$page" || fail 'Cannot switch to the staged page.'
  fi
  temp=''
  verify "$page" "$sha" || fail 'Cannot verify the published page.'
}
receipt="$state/$expected.previous"
if [[ "$operation" == restore ]]; then
  [[ "$current" == "$expected" ]] || fail 'The installed page differs from this package. It was left untouched.'
  regular "$receipt" || fail 'This package has no verified installation history.'
  previous=$(cat "$receipt")
  if [[ "$previous" == absent ]]; then
    verify "$page" "$expected" || fail 'The cockpit changed. Nothing was removed.'
    rm "$page" || fail 'Cannot remove this cockpit.'
    printf '%s\n' 'Removed the added cockpit. The original dashboard is unchanged.'
  else
    [[ "$previous" =~ ^[0-9a-f]{64}$ && "$previous" != "$expected" ]] || fail 'Invalid previous version record.'
    verify "$state/$previous.html" "$previous" || fail 'The saved version failed verification. Current cockpit preserved.'
    publish "$state/$previous.html" "$previous"
    printf '%s\n' 'Restored the previous cockpit. Refresh your browser.'
  fi
  exit 0
fi
if [[ "$current" == "$expected" ]]; then
  printf '%s\n' 'This cockpit is already installed.'
else
  if [[ "$current" != absent ]]; then
    if [[ "$current" != "$legacy" && "$current" != "$previous_setup" ]]; then
      regular "$state/$current.previous" && verify "$state/$current.html" "$current" ||
        fail 'An unrecognized or edited cockpit exists. It was left untouched.'
    fi
    archive "$page" "$current"
  fi
  archive "$source_page" "$expected"
  if [[ -e "$receipt" || -L "$receipt" ]]; then
    regular "$receipt" && [[ "$(cat "$receipt")" == "$current" ]] ||
      fail 'This version has a different history. Use the installed version’s restore command first.'
  else
    temp=$(mktemp "$state/.record.XXXXXXXX")
    printf '%s\n' "$current" > "$temp"
    ln "$temp" "$receipt" || fail 'Could not record the previous version.'
    rm -f "$temp"
    temp=''
  fi
  publish "$source_page" "$expected"
  printf '%s\n' 'Installed the cockpit alongside your original dashboard. Keep Restore-Cockpit.command to undo this change.'
fi

if [[ $(local_status --head "$origin/hud/cockpit/" || true) != 200 ]]; then
  fail 'The cockpit was installed but the running server could not load it. Check the installation or use Restore-Cockpit.command.'
fi
printf '\nOn this Mac, sign in at %s/hud/ then visit %s/hud/cockpit/\n' "$origin" "$origin"
printf '%s\n' 'Enter your HUD code only on your dashboard. Never share the code or a sign-in link.'

configured_host() {
  local f=$1 host label pattern
  [[ -f "$f" && ! -L "$f" ]] || return 1
  host=$(/usr/bin/plutil -extract host raw -expect string -o - "$f" 2>/dev/null) || return 1
  label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
  pattern="^${label}(\\.${label})+\\.[a-z]([a-z0-9-]{0,61}[a-z0-9])?$"
  [[ ${#host} -le 253 && $host =~ $pattern ]] || return 1
  printf '%s' "$host"
}
found=no
if host=$(configured_host "$base/remote.json") && [[ $host == *.*.ts.net ]]; then
  printf '\nPrivate Tailscale address for your signed-in devices\nhttps://%s:8443/hud/cockpit/\n' "$host"
  found=yes
fi
if host=$(configured_host "$base/cloudflare.json") && [[ $host != *.ts.net ]]; then
  printf '\nYour configured domain\nhttps://%s/hud/cockpit/\n' "$host"
  found=yes
fi
if [[ $found == yes ]]; then
  printf '%s\n' 'These addresses come from this Mac’s settings. Remote reachability was not tested.' \
    'Keep this Mac awake. On each device, sign in when prompted, return to the cockpit and choose Reconnect.'
else
  printf '\n%s\n' 'No configured remote address was found. In the dashboard, open Settings → Models & connections → Use from anywhere.' \
    'After setup, run Open-Cockpit.command again to display the private link.'
fi
