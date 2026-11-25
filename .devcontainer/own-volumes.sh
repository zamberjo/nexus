#!/bin/sh
# Da al usuario `node` los volúmenes de caché del devcontainer (Docker los crea como root).
# Rutas fijas: no acepta argumentos.
set -eu
chown node:node \
    /workspaces/nexus/node_modules \
    /workspaces/nexus/src-tauri/target \
    /home/node/.cargo/registry \
    /home/node/.local/share/pnpm \
    /home/node/.claude
