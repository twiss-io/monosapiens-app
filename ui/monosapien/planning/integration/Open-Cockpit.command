#!/bin/bash
# Install or restore the cockpit and its Memory Lane frame on a Monosapiens Mac.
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
# Repo checkouts and source archives share the prebuilt client. The
# standalone cockpit ZIP has its own digest embedded by the packager.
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
source_lane="$package/server/hud/cockpit/memory-lane.html"
page="$dest/index.html"
lane="$dest/memory-lane.html"
operation='@COCKPIT_ACTION@'
expected='@COCKPIT_SHA256@'
lane_expected='@COCKPIT_LANE_SHA256@'
# Previous side-by-side package, verified against the original archive.
legacy='955f45ee8828b83444b40ff48d166b550d57f951a238e181734f320d87019382'
# 38a0490 shipped this page inside Setup.app before standalone receipts.
previous_setup='33ad2fc13932519badf5370bb1e15d19a18ee6956be7facf2574640687c9578a'
# Setup can install a dashboard without an updater receipt. Only accept
# exact copies of the previously shipped server/hud/cockpit/index.html.
shipped_page() {
  case "$1" in
    "$legacy"|"$previous_setup") return 0 ;;
    5fb958058662133bdd41a54e6a70c5479d1ddb6948383f144071ff0073e5a7b0) return 0 ;; # 7406ba6
    c28841dacd65b60c73838eacdef1b89154d668ef804ca31c7dc5a640b544d1f0) return 0 ;; # 573e679
    1e93e49cbc91eb9d786d532d0460f4ccda75b8ff4c4042063f9d2b33de2db413) return 0 ;; # 08bb317
    a0f84e2825d00ed9eb8f26da794e7f4b390ed7cc17e243df570ad58ea6602440) return 0 ;; # fb33351
    2c8933f148f54962e6c667819fe7bea210a7010b3b5f53fc03aa89e4f6e1a623) return 0 ;; # 4fa7e0d
    472604f5001e5b87109e49a1e7e1254ef127def3ff5f5311fc341f5bffb13894) return 0 ;; # bc8d0be
    9de858220a42f30158dd9f0cf56877b8b8aeb3ec2eff0f6405ea0c95cb0697f2) return 0 ;; # c3aa67a
    a0c76e6e291275d14ef52cb380d73769bfdfc854c884eca4bbb6034d8c1bb42d) return 0 ;; # c9252df
    04c2ad5ee143e201f036df2a6b68abf85bef337b4d62eed30c79e068074f7d29) return 0 ;; # bf00f7c
    be5d114a2eef7c022344509966e3cdc3efa96ecb517f497be880c98598830cc5) return 0 ;; # 27181af
    20f2898d8610482104c4e299101cd5705180131ebb309f1ced5ac835d2e47b2e) return 0 ;; # 58e9588
    9f6463df8e2fc69601553d270ac2f8ffd1bd7d443e99807d3a240fb365920e80) return 0 ;; # fcf1179
    1596e43e846a71457e5349232c70375681be88a620e44c33e5f35b56f353d974) return 0 ;; # fe11a2c
    242d1a1bd5865264a2b9b86c697e9b60dfc6372907defe98091d09d5bef5266a) return 0 ;; # 2777b40
    b32a0b73d3e8d9907e19853057ffb4ef8680674a628020be9d187741c2056a36) return 0 ;; # 551351b
    575d92b6ec24edb96c6273682ccc873a401cf6e48b760fb687b048f5c5458338) return 0 ;; # 58296d6
    3bb1d0a812085591b96a2bce43ee62046697a7f2992c48241a145d30da4ecb8f) return 0 ;; # c5a29ca
    7c51ade9ea4e79f5a5c14e5044a502060ed57704126e668a8b162850575dcb03) return 0 ;; # 6adccb5
    232b103def502a46acded9c0657c5beca03049c07c717b9d4532ab1008be1e68) return 0 ;; # 8c50fd4
    732908ce2fad305d5c37424aa6ebe24e996c03905b9c8c869271063c6ec6f2e0) return 0 ;; # f22cd1c
    1bee7333170bc12f24480e51c61fa7e2558052302c6027e6ce7612a1b28b1b89) return 0 ;; # 4faafc7
    8269d381f890f74859b9f680a5c2c143a54e8f96241aac92ec545f0ef9878076) return 0 ;; # 83e1aeb
    0582e4618f24103e434870c4aafb826600612bfd25d571a0bde5d2f55f763d5c) return 0 ;; # 9a4cd5b
    eb65139c1683fa15563c4192c10e22a987c73a07c36613149656e72551821b06) return 0 ;; # fa2c904
    51e58c1ea44cca4794bf5ea7655f84b2f6b8ad8e8bbe46f64bde3b8c08ccfd5a) return 0 ;; # 8fa2546
    *) return 1 ;;
  esac
}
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
  [[ "$operation" == @* && "$expected" == @* && "$lane_expected" == @* ]] || fail 'Use the dashboard updater in the repository.'
  operation=${2:-install}
  if [[ -e "$package/.git" || -L "$package/.git" ]]; then
    # Never fall back to an archive pin for an edited or broken checkout.
    relative=server/hud/cockpit/index.html
    ref=$(git -C "$package" rev-parse --verify "HEAD:$relative") || fail 'Open the updater from the Git checkout.'
    [[ "$(git -C "$package" hash-object --no-filters -- "$source_page")" == "$ref" ]] ||
      fail 'The dashboard differs from the checked-in build. Your installed files are unchanged.'
    expected=$(digest "$source_page") || fail 'The dashboard package could not be read.'
    relative=server/hud/cockpit/memory-lane.html
    ref=$(git -C "$package" rev-parse --verify "HEAD:$relative") || fail 'Open the updater from the Git checkout.'
    [[ "$(git -C "$package" hash-object --no-filters -- "$source_lane")" == "$ref" ]] ||
      fail 'Memory Lane differs from the checked-in build. Your installed files are unchanged.'
    lane_expected=$(digest "$source_lane") || fail 'Memory Lane could not be read.'
  else
    # GitHub source ZIPs have no Git metadata. Check the pinned client
    # bytes without invoking the macOS developer tools or installing Git.
    pin="$package/app/dashboard.sha256"
    regular "$pin" || fail 'Extract the complete source ZIP before opening Update Dashboard.command.'
    expected=$(cat "$pin")
    [[ "$expected" =~ ^[0-9a-f]{64}$ ]] && verify "$source_page" "$expected" ||
      fail 'The dashboard does not match this source ZIP. Extract a fresh copy and try again.'
    pin="$package/app/memory-lane.sha256"
    regular "$pin" || fail 'Extract the complete source ZIP before opening Update Dashboard.command.'
    lane_expected=$(cat "$pin")
    [[ "$lane_expected" =~ ^[0-9a-f]{64}$ ]] && verify "$source_lane" "$lane_expected" ||
      fail 'Memory Lane does not match this source ZIP. Extract a fresh copy and try again.'
  fi
