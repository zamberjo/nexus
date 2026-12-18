#!/bin/sh
# Notas de una versión: su sección de CHANGELOG.md (sin el título).
# Uso: scripts/release-notes.sh 0.2.0-alpha.14
set -eu
cd "$(dirname "$0")/.."
awk -v head="## v$1 " 'index($0, head) == 1 { on = 1; next } on && /^## / { exit } on' CHANGELOG.md
