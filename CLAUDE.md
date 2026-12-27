# CLAUDE.md — Benching Machine Developer Guide

## Project Purpose

Benching Machine is a benchmark suite for comparing **web compilation strategies** — not just runtime performance on a given machine, but the relative gains from different toolchains, compilers, and hardware targets. The primary analytical goal is:

> "Which compilation method wins which workload, and by how much?"

The app has two modes:
- **CLI** (`npm run bench`) — Node.js benchmark runner via Benchmark.js
- **Web UI** (`npm run web`) — React app with an immersive server rack visualization + compiler comparison charts

---

## Directory Structure

```
benching_machine/
├── shared/
│   └── benchmark-registry.json # CANONICAL config source (hand-edited — see below)
├── scripts/
│   ├── generate-benchmark-config.js  # Generates configs.generated.js + benchmarkRegistry.js
│   ├── generate-status-doc.js        # Regenerates the table in BENCHMARKS_STATUS.md (--check in CI)
│   ├── smoke-webgpu-dispatch.js      # Runs both WebGPU dispatch racks in headless Chrome (CI)
│   ├── smoke-racks.js                # Runs every CPU rack in headless Chrome under a sub-path (CI)
│   ├── build-js.js                   # Builds the JS racks into public/benchmarks/js/
│   ├── verify-artifacts.js           # Every rack's files present in public/, build/ or on a site
│   ├── check-artifacts.js            # Declared artifacts vs registry status
│   └── lib/status.js                 # Shared "effective status" rule for the two scripts above
├── backend/
│   ├── cli.js                  # CLI entry point (Commander.js)
│   ├── server.js               # Optional Express API (port 4000)
│   └── benchmarks/
│       ├── configs.js          # Runs configs by ID: real in Node where possible, else simulated
│       ├── workloads/          # runInNode() per workload, target loaders, child-process worker
│       ├── configs.generated.js # GENERATED — do not hand-edit
│       ├── compilation.js      # CLI compilation benchmarks (Benchmark.js)
│       ├── cpu.js              # CPU benchmarks (Fibonacci, Prime, Matrix)
│       ├── memory.js           # Memory benchmarks
│       ├── gpu.js              # GPU benchmarks (CPU approximations in CLI)
│       └── index.js            # Module re-exports
│   └── experiments/
│       ├── emcc_scalar/        # Shared C kernels; scalar (wasm_emcc) and wasm64 builds
│       ├── physics/            # AssemblyScript + wasm-opt + WasmEdge AOT
│       ├── swarm/              # One build per flag set: simd, threads, openmp, max
│       ├── webgpu_wasm/        # C++ WebGPU dispatch overhead (emdawnwebgpu)
│       └── benchmark1/         # Misc GPU dispatch experiments
├── src/
│   ├── App.js                  # React root, state management
│   ├── index.js                # React entry point
│   ├── generated/
│   │   └── benchmarkRegistry.js # GENERATED — do not hand-edit
│   ├── components/
│   │   ├── BenchmarkRunner.js  # Control panel + config runner; imports generated config data
│   │   ├── HallwayVisualization.js  # View mode switcher (hallway / charts)
│   │   ├── Hallway3DView.js    # Immersive server rack view
│   │   ├── RackUnitDetail.js   # Zoomed per-rack unit detail
│   │   ├── CompilerComparisonView.js  # Analytical compiler charts
│   │   ├── ExecutionModeBadge.js      # ✓ Real / ~ Simulated / ⚠ Partial badge (+ fallback tooltip)
│   │   └── SimulationBanner.js        # Banner when >50% of the suite is simulated
│   └── utils/
│       ├── workloads.js        # Browser runner + simulator for the shared workload registry
│       ├── benchApi.js         # Optional bench server client (REACT_APP_USE_BACKEND=true)
│       ├── wasmLoader.js       # Dynamic WASM module loader (throws typed LoaderError)
│       ├── webgpuWasmBenchLoader.js  # Loads + drives the C++ WebGPU dispatch module
│       ├── dispatchComparison.js     # JS vs C++ rows for the dispatch chart
│       ├── wasmStartup.js      # Compile + instantiate target for js_wasm_std
│       ├── artifactProbe.js    # Startup HEAD-check of registry artifacts + browser capability probe
│       ├── executionMode.js    # executionMode / fallbackReason helpers (tagging, summaries, stats)
│       ├── machineProfiles.js  # Re-exports generated machineProfiles + helpers
│       └── snapshotManager.js  # Save/load/diff benchmark snapshots
├── public/
│   ├── webgl-benchmarks.js     # WebGL fragment shader compute
│   ├── webgpu-benchmarks.js    # WebGPU WGSL compute shaders
│   └── gpu-benchmark-runner.js # GPU coordinator
├── BENCHMARKS_STATUS.md        # Real vs simulated status per benchmark
├── ARCHITECTURE.md             # System design overview
└── QUICKSTART.md               # 2-minute setup guide
```

