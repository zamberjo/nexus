#!/bin/sh
# Lanza los e2e con todo lo que la app necesita del sistema, sin pantalla:
# un bus de sesión D-Bus propio, un llavero gnome-keyring desbloqueado (el
# Secret Service donde Rust guarda el token de GitHub) y un X virtual (Xvfb).
set -eu
cd "$(dirname "$0")/../.."
# The inner sh expands "$@": the single quotes are on purpose.
# shellcheck disable=SC2016
exec dbus-run-session -- sh -c '
	printf "nexus-e2e" | gnome-keyring-daemon --unlock --components=secrets >/dev/null
	# Sin WAYLAND_DISPLAY y con GDK en X11: si el contenedor ve el Wayland del
	# escritorio (VS Code lo reenvía), GTK lo prefiere y las ventanas de los
	# tests saldrían allí robando el foco. Así todo va al Xvfb.
	exec env -u WAYLAND_DISPLAY GDK_BACKEND=x11 xvfb-run -a wdio run tests/e2e/wdio.conf.ts "$@"
' sh "$@"
