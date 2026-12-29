# Development and test environment for Nexus: everything Tauri v2 needs on Linux,
# without installing anything on the developer's machine.
FROM node:26.15.1-bookworm@sha256:46b1474ea201f33d5e7e48161021d9951de265d886ec0e638ebfb430ac3e84be

ARG DEBIAN_FRONTEND=noninteractive
# renovate: datasource=npm depName=pnpm
ARG PNPM_VERSION=12.31.0
# renovate: datasource=npm depName=@anthropic-ai/claude-code
ARG CLAUDE_CODE_VERSION=2.1.358
# renovate: datasource=npm depName=@colbymchenry/codegraph
ARG CODEGRAPH_VERSION=1.6.7
# renovate: datasource=crate depName=tauri-driver
ARG TAURI_DRIVER_VERSION=2.2.0
# renovate: datasource=pypi depName=commitizen
ARG COMMITIZEN_VERSION=4.21.1
# renovate: datasource=github-releases depName=cli/cli
ARG GH_VERSION=v2.108.0

# WebKitGTK/GTK headers to build the Tauri shell, WebKitWebDriver for the e2e
# tests (tauri-driver), Xvfb to run them without a display, and gnome-keyring +
# D-Bus so they use a real keyring (Secret Service).
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential file pkg-config \
        libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libdbus-1-dev \
        librsvg2-dev libayatana-appindicator3-dev libxdo-dev libssl-dev \
        webkit2gtk-driver xvfb xauth \
        dbus gnome-keyring libsecret-tools \
        pipx sudo \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g pnpm@${PNPM_VERSION} @colbymchenry/codegraph@${CODEGRAPH_VERSION}

# GitHub CLI, to open pull requests and read CI logs from inside the container.
# The release tarball is checked against GitHub's published checksums.
RUN version=${GH_VERSION#v} \
    && archive=gh_${version}_linux_$(dpkg --print-architecture).tar.gz \
    && cd /tmp \
    && curl -fsSLO https://github.com/cli/cli/releases/download/${GH_VERSION}/${archive} \
    && curl -fsSL https://github.com/cli/cli/releases/download/${GH_VERSION}/gh_${version}_checksums.txt \
        | grep " ${archive}$" | sha256sum -c - \
    && tar xzf ${archive} \
    && install -m 755 ${archive%.tar.gz}/bin/gh /usr/local/bin/gh \
    && rm -rf /tmp/gh_*

# The cache volumes are created as root. The `node` user may only run this
# script as root, and all it does is change their owner.
COPY own-volumes.sh /usr/local/bin/own-volumes
RUN chmod 755 /usr/local/bin/own-volumes \
    && echo 'node ALL=(root) NOPASSWD: /usr/local/bin/own-volumes' > /etc/sudoers.d/own-volumes \
    && chmod 440 /etc/sudoers.d/own-volumes

USER node
ENV CARGO_HOME=/home/node/.cargo \
    RUSTUP_HOME=/home/node/.rustup \
    CLAUDE_CONFIG_DIR=/home/node/.claude \
    # gh keeps its login next to Claude Code's, in the volume that survives rebuilds.
    GH_CONFIG_DIR=/home/node/.claude/gh \
    PATH=/home/node/.cargo/bin:/home/node/.local/bin:$PATH

RUN curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain stable \
        --component clippy,rustfmt \
    && cargo install tauri-driver --version ${TAURI_DRIVER_VERSION} --locked \
    && rm -rf /home/node/.cargo/registry \
    && pipx install commitizen==${COMMITIZEN_VERSION} \
    # Claude Code (native installer into ~/.local/bin). Its config, login and sessions
    # live in CLAUDE_CONFIG_DIR, which is a volume, so they survive an image rebuild.
    && curl -fsSL https://claude.ai/install.sh | bash -s ${CLAUDE_CODE_VERSION} \
    # If they don't exist, Docker creates the mount points' parents as root and the
    # app couldn't write its database to ~/.local/share/dev.nexus.app.
    && mkdir -p /home/node/.local/share/pnpm /home/node/.cargo/registry /home/node/.claude
