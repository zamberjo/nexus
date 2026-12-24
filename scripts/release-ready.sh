#!/bin/sh
# Usage: scripts/release-ready.sh 0.2.0-alpha.17 → fails if the release lacks a Linux or Windows installer.
# macOS only warns: GitHub sometimes has no runner for it, and that must not hold back the rest.
set -eu
assets=$(gh release view "v$1" --repo "$GITHUB_REPOSITORY" --json assets --jq '.assets[].name')
has() { printf '%s\n' "$assets" | grep -qxF "$1"; }
missing=0
for name in Nexus_linux_amd64.deb Nexus_linux_x86_64.rpm Nexus_linux_x86_64.AppImage Nexus_windows_x64-setup.exe; do
	has "$name" || { echo "::error::$name is missing"; missing=1; }
done
has Nexus_macos_universal.dmg || echo "::warning::Published without the macOS installer. Re-run the failed jobs to add it."
exit $missing
