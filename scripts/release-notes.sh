#!/bin/sh
# Usage: scripts/release-notes.sh 0.2.0-alpha.14 → that version's section of CHANGELOG.md.
set -eu
cd "$(dirname "$0")/.."
awk -v head="## v$1 " 'index($0, head) == 1 { on = 1; next } on && /^## / { exit } on' CHANGELOG.md
