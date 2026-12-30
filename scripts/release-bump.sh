#!/bin/sh
# Usage: scripts/release-bump.sh [alpha|beta|rc|patch|minor|major] → writes the next version and its changelog.
# Prints the version. Without an argument it is an alpha, and prints nothing if no commit since the
# last tag goes in the changelog. Commits nothing.
# cz rewrites package.json with two spaces (the repo uses tabs) and doesn't touch
# the crate version in Cargo.lock: both are fixed here.
set -eu
cd "$(dirname "$0")/.."

asked=${1:-}
case "${asked:-alpha}" in
	alpha | beta | rc) set -- --prerelease "${asked:-alpha}" ;;
	patch) set -- --increment PATCH ;;
	minor) set -- --increment MINOR ;;
	major) set -- --increment MAJOR ;;
	*) echo "unknown increment: $1" >&2; exit 2 ;;
esac

current=$(node -p "require('./package.json').version")
# --allow-no-commit: promoting an alpha to beta or stable needs no new commits.
# 3 and 21: after a stable version, docs or chores alone can't start an alpha.
cz --no-raise 3,21 bump --yes --allow-no-commit --version-files-only --changelog "$@" >&2
version=$(node -p "require('./package.json').version")

if [ "$version" = "$current" ]; then exit 0; fi
# From an alpha, cz moves on to the next one even if there are only docs or chores.
if [ -z "$asked" ] && ! scripts/release-notes.sh "$version" | grep -q '^- '; then
	git checkout -- CHANGELOG.md package.json src-tauri/Cargo.toml src-tauri/tauri.conf.json
	exit 0
fi

node -e "const fs=require('fs');const p='package.json';fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p,'utf8')),null,'\t')+'\n')"
cargo update --workspace --manifest-path src-tauri/Cargo.toml >&2
echo "$version"
