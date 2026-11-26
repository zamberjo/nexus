#!/bin/sh
# Lanza los e2e con todo lo que la app necesita del sistema, sin pantalla:
# un bus de sesión D-Bus propio, un llavero gnome-keyring desbloqueado (el
# Secret Service donde Rust guarda el token de GitHub) y un X virtual (Xvfb).
set -eu
cd "$(dirname "$0")/../.."
exec dbus-run-session -- sh -c '
	printf "nexus-e2e" | gnome-keyring-daemon --unlock --components=secrets >/dev/null
	exec xvfb-run -a wdio run tests/e2e/wdio.conf.ts "$@"
' sh "$@"
