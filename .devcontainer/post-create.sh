#!/usr/bin/env bash
# Runs once after the dev container is created. Fails loudly on errors.
# System packages (psql 17, Chromium libraries) are in .devcontainer/Dockerfile.
set -euo pipefail

# Volumes mounted inside the bind-mounted workspace are created as root
sudo chown node:node node_modules storage

if [ -f package-lock.json ]; then npm ci; else npm install; fi

# Chromium for Playwright (e2e tests, screenshots); cached in a volume
npx playwright install chromium
