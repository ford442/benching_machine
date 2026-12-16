#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
REPO_ROOT="$(cd ../../.. && pwd)"

PHYSICS_WASM="$REPO_ROOT/public/benchmarks/physics/candy_physics.wasm"
command -v wasmedgec >/dev/null || { echo "wasmedgec missing; skipping"; exit 0; }

wasmedge compile --optimize=3 --enable-all "$PHYSICS_WASM" "${PHYSICS_WASM}" 
echo "wasmedgec -> ${PHYSICS_WASM}"
