# Dev container image for the app service (see compose.yaml).
# Built by initializeCommand on the host, not by Compose: Compose's bake builder
# rejects the Dockerfile that Dev Containers generates outside the build context.
FROM mcr.microsoft.com/devcontainers/typescript-node:22-bookworm

# PostgreSQL client matching the server (17); Debian bookworm only ships 15,
# and pg_dump refuses to dump a newer server. Uses the official PGDG repo.
RUN install -d /usr/share/postgresql-common/pgdg \
 && curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
      https://www.postgresql.org/media/keys/ACCC4CF8.asc \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" \
      > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends postgresql-client-17 \
 && rm -rf /var/lib/apt/lists/*

# GitHub CLI (PRs, CI runs and logs). Official apt repo of cli.github.com.
# Login once with `gh auth login`; kept in the gh-config volume.
RUN curl -fsSL -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
      https://cli.github.com/packages/githubcli-archive-keyring.gpg \
 && chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/*

# System libraries for headless Chromium (Playwright). Keep the version in sync
# with @playwright/test in package-lock.json; the browser itself is downloaded
# by post-create.sh into the playwright-cache volume.
ARG PLAYWRIGHT_VERSION=1.65.1
RUN npx -y playwright@${PLAYWRIGHT_VERSION} install-deps chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm

# Mount points owned by node: an empty named volume copies the ownership of the
# directory it is mounted on, so these volumes are not created as root.
# chown the parents too: `install -d -o` only sets the owner of the last path
# component, and VS Code must be able to create ~/.vscode-server/bin.
RUN mkdir -p \
      /home/node/.claude \
      /home/node/.vscode-server/extensions \
      /home/node/.cache/ms-playwright \
      /home/node/.config/gh \
 && chown -R node:node /home/node/.claude /home/node/.vscode-server /home/node/.cache /home/node/.config

ENV CLAUDE_CONFIG_DIR=/home/node/.claude
