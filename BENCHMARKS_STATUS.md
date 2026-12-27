# Benchmark Status Reference

This is the **single authoritative** status document (the former `docs/BENCHMARKS_STATUS.md` was merged into it).
It records which benchmarks run **real** code and which are **simulated** (ops/sec generated from a registry multiplier).

> **Rule:** a config is labelled **Real** only if its registry status is `real` *and* every build artifact it declares
> exists in the repository. CI rebuilds only the WebGPU dispatch module (to check the committed copy), so any other missing artifact means the config is simulated.

## Summary by Config

The table below is generated from `shared/benchmark-registry.json` (`compilation.status`, `artifacts[]`, `requires[]`)
plus artifact presence in the repo. Edit the registry and run `npm run status:generate`; CI runs `npm run status:check`
and fails if this table is stale.

<!-- BEGIN GENERATED STATUS TABLE (npm run status:generate) -->
<!-- Do not edit by hand: regenerated from shared/benchmark-registry.json. CI fails if stale. -->

**22 of 22 racks** can run real code in the web UI from a stock checkout (artifact present; browser requirements permitting — see "Needs at runtime"). Any others are simulated (registry multiplier) until their artifact is built and committed. 2 config(s) with no real build are hidden from the web UI. A run can still fall back at runtime; each result records `executionMode` and `fallbackReason` (see below).