---

## Run Commands

```bash
# Install dependencies
npm install

# Web UI (port 3000)
npm run web

# CLI benchmark runner
npm run bench
npm run bench -- --cpu
npm run bench -- --memory
npm run bench -- --compilation
npm run bench -- --gpu
npm run bench -- --output results.json

# Web racks by config ID (takes precedence over the suite flags)
node backend/cli.js run --config wasm_rust,wasm_as

# Tests
npm test
npm run test:backend

# Build, check every rack's files are in build/, upload, check the deployed site
npm run deploy

# Backend API server (port 4000, optional)
node backend/server.js

# List available CLI benchmarks
node backend/cli.js list
```

---

## Build Commands (WASM / Native)

These are required for "real" (non-simulated) WASM benchmarks. See `BENCHMARKS_STATUS.md` for what is real vs mocked.

```bash
# Rust → WASM via wasm-pack (produces public/benchmarks/rust/)
npm run build:rust

# JS racks through terser, closure, esbuild, swc, tsc (produces public/benchmarks/js/; runs in prebuild)
npm run build:js

# C → WASM scalar + wasm64 via Emscripten (produces public/benchmarks/emcc/)
npm run build:emcc

# C++ → WASM swarm variants via Emscripten (produces public/wasm/swarm_*)
npm run build:omp

# AssemblyScript → WASM (produces public/benchmarks/physics/)
npm run build:physics

# C++ → WASM WebGPU dispatch benchmark (produces public/wasm/webgpu_bench.*)
npm run build:webgpu

# C++ → WASM via Cheerp (requires Cheerp toolchain installed)
npm run build:cheerp
```

### Toolchain Prerequisites

| Tool | Used By | Install |
|------|---------|---------|
| Rust + Cargo | wasm_rust | https://rustup.rs |
| wasm-pack | wasm_rust | `npm install -g wasm-pack` |
| Emscripten (emcc) | wasm_emcc, wasm64, wasm_simd, wasm_threads, wasm_openmp, wasm_max, webgpu_dispatch_wasm (4.0.10+; pinned in `backend/experiments/webgpu_wasm/emsdk-version.txt`) | https://emscripten.org/docs/getting_started/downloads.html |
| AssemblyScript (asc) | wasm_as | `npm install -g assemblyscript` |
| wasm-opt | wasm_as (opt stage) | ships with binaryen — `npm install -g binaryen` |
| WasmEdge | wasm_as (AOT stage) | https://wasmedge.org/docs/start/install |
| Cheerp | wasm_cheerp (installs to `/opt/cheerp`; `CHEERP_CLANG` overrides) | https://cheerp.io |
| Node.js ≥ 18 | all | https://nodejs.org |

---

## How to Add a New Compilation Config

Benchmark configuration has a **single hand-edited source file**: `shared/benchmark-registry.json`. Backend and frontend both import *generated* modules derived from it — never add configs directly to `backend/benchmarks/configs.js` or `src/components/BenchmarkRunner.js`.

1. **`shared/benchmark-registry.json`** — add an entry to `configurations[]`:
   ```json
   {
     "id": "js_esbuild",
     "name": "esbuild",
     "desc": "Go-based bundler/minifier",
     "color": "#ffcc00",
     "compilation": {
       "family": "js",
       "toolchain": "esbuild",
       "backend": "Go",
       "language": "JavaScript",
       "optLevel": "minify",
       "flags": ["--minify", "--bundle"],
       "postProcess": [],
       "status": "simulated"
     },
     "multiplier": 1.08,
     "workloads": ["fibonacci", "prime_check", "matrix_multiply"]
   }
   ```
   `status` is one of `'real' | 'simulated' | 'experimental'`. `multiplier` is the simulation factor used by both the CLI and the frontend fallback simulation. `workloads` lists ids from the registry's `workloads[]`, which holds every test name and parameter. `hidden: true` keeps a config with no real build out of the web UI. If Node can run the config, add `nodeTarget` (a loader in `backend/benchmarks/workloads/targets.js`).

   To add a workload, add it to `workloads[]`, then implement it in `backend/benchmarks/workloads/` and `src/utils/workloads.js`.

2. **Regenerate**: run `npm run config:generate`. This regenerates:
   - `backend/benchmarks/configs.generated.js` (CommonJS, imported by `backend/benchmarks/configs.js`)
   - `src/generated/benchmarkRegistry.js` (ESM, imported by `src/components/BenchmarkRunner.js` and `src/utils/machineProfiles.js`)

   Commit the regenerated files alongside the registry change. `npm run config:check` (run in CI) fails the build if the generated files are stale relative to the registry.