fi
[[ "$operation" == install || "$operation" == restore ]] || fail 'Run the extracted package, not the source template.'
for d in "$base" "$base/app" "$server" "$hud"; do
  plain_dir "$d" || fail 'Use the Mac with the existing Monosapiens installation. Linked directories are unsupported.'
done
regular "$server/server.py" && regular "$hud/index.html" || fail 'Missing server or original dashboard.'
[[ ! -L "$dest" && ! -L "$page" && ! -L "$lane" && ! -L "$state" ]] || fail 'Cannot use a linked cockpit or history.'
if [[ "$operation" == install ]]; then
  for d in "$package/server" "$package/server/hud" "$package/server/hud/cockpit"; do
    plain_dir "$d" || fail 'Unzip the entire package before running the installer.'
  done
  verify "$source_page" "$expected" || fail 'The bundled page failed verification. Extract a fresh copy of the package.'
  verify "$source_lane" "$lane_expected" || fail 'The bundled Memory Lane failed verification. Extract a fresh copy of the package.'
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
rollback_lane=''
cleanup() {
  if [[ -n "$temp" ]]; then rm -f "$temp"; fi
  # A failed second publication must leave the original pair usable. Only
  # undo our own change and preserve any concurrent edits to either file.
  if [[ -n "$rollback_lane" ]] && matches "$page" "$current" && matches "$lane" "$rollback_lane"; then
    publish_lane "$lane_current" "$rollback_lane"
  fi
  rmdir "$state/busy"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
[[ ! -e "$dest" ]] || plain_dir "$dest" || fail 'Unsafe cockpit directory.'
current=absent
if [[ -e "$page" ]]; then current=$(digest "$page") || fail 'Cannot read the existing cockpit safely.'; fi
lane_current=absent
if [[ -e "$lane" ]]; then lane_current=$(digest "$lane") || fail 'Cannot read the existing Memory Lane safely.'; fi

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
  local file=$1 sha=$2 page=${3:-$page} current=${4:-$current}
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
matches() {
  if [[ "$2" == absent ]]; then [[ ! -e "$1" && ! -L "$1" ]]; else verify "$1" "$2"; fi
}
publish_lane() {
  local target=$1 from=$2
  [[ "$target" != "$from" ]] || return 0
  matches "$lane" "$from" || fail 'Memory Lane changed during installation. It was left untouched.'
  if [[ "$target" == absent ]]; then
    rm "$lane" || fail 'Cannot remove this version of Memory Lane.'
  else
    publish "$state/$target.html" "$target" "$lane" "$from"
  fi
}
record() {
  local path=$1 value=$2
  if [[ -e "$path" || -L "$path" ]]; then
    regular "$path" && [[ "$(cat "$path")" == "$value" ]] ||
      fail 'This version has a different history. Use the installed version’s restore command first.'
  else
    temp=$(mktemp "$state/.record.XXXXXXXX")
    printf '%s\n' "$value" > "$temp"
    ln "$temp" "$path" || fail 'Could not record the previous version.'
    rm -f "$temp"
    temp=''
  fi
}
receipt="$state/$expected.previous"
lane_receipt="$state/$expected.lane"
if [[ "$operation" == restore ]]; then
  [[ "$current" == "$expected" ]] || fail 'The installed page differs from this package. It was left untouched.'
  [[ "$lane_current" == "$lane_expected" ]] || fail 'The installed Memory Lane differs from this package. It was left untouched.'
  regular "$receipt" || fail 'This package has no verified installation history.'
  previous=$(cat "$receipt")
  regular "$lane_receipt" || fail 'This package has no verified Memory Lane history.'
  pair=$(cat "$lane_receipt")
  old_lane=${pair#*:}
  [[ "$pair" == "$lane_expected:$old_lane" ]] || fail 'Invalid Memory Lane history.'
  if [[ "$old_lane" != absent ]]; then
    [[ "$old_lane" =~ ^[0-9a-f]{64}$ ]] && verify "$state/$old_lane.html" "$old_lane" ||
      fail 'The saved version failed verification. Current Memory Lane preserved.'
  fi
  if [[ "$previous" != absent ]]; then
    [[ "$previous" =~ ^[0-9a-f]{64}$ && "$previous" != "$expected" ]] || fail 'Invalid previous version record.'
    verify "$state/$previous.html" "$previous" || fail 'The saved version failed verification. Current cockpit preserved.'
  fi
  verify "$state/$lane_expected.html" "$lane_expected" || fail 'The saved Memory Lane failed verification.'
  rollback_lane=$old_lane
  publish_lane "$old_lane" "$lane_current"
  if [[ "$previous" == absent ]]; then
    verify "$page" "$expected" || fail 'The cockpit changed. Nothing was removed.'
    rm "$page" || fail 'Cannot remove this cockpit.'
    printf '%s\n' 'Removed the added cockpit. The original dashboard is unchanged.'
  else
    publish "$state/$previous.html" "$previous"
    printf '%s\n' 'Restored the previous cockpit. Refresh your browser.'
  fi
  rollback_lane=''
  exit 0
fi
if [[ "$lane_current" != absent && "$lane_current" != "$lane_expected" ]]; then
  regular "$state/$current.lane" && [[ "$(cat "$state/$current.lane")" == "$lane_current:"* ]] &&
    verify "$state/$lane_current.html" "$lane_current" ||
    fail 'An unrecognized or edited Memory Lane exists. It was left untouched.'
fi
if [[ "$current" == "$expected" ]]; then
  if [[ "$lane_current" == absent ]]; then
    archive "$source_lane" "$lane_expected"
    publish_lane "$lane_expected" absent
    printf '%s\n' 'Restored the missing Memory Lane.'
  elif [[ "$lane_current" != "$lane_expected" ]]; then
    fail 'This cockpit has a different Memory Lane. Use the complete Monosapiens update.'
  else
    printf '%s\n' 'This cockpit is already installed.'
  fi
else
  if [[ "$current" != absent ]]; then
    if ! shipped_page "$current"; then
      regular "$state/$current.previous" && verify "$state/$current.html" "$current" ||
        fail 'An unrecognized or edited cockpit exists. It was left untouched.'
    fi
    archive "$page" "$current"
  fi
  archive "$source_page" "$expected"
  archive "$source_lane" "$lane_expected"
  record "$receipt" "$current"
  record "$lane_receipt" "$lane_expected:$lane_current"
  rollback_lane=$lane_expected
  publish_lane "$lane_expected" "$lane_current"
  publish "$source_page" "$expected"
  rollback_lane=''
  printf '%s\n' 'Installed the cockpit alongside your original dashboard.'
  if [[ "$checkout" == 1 ]]; then
    printf '%s\n' 'To restore your previous dashboard, keep this folder and run bash "app/Update Dashboard.command" --restore from it.'
  else
    printf '%s\n' 'Keep Restore-Cockpit.command to undo this change.'
  fi
fi

if [[ $(local_status --head "$origin/hud/cockpit/" || true) != 200 || $(local_status --head "$origin/hud/cockpit/memory-lane.html" || true) != 200 ]]; then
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
