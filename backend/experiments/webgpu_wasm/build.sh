#!/usr/bin/env bash
set -euo pipefail

# Build the WebGPU dispatch-overhead benchmark (C++ side) into public/wasm/.
#
# Needs Emscripten 4.0.10+ for the `emdawnwebgpu` port, which is downloaded and
# cached on first use. The committed artifacts are built with the version in
# emsdk-version.txt; CI rebuilds with it and fails if they differ.

cd "$(dirname "${BASH_SOURCE[0]}")"

if [ -f "../../../emsdk/emsdk_env.sh" ]; then
    source "../../../emsdk/emsdk_env.sh"
fi

if [ -f "/content/build_space/emsdk/emsdk_env.sh" ]; then
    source "/content/build_space/emsdk/emsdk_env.sh"
fi

OUT_DIR="../../../public/wasm"
OUT_NAME="webgpu_bench"
OPT_LEVEL="${OPT_LEVEL:--O3}"

if ! command -v em++ >/dev/null 2>&1; then
    echo "[webgpu_wasm] em++ not found, skipping. Install Emscripten $(cat emsdk-version.txt): https://emscripten.org/docs/getting_started/downloads.html"
    exit 0
fi

mkdir -p "$OUT_DIR"

echo "Building WebGPU WASM benchmark with ${OPT_LEVEL}..."

em++ main.cpp -o "${OUT_DIR}/${OUT_NAME}.js" \
  -std=c++20 \
  "${OPT_LEVEL}" \
  --use-port=emdawnwebgpu \
  --closure=1 \
  -s MODULARIZE=1 \
  -s EXPORT_NAME=createWebGPUWasmBenchmark \
  -s ENVIRONMENT=web \
  -s ALLOW_MEMORY_GROWTH=1 \
  --no-entry \
  -s "EXPORTED_RUNTIME_METHODS=['ccall']"

echo "Build complete:"
echo "  ${OUT_DIR}/${OUT_NAME}.js"
echo "  ${OUT_DIR}/${OUT_NAME}.wasm"