| Config ID | Name | Family | Registry status | Artifacts | Web UI status | Needs at runtime | CLI / API (Node) |
|-----------|------|--------|-----------------|-----------|---------------|------------------|------------------|
| `js_inline` | Inline Script | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_external` | External File | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_wasm_std` | JS + WASM | wasm | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_terser` | JS + Terser | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_closure` | Closure Compiler | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_esbuild` | esbuild | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_swc` | SWC | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_tsc` | TypeScript (tsc) | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `js_bigint` | JS BigInt | js | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `wasm_rust` | Rust (wasm-pack) | wasm | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `wasm_cheerp` | Cheerp (C++) | wasm | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `wasm_emcc` | Emscripten (C) | wasm | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `wasm_javy` | Javy (JS→WASM) | wasm | simulated | — | ⚠️ Hidden (no real build) | — | ⚠️ Simulated |
| `wasm_as` | AssemblyScript Suite | wasm | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `wasm_simd` | WASM + SIMD | wasm | real | ✓ in repo | ✅ Real | — | ✅ Real |
| `wasm_threads` | WASM + Threads | wasm | real | ✓ in repo | ✅ Real | COOP/COEP isolation | ✅ Real |
| `wasm_openmp` | WASM + OpenMP | wasm | real | ✓ in repo | ✅ Real | COOP/COEP isolation | ✅ Real |
| `wasm_max` | WASM Max | wasm | real | ✓ in repo | ✅ Real | COOP/COEP isolation | ✅ Real |
| `wasm64` | WASM64 | wasm | real | ✓ in repo | ✅ Real | Memory64 | ⚠️ Simulated |
| `wasmfs` | WASMFS | wasm | simulated | — | ⚠️ Hidden (no real build) | — | ⚠️ Simulated |
| `webgl_compute` | WebGL Compute | gpu | real | — | ✅ Real | WebGL2 | ⚠️ Simulated |
| `webgpu_compute` | WebGPU Compute | gpu | real | — | ✅ Real | WebGPU | ⚠️ Simulated |
| `webgpu_dispatch` | WebGPU Dispatch Overhead | gpu | real | — | ✅ Real | WebGPU | ⚠️ Simulated |
| `webgpu_dispatch_wasm` | WebGPU Dispatch (WASM) | wasm | real | ✓ in repo | ✅ Real | WebGPU | ⚠️ Simulated |

### Why some configs have no real build

- `wasm_javy`: Javy is not part of the build: no QuickJS-in-WASM module is produced, so no JS runs inside WASM. Results are the registry multiplier.
- `wasmfs`: No WASMFS build yet: it needs an Emscripten -sWASMFS build and a file I/O workload, which the suite does not define. Results are the registry multiplier.

### Workloads

Test names and parameters are shared by the web UI, `cli.js run --config` and `/api/run`. A config runs for real only the workloads its module exports.

| Workload ID | Test name | What 1 op is | Runs in Node | Real in Node for | Browser implementation |
|-------------|-----------|--------------|--------------|------------------|------------------------|
| `fibonacci` | Fibonacci (Base) | Recursive fibonacci(20); 1 op = one call | ✅ Yes | `js_inline`, `js_external`, `js_terser`, `js_closure`, `js_esbuild`, `js_swc`, `js_tsc`, `js_bigint`, `wasm_rust`, `wasm_cheerp`, `wasm_emcc`, `wasm_as`, `wasm_simd`, `wasm_threads`, `wasm_openmp`, `wasm_max` | `runWasmBenchmark() in src/utils/workloads.js` |
| `fibonacci_wasm_opt` | Fibonacci (wasm-opt) | Assumed wasm-opt gain on the base result; the optimised binary is never timed | ~ Derived (fibonacci × 1.3) | — | `runWasmBenchmark() in src/utils/workloads.js` |
| `fibonacci_wasmedge_aot` | Fibonacci (WasmEdge AOT) | Assumed WasmEdge AOT gain on the base result; AOT is never executed | ~ Derived (fibonacci × 2) | — | `runWasmBenchmark() in src/utils/workloads.js` |
| `prime_check` | Prime Check | Trial-division primality of every integer below 10,000; 1 op = one sweep | ✅ Yes | `js_inline`, `js_external`, `js_terser`, `js_closure`, `js_esbuild`, `js_swc`, `js_tsc`, `js_bigint`, `wasm_rust`, `wasm_cheerp`, `wasm_emcc`, `wasm_simd`, `wasm_threads`, `wasm_openmp`, `wasm_max` | `runWasmBenchmark() in src/utils/workloads.js` |
| `matrix_multiply` | Matrix Multiply (64x64) | Allocate, fill and multiply two 64x64 float64 matrices; 1 op = one product | ✅ Yes | `js_inline`, `js_external`, `js_terser`, `js_closure`, `js_esbuild`, `js_swc`, `js_tsc`, `js_bigint`, `wasm_rust`, `wasm_cheerp`, `wasm_emcc`, `wasm_as`, `wasm_simd`, `wasm_threads`, `wasm_openmp`, `wasm_max` | `runWasmBenchmark() in src/utils/workloads.js` |
| `wasm_startup` | WASM Compile + Instantiate | WebAssembly.compile() and instantiate() of the 6 KB AssemblyScript module plus one fibonacci(10) call, fetch excluded; 1 op = one cold start | ✅ Yes | `js_wasm_std` | `runWasmBenchmark() in src/utils/workloads.js` |
| `physics_sim` | Physics Sim (Multi-Agent) | One 16 ms step of 1,000 boids; 1 op = one step | ✅ Yes | `wasm_emcc`, `wasm_simd`, `wasm_threads`, `wasm_openmp`, `wasm_max` | `runWasmBenchmark() in src/utils/workloads.js` |
| `webgl_matrix` | Matrix Multiply WebGL (256x256) | Fragment-shader matrix multiply | 🌐 Browser only | — | `public/webgl-benchmarks.js` |
| `webgl_particles` | Particle Simulation WebGL (10000 particles) | Fragment-shader particle update | 🌐 Browser only | — | `public/webgl-benchmarks.js` |
| `webgl_image` | Image Processing WebGL (512x512) | Fragment-shader 3x3 convolution | 🌐 Browser only | — | `public/webgl-benchmarks.js` |
| `webgpu_matrix_naive` | Matrix Mult (Naive Global) | 512x512 compute-shader multiply, global memory | 🌐 Browser only | — | `public/webgpu-benchmarks.js` |
| `webgpu_matrix_tiled` | Matrix Mult (Tiled Shared) | 512x512 compute-shader multiply, workgroup tiles | 🌐 Browser only | — | `public/webgpu-benchmarks.js` |
| `webgpu_physics` | Physics Simulation | Compute-shader particles, 10,000 x 10 steps | 🌐 Browser only | — | `public/webgpu-benchmarks.js` |
| `webgpu_image` | Image Processing | 512x512 compute-shader convolution | 🌐 Browser only | — | `public/webgpu-benchmarks.js` |
| `webgpu_ray_marching` | Ray Marching | 256x256 compute-shader ray marching | 🌐 Browser only | — | `public/webgpu-benchmarks.js` |
| `webgpu_dispatch` | Dispatch Overhead (FPS) | 5,000 frames of one uniform write and one 16-workgroup dispatch, until the GPU has finished; 1 op = one frame | 🌐 Browser only | — | `public/gpu-benchmark-runner.js, src/utils/webgpuWasmBenchLoader.js` |
| `webgpu_command_encoding` | Command Encoding Ops/Sec | The same run, timing only the CPU-side encode and submit loop; 1 op = one frame | 🌐 Browser only | — | `public/gpu-benchmark-runner.js, src/utils/webgpuWasmBenchLoader.js` |

<!-- END GENERATED STATUS TABLE -->

## Execution mode in the app

"Registry status" and "Web UI status" above describe what a stock checkout *can* do. What a particular run
*did* is recorded on every result, because browser conditions (WebGPU, cross-origin isolation, a failed module load)
can still force a fallback.

| Field | Where | Values |
|-------|-------|--------|
| `executionMode` | each test result, and the config that owns it | `real` — measured by running the artifact/API · `simulated` — multiplier or fixed constant · `partial` (config only) — some tests real, some derived/simulated |
| `fallbackReason` | any result that is not `real` | Human-readable cause, e.g. *Required build artifact not found: …*, *WebGPU is unavailable…*, *Derived from the measured base result with a fixed gain factor* |

Data saved before these fields existed (older snapshots, `public/baseline-benchmarks.json`) has no mode and is shown as
**? Unverified** — it is never assumed to be real.

What you see in the UI:

- **Rack units / unit detail**: ✓ Real · ~ Simulated · ⚠ Partial · ? Unverified badge; hover for the `fallbackReason`. The unit detail also lists the mode of each test.
- **Compiler Charts**: an icon badge on every bar/row/step (hover for the reason); heatmap cells for simulated/partial results are hatched.
- **Banner**: shown above the views when more than half of the configs that have results are simulated, grouped by reason.
- **Dev-mode config list**: `src/utils/artifactProbe.js` HEAD-checks every declared artifact at startup and probes WebGPU/WebGL2/cross-origin isolation, so each config shows *Ready* or *Will simulate* (with the reason) before you run anything.

Known partial config: `wasm_as` — the base Fibonacci run is measured, but the **wasm-opt** and **WasmEdge AOT** bars are
the base result × a fixed factor (1.3× / 2.0×), so they are tagged `simulated` and the config is `partial`.

`cli.js run --config` and `POST /api/run` (`backend/benchmarks/configs.js`) record the same fields. Results measured in Node
also carry `runtime: "node"`, and a config lists workloads its module does not implement under `skipped`. Simulated scores are
on a different scale from measured ones, so compare real results only with other real results.

`js_wasm_std` measures a cold start, not kernel throughput: `WebAssembly.compile()` + `instantiate()` of the committed
AssemblyScript module plus one call, with the bytes already fetched. Each iteration appends a unique custom section so
the engine's compiled-module cache cannot answer. The speedup chart leaves this test out of its average.

## Reading the Numbers

Observed in headless Chrome 159 on a 4-core cloud VM. Treat them as things to check on your hardware, not as results.

- **The JS minifiers are mostly within run-to-run noise (about ±10%)**, because V8 optimises the same kernels either way.
  SWC's prime check is the exception (about 25% slower): its output turns `is_prime` into an immediately invoked
  function inside the loop.
- **`wasm_openmp` Fibonacci is about half that of the other Emscripten racks, from identical WASM.** V8 inlines the
  recursion in the smaller modules and not in the OpenMP one; with `--js-flags=--no-wasm-inlining` the others drop to
  the same figure.
- **Physics Sim** separates the flags: SIMD (one thread) is fastest, then scalar, then wasm64 and OpenMP. The
  `std::thread` racks (`wasm_threads`, `wasm_max`) spawn and join 4 threads every step, which costs far more than
  1,000 boids of work.

## Building Real WASM Benchmarks

### Prerequisites

See `CLAUDE.md` for detailed toolchain setup. Quick checklist:

- Node.js ≥ 18
- Rust + cargo (for `wasm_rust`): https://rustup.rs
- wasm-pack (for `wasm_rust`): `npm install -g wasm-pack`
- Emscripten (for threads/SIMD/OpenMP): https://emscripten.org/docs/getting_started
- AssemblyScript (for `wasm_as`): `npm install -g assemblyscript`
- Binaryen (for `wasm-opt`): `npm install -g binaryen`
- WasmEdge (for AOT, optional): https://wasmedge.org/docs/start/install

### Build Commands

```bash
# Rust → WASM (wasm_rust)
npm run build:rust