3. **`src/utils/wasmLoader.js`** — if the config loads a build artifact (JS or WASM), add a `case` for its `id` (paths come from `artifacts[]`), and list the id in the registry's `loaderConfigs`. A config with no toolchain support stays `simulated` and `hidden`, out of that list, with a `simulatedReason` that the CLI reports as its `fallbackReason`.

4. **`BENCHMARKS_STATUS.md`** — the status table is generated: run `npm run status:generate` and commit it (`npm run status:check` runs in CI). If the config loads a build artifact, list it in the registry's `artifacts[]` (and any browser needs in `requires[]`); a config is only labelled Real in the docs when those artifacts are in the repo.

Hand-editing the config data in `backend/benchmarks/configs.js`, `src/components/BenchmarkRunner.js`, `src/utils/machineProfiles.js`, or either `*.generated.js` file will be overwritten (or caught by `npm run config:check`) the next time the registry is regenerated.

---

## Data Model

Each benchmark config flows through the app as:

```js
{
  id: 'wasm_rust',
  name: 'Rust (wasm-pack)',
  desc: 'LLVM/Rust Toolchain',
  color: '#dea584',
  compilation: { family, toolchain, backend, language, optLevel, flags, postProcess, status },
  tests: [                         // populated after running
    { name: 'Fibonacci (Base)', opsPerSec: 312000, stats: { mean, deviation, margin } },
    { name: 'Prime Check',      opsPerSec: 270000, stats: { ... } },
    ...
  ]
}
```

`benchmarkData` = `{ timestamp: ISO string, configurations: Config[] }` — passed as React state from `App.js` down through `BenchmarkRunner` and `HallwayVisualization`.

---

## Compilation Families

Configs are grouped into these families for chart views:

| family | configs |
|--------|---------|
| `js` | js_inline, js_external, js_bigint, js_terser, js_closure, js_esbuild, js_swc, js_tsc |
| `wasm` | js_wasm_std, wasm_rust, wasm_cheerp, wasm_as, wasm_simd, wasm_threads, wasm_openmp, wasm_max, wasm_emcc, wasm64, webgpu_dispatch_wasm (hidden: wasmfs, wasm_javy) |
| `gpu` | webgl_compute, webgpu_compute |

---

## Visualization Modes

`HallwayVisualization.js` controls which view is shown via `viewMode` state:

| mode | component | description |
|------|-----------|-------------|
| `'hallway'` | `Hallway3DView` | Immersive server rack, animated ops/sec bars |
| `'comparison'` | `CompilerComparisonView` | Analytical charts for compiler comparison |

Toggle buttons are rendered in the view controls header.

### CompilerComparisonView Chart Types

| Chart | What it shows |
|-------|--------------|
| **Grouped Bars** | ops/sec per test, one bar-group per test, colored bars per compiler |
| **Speedup** | Geometric mean of per-test ratios to `js_inline`, over shared tests, sorted descending |
| **Pipeline Waterfall** | AssemblyScript: Base → wasm-opt → WasmEdge AOT step gains |
| **Heatmap** | Compiler × test grid, color = % of best-in-column |
| **WebGPU Dispatch** | `webgpu_dispatch` (JS) vs `webgpu_dispatch_wasm` (C++): ratio and µs per frame for each shared test |

---

## Snapshot / Version Tracking

`src/utils/snapshotManager.js` provides:

```js
saveSnapshot(benchmarkData)     // persist to localStorage + optional JSON download
loadSnapshot()                  // retrieve from localStorage
diffSnapshots(baseline, current) // returns delta ops/sec and % change per config+test
```

Use **Save Results** / **Compare to Saved** buttons in BenchmarkRunner to track performance changes when compilers are upgraded or new configs are added.

---

## Asset Pipeline & Artifacts

| Command | Purpose |
|---------|---------|
| `npm run copy:assets` | Copies `design/rack_unit_*.png` → `public/design/` (auto-run by `npm run web` / `npm run build`) |
| `npm run build:all-wasm` | js, physics, emcc, omp, rust, cheerp, webgpu builds, then `copy:assets`. Missing toolchains skip with a message |
| `npm run verify:artifacts [build\|URL]` | Fails if any visible rack's file or rack image is missing from `public/`, `build/` (runs after `npm run build`) or a deployed site |
| `npm run check:artifacts` | Git-tracked artifacts vs status labels (CI, warn-only) |
| `npm run deploy` | `build` (with the check above), then `deploy.py`, which re-checks the live site |

