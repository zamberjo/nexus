#!/bin/sh
# Uso: scripts/release-bump.sh --prerelease alpha (los argumentos van a `cz bump`).
# cz reescribe package.json con dos espacios (el repo usa tabuladores) y no toca
# la versión del crate en Cargo.lock: se arreglan aquí, dentro del commit de bump.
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
