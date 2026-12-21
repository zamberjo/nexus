#!/bin/sh
# Runs the e2e suite headless with everything the app needs from the system:
# its own D-Bus session bus, an unlocked gnome-keyring (the Secret Service
# where Rust stores the GitHub token) and a virtual X server (Xvfb).
set -eu
cd "$(dirname "$0")/../.."
# The inner sh expands "$@": the single quotes are on purpose.
# shellcheck disable=SC2016
exec dbus-run-session -- sh -c '
	printf "nexus-e2e" | gnome-keyring-daemon --unlock --components=secrets >/dev/null
	# No WAYLAND_DISPLAY and GDK on X11: if the container can reach the desktop
	# Wayland (VS Code forwards it), GTK prefers it and the test windows would
	# show up there stealing focus. This way everything goes to Xvfb.
	exec env -u WAYLAND_DISPLAY GDK_BACKEND=x11 xvfb-run -a wdio run tests/e2e/wdio.conf.ts "$@"
' sh "$@"
