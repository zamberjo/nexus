#!/bin/sh
# Usage: scripts/release-bump.sh alpha|beta|rc|patch|minor|major → writes the next version and its changelog.
# Prints the version, or nothing if no commit since the last tag goes in the changelog. Commits nothing.
# cz rewrites package.json with two spaces (the repo uses tabs) and doesn't touch
# the crate version in Cargo.lock: both are fixed here.
set -eu
cd "$(dirname "$0")/.."

case "$1" in
	alpha | beta | rc) set -- --prerelease "$1" ;;
	patch) set -- --increment PATCH ;;
	minor) set -- --increment MINOR ;;
	major) set -- --increment MAJOR ;;
	*) echo "unknown increment: $1" >&2; exit 2 ;;
esac

# 3 and 21: nothing to release.
cz --no-raise 3,21 bump --yes --version-files-only --changelog "$@" >&2
version=$(node -p "require('./package.json').version")

# With an alpha as the current version, cz moves on to the next one even if there are only docs or chores.
if ! scripts/release-notes.sh "$version" | grep -q '^- ' || git rev-parse -q --verify "refs/tags/v$version" >/dev/null; then
	git checkout -- CHANGELOG.md package.json src-tauri/Cargo.toml src-tauri/tauri.conf.json
	exit 0
fi

node -e "const fs=require('fs');const p='package.json';fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p,'utf8')),null,'\t')+'\n')"
cargo update --workspace --manifest-path src-tauri/Cargo.toml >&2
echo "$version"
