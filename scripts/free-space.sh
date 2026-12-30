#!/bin/sh
# Usage: pnpm free-space [--all] [--dry-run]
# Empties what a build or a test run writes again. --all also empties the
# dependencies: node_modules, the pnpm store and, in the devcontainer, cargo's
# registry. --dry-run only says how much each one takes.
set -eu
cd "$(dirname "$0")/.."

all=false
dry_run=false
for option in "$@"; do
	case $option in
		--all) all=true ;;
		--dry-run) dry_run=true ;;
		*) echo "Unknown option $option. Usage: pnpm free-space [--all] [--dry-run]" >&2; exit 2 ;;
	esac
done

total=0
human() { awk -v kb="$1" 'BEGIN { if (kb >= 1048576) printf "%.1f GB", kb / 1048576; else printf "%.0f MB", kb / 1024 }'; }

# The folder itself stays: in the devcontainer most are volumes, which can't be removed from inside.
empty() {
	[ -d "$1" ] || return 0
	size=$(du -sk "$1" | cut -f1)
	total=$((total + size))
	printf '%10s  %s\n' "$(human "$size")" "$1"
	$dry_run || find "$1" -mindepth 1 -delete
}

for dir in src-tauri/target build .svelte-kit coverage; do empty "$dir"; done

if $all; then
	empty node_modules
	registry="${CARGO_HOME:-$HOME/.cargo}/registry"
	# Outside the devcontainer it isn't a volume of ours: the user's other Rust projects share it.
	if mountpoint -q "$registry" 2>/dev/null; then
		empty "$registry"
	else
		echo "      kept  $registry (shared with your other projects)"
	fi
	# Only drops the packages no project uses any more.
	$dry_run || pnpm store prune
fi

if $dry_run; then
	echo "$(human "$total") can be freed."
else
	echo "$(human "$total") freed."
	if $all; then echo "Run pnpm install before working again."; fi
fi
