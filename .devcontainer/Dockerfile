# Entorno de desarrollo y tests de Nexus: todo lo que Tauri v2 necesita en Linux,
# sin instalar nada en la máquina del desarrollador.
FROM node:24-bookworm@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624

ARG DEBIAN_FRONTEND=noninteractive
# renovate: datasource=npm depName=pnpm
ARG PNPM_VERSION=11.5.1
# renovate: datasource=npm depName=@anthropic-ai/claude-code
ARG CLAUDE_CODE_VERSION=2.1.332
# renovate: datasource=npm depName=@colbymchenry/codegraph
ARG CODEGRAPH_VERSION=1.6.4
# renovate: datasource=crate depName=tauri-driver
ARG TAURI_DRIVER_VERSION=2.2.0
# renovate: datasource=pypi depName=commitizen
ARG COMMITIZEN_VERSION=4.20.1

# Cabeceras de WebKitGTK/GTK para compilar el shell de Tauri, WebKitWebDriver
# para los tests e2e (tauri-driver), Xvfb para ejecutarlos sin pantalla y
# gnome-keyring + D-Bus para que usen un llavero (Secret Service) real.
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential file pkg-config \
        libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libdbus-1-dev \
        librsvg2-dev libayatana-appindicator3-dev libxdo-dev libssl-dev \
        webkit2gtk-driver xvfb xauth \
        dbus gnome-keyring libsecret-tools \
        pipx sudo \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g pnpm@${PNPM_VERSION} @colbymchenry/codegraph@${CODEGRAPH_VERSION}

# Los volúmenes de caché se crean como root. El usuario `node` solo puede
# ejecutar como root este script, que únicamente les cambia el propietario.
COPY own-volumes.sh /usr/local/bin/own-volumes
RUN chmod 755 /usr/local/bin/own-volumes \
    && echo 'node ALL=(root) NOPASSWD: /usr/local/bin/own-volumes' > /etc/sudoers.d/own-volumes \
    && chmod 440 /etc/sudoers.d/own-volumes

USER node
ENV CARGO_HOME=/home/node/.cargo \
    RUSTUP_HOME=/home/node/.rustup \
    CLAUDE_CONFIG_DIR=/home/node/.claude \
    PATH=/home/node/.cargo/bin:/home/node/.local/bin:$PATH

RUN curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain stable \
        --component clippy,rustfmt \
    && cargo install tauri-driver --version ${TAURI_DRIVER_VERSION} --locked \
    && rm -rf /home/node/.cargo/registry \
    && pipx install commitizen==${COMMITIZEN_VERSION} \
    # Claude Code (instalador nativo en ~/.local/bin). Su configuración, login y sesiones
    # viven en CLAUDE_CONFIG_DIR, que es un volumen: sobreviven a reconstruir la imagen.
    && curl -fsSL https://claude.ai/install.sh | bash -s ${CLAUDE_CODE_VERSION} \
    # Si no existen, Docker crea como root los padres de los puntos de montaje y la
    # app no podría escribir su base de datos en ~/.local/share/dev.nexus.app.
    && mkdir -p /home/node/.local/share/pnpm /home/node/.cargo/registry /home/node/.claude
