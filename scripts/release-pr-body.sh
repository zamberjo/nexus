#!/bin/sh
# Usage: scripts/release-pr-body.sh 0.2.0-alpha.18 alpha → the description of the release pull request.
# The last line is read back by release.yml, so the next push to main keeps the increment.
set -eu
cd "$(dirname "$0")/.."
last=$(git describe --tags --abbrev=0 --match 'v*')
# Package names such as @types/node would notify whoever has that login: they go as code.
# The backticks are Markdown, not a command.
# shellcheck disable=SC2016
as_code() { sed -E 's/@[A-Za-z0-9_.\/-]+/`&`/g'; }

echo "Merging this pull request tags \`v$1\`, builds the installers and publishes the release. Until then, every merge to \`main\` updates it."
echo
notes=$(scripts/release-notes.sh "$1" | sed 's/^### /## /' | as_code)
printf '%s\n' "${notes:-Nothing new in the changelog since $last.}"
other=$(git log --no-merges --format='- %s' "$last..HEAD" | grep -vE '^- ((feat|fix|refactor|perf)(\(.+\))?!?|bump):' || true)
if [ -n "$other" ]; then
	echo
	echo "## Not in the changelog"
	echo
	printf '%s\n' "$other" | as_code
fi
echo
echo "<!-- increment: $2 -->"
