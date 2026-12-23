#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
REPO_ROOT="$(cd ../../.. && pwd)"

if [ -f "$REPO_ROOT/emsdk/emsdk_env.sh" ]; then
    source "$REPO_ROOT/emsdk/emsdk_env.sh"
fi
if [ -f "/content/build_space/emsdk/emsdk_env.sh" ]; then
    source "/content/build_space/emsdk/emsdk_env.sh"
fi

command -v emcc >/dev/null || { echo "emcc missing; skipping"; exit 0; }

OUT="$REPO_ROOT/public/benchmarks/emcc"
mkdir -p "$OUT"

# Standalone module: no JS glue and no imports, so loading it is plain WebAssembly.
emcc bench.c -o "$OUT/emcc_benchmark.wasm" \
  -O3 \
  --no-entry \
  -s STANDALONE_WASM=1 \
  -s EXPORTED_FUNCTIONS=_fibonacci,_count_primes,_matrix_multiply

echo "emcc -> $OUT/emcc_benchmark.wasm"