Output locations (all consumed by the loaders): js → `public/benchmarks/js/`, physics → `public/benchmarks/physics/`, emcc → `public/benchmarks/emcc/`, rust → `public/benchmarks/rust/`, cheerp → `public/benchmarks/cheerp/`, swarm/webgpu → `public/wasm/`.

Committed vs built: every rack's artifact is committed, so a checkout can be built and deployed without any native toolchain. Rebuild and commit after changing a kernel or build script. Large rack images (7–8 MB each) are *not* committed in `public/design/`; they are copied from `design/`. CI rebuilds the JS and Emscripten artifacts and fails if the committed copies differ; Rust and Cheerp are not rebuilt in CI.

---

## Real vs Simulated Benchmarks

`BENCHMARKS_STATUS.md` is the single authoritative status document. Every result the web UI produces carries
`executionMode: 'real' | 'simulated' | 'partial'` and, when not real, a `fallbackReason` string; the UI shows these as
badges (rack units, unit detail, all compiler charts) and a banner when >50% of the suite is simulated.
Results without the field (old snapshots/baselines) display as "Unverified". Summary:

| Config | Status | Notes |
|--------|--------|-------|
| js_* (all 8) | Real | Same kernels through each toolchain; `npm run build:js` |
| wasm_rust / wasm_cheerp | Real | Artifacts committed; rebuild with `npm run build:rust` / `build:cheerp` |
| js_wasm_std | Real | Cold start (compile + instantiate + one call) of the committed physics module |
| wasm_emcc / wasm64 | Real | Same source, one flag apart. wasm64 needs a Memory64 browser; simulated in Node |
| wasm_simd / threads / openmp / max | Real | Separate builds per flag set; all but simd need COOP/COEP isolation |
| wasm_javy / wasmfs | Hidden | No toolchain or workload yet; see `simulatedReason` in the registry |
| wasm_as (physics) | Partial | Base run is real; wasm-opt / AOT bars are derived ×1.3 / ×2.0 |
| webgl_compute / webgpu_compute | Real (web only) | Requires browser with WebGL2/WebGPU |
| webgpu_dispatch / webgpu_dispatch_wasm | Real (web only) | Same loop from JS and C++; rebuild with `npm run build:webgpu` |
| GPU (CLI) | Simulated | Node has no GPU context |

---

## Missing / Candidate Compilation Methods

Hidden until they have a real build:

| id | Toolchain | Needs |
|----|-----------|-------|
| `wasm_javy` | Javy/QuickJS | The Javy binary and a WASI shim for the browser |
| `wasmfs` | Emscripten `-sWASMFS` | A file I/O workload |

---

## Common Pitfalls

- **Editing generated files directly** — `backend/benchmarks/configs.generated.js` and `src/generated/benchmarkRegistry.js` are overwritten by `npm run config:generate`. Edit `shared/benchmark-registry.json` instead and regenerate.
- **WASM 404s in browser**: `wasmLoader.js` pre-checks file existence; if artifacts aren't built you'll get a silent fallback to simulation.
- **SharedArrayBuffer (for threads)**: `npm run web` starts CRA, which loads `src/setupProxy.js` to add `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Use a browser supporting WASM threads and SharedArrayBuffer in a secure context (localhost or HTTPS), and check `window.crossOriginIsolated` in DevTools. Dev Mode warns if isolation is unavailable; `wasm_threads`, `wasm_openmp`, and `wasm_max` fall back to simulated results when isolation or SharedArrayBuffer is unavailable, or loading fails. Real runs also require the built WASM artifacts.
- **Deployment**: CRA's dev middleware does not configure production hosting. Serve the same COOP/COEP headers on the deployed document and ensure cross-origin resources permit CORS or cross-origin embedding (CORP); `require-corp` can otherwise block them. An embedding page or restrictive Permissions Policy can also prevent isolation.
- **SharedArrayBuffer (for threads)**: requires COOP/COEP headers. `npm run web` sets `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` via `src/setupProxy.js` (auto-loaded by react-scripts; restart the dev server after changes). Dev mode shows a warning banner when `crossOriginIsolated` is false; threaded configs then fall back to simulation. Requires Chrome/Edge 92+, Firefox 79+, or Safari 15.2+. `require-corp` means cross-origin subresources (CDN fonts/scripts) must send CORP/CORS headers. Production hosting must set the same headers.
- **WebGPU availability**: only Chrome/Edge 113+. The app checks `navigator.gpu` and disables the GPU button if unavailable.
- **Snapshot diffing**: the baseline snapshot is keyed by config `id` + test `name` — adding/renaming configs will break existing comparisons.