# AssemblyScript suite with wasm-opt and WasmEdge AOT (wasm_as)
npm run build:physics

# The JS racks (also runs as part of `npm run build`)
npm run build:js

# Emscripten: scalar C baseline and wasm64 (wasm_emcc, wasm64)
npm run build:emcc

# Emscripten: the four swarm racks (wasm_simd, wasm_threads, wasm_openmp, wasm_max)
npm run build:omp

# Emscripten: WebGPU dispatch overhead (webgpu_dispatch_wasm), Emscripten 4.0.10+
npm run build:webgpu

# All WASM at once
npm run build:all-wasm

# Cheerp (C++ → WASM) — requires Cheerp toolchain
npm run build:cheerp
```

## GPU Benchmarks (Browser Only)

GPU benchmarks **only run in the browser**. `run --config` returns tagged, fixed simulation scores for them; `run --gpu` times CPU approximations.

| Config | WebGL | WebGPU | Notes |
|--------|-------|--------|-------|
| `webgl_compute` | ✓ | ✗ | Works in all modern browsers |
| `webgpu_compute` | ✗ | ✓ | Chrome/Edge 113+; requires COOP/COEP headers |
| `webgpu_dispatch` / `webgpu_dispatch_wasm` | ✗ | ✓ | Same loop from JS and from C++; see `AGENTS.md` section 4 |

### Running GPU Tests

1. Start the web UI: `npm run web`
2. Click "🎮 GPU Benchmarks"
3. Observe results in hallway or chart view

If GPU tests fail to initialize:
- Ensure `public/gpu-benchmark-runner.js` is loaded
- Check browser console for `navigator.gpu` availability
- Verify COOP/COEP headers are set (dev server sets these)

## CLI

`node backend/cli.js run --config <id>[,<id>]` runs racks by config ID, with the workloads and test names of the web UI
(see the tables above for what is real in Node). The suite flags below are separate; `--cpu` shares its workloads with `--config js_inline`.

| Suite | Status | Notes |
|-------|--------|-------|
| CPU (`--cpu`) | ✅ Real | Benchmark.js: Fibonacci, prime check, matrix multiply in Node. |
| Memory (`--memory`) | ✅ Real | Benchmark.js in Node. |
| Compilation (`--compilation`) | ✅ Real | Compiles an inline binary with `new WebAssembly.Module()`. |
| GPU (`--gpu`) | ⚠️ Simulated | Node has no WebGL/WebGPU context; pure-JS CPU implementations approximate the workload and are labelled "CPU". |

## Performance Expectations

These are the **simulation multipliers** from the registry (used when a config is simulated), not measurements.

### CPU-Only Baseline (js_inline = 1.0×)
- **WASM** (no threads/SIMD): **2.3–2.5×**
- **WASM + SIMD**: **3.5×**
- **WASM + Threads**: **4.0×**
- **WASM + OpenMP**: **4.3×** (best for multi-threaded workloads)
- **WASM Max** (Threads + SIMD): **4.5×** (threads scheduling overhead can offset SIMD gains)
- **WASM64**: **2.3×** (minimal addressing overhead)
- **WASMFS**: **2.0×** (filesystem abstraction overhead)

### GPU (with RTX 3080 / equivalent)
- **WebGL Compute**: **8.0×** (shader compilation slower than WebGPU)
- **WebGPU Compute**: **12.0×** (optimized compute path)

## Baseline Scenarios

Pre-computed baseline benchmarks are available in `public/baseline-benchmarks.json`:

1. **`baseline_cpu`** — Standard CPU machine (no GPU)
   - Useful for CI/CD comparisons
   - Generated on: Intel i7/AMD Ryzen 7

2. **`baseline_gpu`** — GPU-enabled machine (NVIDIA RTX 3080)
   - Includes WebGL/WebGPU results
   - Shows GPU acceleration gains

Load baselines from the web UI:
- Click "💾 Load CPU Baseline" or "💾 Load GPU Baseline"
- View immediately without running benchmarks

## How to Generate Baseline Benchmarks

### Setup

1. Ensure all WASM toolchains are installed (see Prerequisites above)
2. Build all WASM benchmarks: `npm run build:all-wasm`
3. Start the web UI: `npm run web`

### CPU-Only Baseline

```bash
# Navigate to http://localhost:3000
# Click "▶ Run Full Suite"
# Wait for completion (~5–10 minutes)
# Results appear in Hallway and Chart views
# Save snapshot via "💾 Save Results" button
# Export JSON and store in version control
```

### GPU Baseline

Same steps, but click "🎮 GPU Benchmarks" instead.

### Multi-VM Comparison

For realistic comparison across hardware:

1. **VM 1: CPU-only**
   - Run: `npm run web` → "▶ Run Full Suite"
   - Export results to `baseline-cpu-<platform>-<date>.json`

2. **VM 2: GPU-enabled**
   - Run: `npm run web` → "🎮 GPU Benchmarks"
   - Export results to `baseline-gpu-<platform>-<date>.json`

3. **Merge and deploy**
   - Update `public/baseline-benchmarks.json` with new scenarios
   - Commit to repo
   - Users can now "💾 Load [CPU|GPU] Baseline" without waiting

## Testing New Configs

Config data lives in one place, `shared/benchmark-registry.json` (see `CLAUDE.md` → "How to Add a New Compilation Config").
When adding a config (e.g., `wasm_simdx4`):

1. Add it to `configurations[]` in the registry with `compilation.status`, a `multiplier`, and — if it loads a build
   artifact — `artifacts: ["public/…"]` (and `requires: ["webgpu" | "webgl2" | "crossOriginIsolation"]` if applicable).
2. `npm run config:generate` and `npm run status:generate`; commit the regenerated files.
3. If it loads a build artifact, add a `case` in `src/utils/wasmLoader.js` and the id to `loaderConfigs`.
4. Test via the web UI: "💾 Load CPU Baseline" to see it in the hallway, then "▶ Run Full Suite" and check the badge —
   a **~ Simulated** badge tells you the real path was not taken, and its tooltip says why.
5. Only mark it `real` if the artifact is committed (or a CI build step produces it). `npm run check:artifacts` verifies this.

## Troubleshooting

### Everything shows ~ Simulated
- **Cause**: artifacts are not built/served, or the page lacks WebGPU / cross-origin isolation.
- **Fix**: hover a badge for the exact `fallbackReason`; build per the commands above; run `npm run check:artifacts`.

### GPU benchmarks show 0 ops/sec
- **Cause**: Browser doesn't support WebGL2 or WebGPU
- **Fix**: Check `navigator.gpu` in console; try Chrome/Edge latest

### WASM modules fail to load
- **Cause**: Artifacts not built or wrong path
- **Fix**: Run `npm run build:all-wasm` and rebuild frontend

### Baseline JSON won't load
- **Cause**: Path incorrect or CORS issue
- **Fix**: Ensure `public/baseline-benchmarks.json` exists; clear browser cache

### Multipliers seem unrealistic
- **Cause**: Running on different hardware than baseline
- **Fix**: Generate new baseline on target hardware; ratios matter more than absolute values

---

**Last Updated**: December 27, 2026
**Maintainers**: Benchmark suite team
