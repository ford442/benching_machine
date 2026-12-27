#!/usr/bin/env bash
# Requires Cheerp: https://cheerp.io (packages install it into /opt/cheerp).
set -euo pipefail
cd "$(dirname "$0")"

CHEERP_CLANG="${CHEERP_CLANG:-/opt/cheerp/bin/clang++}"
if [ ! -x "$CHEERP_CLANG" ]; then
    echo "Cheerp not found at $CHEERP_CLANG (set CHEERP_CLANG); skipping."
    exit 0
fi

OUT=../../../public/benchmarks/cheerp
mkdir -p "$OUT"
# Emits an ES module loader plus cheerp_benchmark.wasm next to it.
"$CHEERP_CLANG" -target cheerp-wasm -O3 -cheerp-make-module=es6 \
    -o "$OUT/cheerp_benchmark.js" cheerp_benchmark.cpp
echo "Cheerp WASM built to public/benchmarks/cheerp"
