#!/bin/bash
# Use the same checked update as phone pairing, without opening a pairing invitation.
set -eu
unset CDPATH
export PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=en_US.UTF-8
cd -P "$(dirname "$0")/.."
launcher="app/Pair a Phone.command"
ref=$(git rev-parse --verify "HEAD:$launcher") &&
  [[ -f "$launcher" && ! -L "$launcher" && "$(git hash-object --no-filters -- "$launcher")" == "$ref" ]] || {
    printf '%s\n' 'Open Update Voice from an intact, updated Git checkout.' >&2
    exit 1
  }
/bin/bash "$launcher" --voice
printf '%s\n' 'Voice is up to date. Sign in on this Mac if asked, then tap Voice chat.'
open 'http://localhost:8765/hud/cockpit/'
