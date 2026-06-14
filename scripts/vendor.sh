#!/usr/bin/env bash
# vendor.sh — refresh ./firmware.bin and ./manifest.json from an A1Keyer release.
#
# Usage: ./scripts/vendor.sh [version]
#   version: a tag like v0.1.0, or "latest" (default).
#
# Requires Node >= 18 (for native fetch).

set -euo pipefail
cd "$(dirname "$0")/.."
exec node scripts/vendor.mjs "$@"
