#!/usr/bin/env bash
set -euo pipefail

# Build the four swarm racks into public/wasm/swarm_<variant>.{js,wasm}.
# libomp.a and omp.h are committed in public/.

cd "$(dirname "${BASH_SOURCE[0]}")"

if [ -f "../../../emsdk/emsdk_env.sh" ]; then
    source "../../../emsdk/emsdk_env.sh"
fi
if [ -f "/content/build_space/emsdk/emsdk_env.sh" ]; then
    source "/content/build_space/emsdk/emsdk_env.sh"
fi

command -v em++ >/dev/null 2>&1 || { echo "em++ missing; skipping"; exit 0; }

OUT_DIR="../../../public/wasm"
PUBLIC_DIR="../../../public"
mkdir -p "$OUT_DIR"
OBJ_DIR="$(mktemp -d)"
trap 'rm -rf "$OBJ_DIR"' EXIT

# build <variant> <thread pool size, 0 = no threads> <compiler flags...>
build() {
  local name="$1" pool="$2"; shift 2
  local link=()
  [ "$pool" -eq 0 ] || link+=(-s PTHREAD_POOL_SIZE="$pool")
  case " $* " in *" -fopenmp "*) link+=(-L"$PUBLIC_DIR" -lomp) ;; esac

  emcc -c ../emcc_scalar/bench.c -o "$OBJ_DIR/$name.o" -O3 -DBENCH_KERNELS_ONLY "$@"
  # MODULARIZE with one export name per variant: all four can be loaded in one page.
  em++ swarm.cpp "$OBJ_DIR/$name.o" -o "$OUT_DIR/swarm_$name.js" \
    -std=c++17 -O3 --bind -I"$PUBLIC_DIR" \
    -s MODULARIZE=1 \
    -s EXPORT_NAME="createSwarm_$name" \
    -s INITIAL_MEMORY=64MB \
    --no-entry \
    "$@" ${link[@]+"${link[@]}"}
  echo "emcc -> $OUT_DIR/swarm_$name.js"
}

# Threads are created up front: the benchmark blocks the main thread, so a worker
# that has to be started during a run would never come up.
build simd    0 -msimd128
build threads 4 -pthread
build openmp  8 -pthread -fopenmp
build max     4 -pthread -msimd128
