#!/bin/sh
# Usage: scripts/release-bump.sh --prerelease alpha (the arguments go to `cz bump`).
# cz rewrites package.json with two spaces (the repo uses tabs) and doesn't touch
# the crate version in Cargo.lock: both are fixed here, inside the bump commit.
set -eu
cd "$(dirname "$0")/.."

cz bump --yes "$@" >&2
version=$(node -p "require('./package.json').version")

node -e "const fs=require('fs');const p='package.json';fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p,'utf8')),null,'\t')+'\n')"
cargo update --workspace --manifest-path src-tauri/Cargo.toml >&2

git add package.json src-tauri/Cargo.lock
git commit --amend --no-edit --no-verify >&2
git tag -f "v$version" >&2
echo "$version"
