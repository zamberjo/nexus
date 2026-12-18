#!/bin/sh
# Sube la versión con commitizen y deja el commit y el tag listos para publicar.
# Lo usa el workflow «Release» y vale igual a mano. Los argumentos van a
# `cz bump`: `--prerelease alpha`, `--increment PATCH`, etc.
#
# cz (proveedor npm) reescribe package.json con dos espacios, y el repo usa
# tabuladores; y Cargo.lock guarda la versión del crate. Las dos cosas se
# arreglan aquí y entran en el mismo commit de bump. Imprime la versión nueva.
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
