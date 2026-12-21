#!/bin/sh
# Gives the `node` user ownership of the devcontainer's cache volumes (Docker creates them as root).
# Fixed paths: it takes no arguments.
set -eu
chown node:node \
    /workspaces/nexus/node_modules \
    /workspaces/nexus/src-tauri/target \
    /home/node/.cargo/registry \
    /home/node/.local/share/pnpm \
    /home/node/.claude
