# AGENTS.md: The Swarm Architecture

## 1. The Core Concept
The "Swarm" represents a paradigm shift in browser-based computing. Instead of the traditional **Main Thread + Dumb Workers** model, we treat every WebAssembly thread as an **Autonomous Agent** with:
1.  **Exclusive Hardware Access**: Its own `wgpu::Device` and `wgpu::Queue`.
2.  **Private State**: Local memory for simulation/logic (no global locking).
3.  **Shared Communcation**: A "mailbox" system via `SharedArrayBuffer`.

## 2. Current Implementation (The PoC)
*See `backend/experiments/swarm`*

Currently, we have a "Spawning Phase" implemented:
- **Leader**: The Main Thread spawns $N$ pthreads.
- **Agents**: Each thread independently calls `wgpuInstanceRequestAdapter` -> `wgpuAdapterRequestDevice`.
- **Proof**: Logs confirm distinct Device pointers and successful async initialization in parallel.

## 3. The "Not-Yet-Implemented" Agent Capabilities

### A. The "Work Stealing" Pattern
**Goal**: Prevent the "slowest agent" problem where one complex frame holds up the visualizer.
- **Design**:
    - A global `std::atomic<int> work_queue_head` in Shared Memory.
    - Agents grab a batch of work (e.g., "Compute chunk 100-200") via `fetch_add`.
    - **Expansion**: Implement a Lock-Free Queue in C++ that both the Main Thread (Producer) and Agents (Consumers) can access.

### B. Inter-Agent Communication (The "Pheromones")
**Goal**: Allow agents to synchronize without blocking the Main Thread.
- **Design**:
    - Agents write status flags (Ready, Done, Error) to a specific offset in `SharedArrayBuffer`.
    - **Expansion**: Use `std::atomic::notify_all` (C++20) or futexes to wake up sleeping agents when new data arrives, rather than busy-waiting.

### C. The "Render Agent" vs. "Compute Agent"
**Goal**: Decoupling simulation from visualization.
- **Design**:
    - **Agents 1-3 (Compute)**: Run physics/AI, write positions to a Shared Buffer.
    - **Agent 4 (Render)**: The *only* agent that talks to the Canvas (via `OffscreenCanvas`). It reads the Shared Buffer and draws.
- **Expansion**: Modify `swarm.cpp` so that only Thread 0 requests a swap chain, while Threads 1-3 only request Compute capability.

## 4. Educational Benchmark: WebGPU Dispatch Overhead (JS vs WASM)
**Location**: `public/webgpu-benchmarks.js`, `public/gpu-benchmark-runner.js`, `src/components/BenchmarkRunner.js`

This benchmark asks what it costs to drive WebGPU from C++/WASM instead of from JavaScript. Both racks run the same loop: 5,000 frames, each writing a `time` uniform, encoding one compute pass (16 workgroups over a 1,024-float buffer) and submitting it. The shader is trivial, so API traffic dominates.

- **JS Rack (`webgpu_dispatch`)**: calls the browser API directly (`generativeShaderOverheadJS()` in `public/webgpu-benchmarks.js`).
- **WASM Rack (`webgpu_dispatch_wasm`)**: the same loop in C++, through Emscripten's `emdawnwebgpu` bindings (`backend/experiments/webgpu_wasm/main.cpp`, driven by `src/utils/webgpuWasmBenchLoader.js`).

Both report the same two tests, taken from one run after an untimed 100-frame warm-up:

- **Dispatch Overhead (FPS)**: until the GPU has finished everything.
- **Command Encoding Ops/Sec**: only the CPU-side encode + submit loop. This is where binding overhead shows.

Compare them in **Compiler Charts → WebGPU Dispatch: JS vs WASM**. Keep the two loops identical when editing either one.

### Build and test

The artifacts (`public/wasm/webgpu_bench.{js,wasm}`) are committed. After changing `main.cpp` or `build.sh`:

```bash
npm run build:webgpu
npm run build && node scripts/smoke-webgpu-dispatch.js   # needs playwright-core
```

CI rebuilds them with the pinned Emscripten, fails if the committed files differ, and runs both racks in Chrome on SwiftShader (software WebGPU).

Browser and toolchain requirements:

- Chrome or Edge 113+ (Windows, macOS, ChromeOS), Chrome 121+ on Android. Linux Chrome may need
  `--enable-unsafe-webgpu --enable-features=Vulkan`. Other browsers work if `navigator.gpu.requestAdapter()` succeeds,
  but only Chromium is tested. The page must be served from localhost or HTTPS.
- Emscripten 4.0.10+ to rebuild. The committed files use the version in `backend/experiments/webgpu_wasm/emsdk-version.txt`.

Known limitations:
- `-s USE_WEBGPU=1` was removed from Emscripten; `--use-port=emdawnwebgpu` replaces it with an incompatible `webgpu.h`. `webgpu_cpp.h` is not a stable API, so an Emscripten upgrade can require source changes.
- WebGPU callbacks arrive from the browser event loop. C++ cannot wait for one synchronously, so the module exposes start + poll functions instead of a blocking call (ASYNCIFY would add overhead to the thing being measured).
- Without WebGPU, or if loading or device creation fails (3 attempts, 5 s each), the rack falls back to registry-multiplier numbers tagged `simulated`, with the cause in `fallbackReason`.

**What it shows**: earlier versions of this document claimed the glue costs 3-5×. That came from simulated numbers. Measured on SwiftShader in headless Chrome 159, JS and C++ were within about 25% of each other, and the lead changed between runs. Measure on real hardware before drawing a conclusion. The simulated fallback still assumes a 4× gap, so never read a result from it.

## 5. Known Limitations & Research Areas
- **Browser Limits**: Chrome typically limits active WebGL/WebGPU contexts (often ~16). A Swarm > 16 agents may fail.
- **Driver Overhead**: Does creating 4 Queues actually give 4x command throughput, or does the OS serialize them? (See *Benchmark 1: Command Buffer Bloat*).

## Cursor Cloud specific instructions

The update script (`npm install`) already installs Node dependencies on startup. This is a Node.js + React (Create React App / `react-scripts`) project. Standard run commands live in `README.md`, `docs/QUICKSTART.md`, `CLAUDE.md`, and `package.json` scripts — refer to those rather than duplicating.

Services (all run from repo root):
- **CLI benchmark runner** — `npm run bench` (e.g. `node backend/cli.js run --cpu`). `run --config <id>[,<id>]` runs web racks by ID. Runs real Benchmark.js measurements; a full run takes tens of seconds.
- **Web UI** — `npm run web` (`react-scripts start`, port 3000). Set `BROWSER=none` when starting headless to avoid a browser-launch step.
- **Backend API** — `npm run serve` (`node backend/server.js`, port 4000). Endpoints: `GET /api/configurations`, `POST /api/run` with body `{ "configs": ["js_inline", ...] }`. Measures configs Node can run (child process per config) and tags the rest `simulated`.

Non-obvious caveats:
- **No standalone lint script and no committed ESLint config.** Linting runs through `react-scripts` (CRA's built-in `eslint-config-react-app`); ESLint errors/warnings surface in the `npm run web` / `npm run build` output. There is no `npm run lint`.
- **No committed lockfile** (`package-lock.json` is gitignored), so `npm install` resolves fresh each time.
- **`express` is not listed in `package.json`** but `backend/server.js` uses it; it currently resolves as a transitive dependency, so `npm run serve` works after `npm install`.
- **Tests**: `npm test` (frontend, jest) and `npm run test:backend` (CLI, API and real WASM runs, `node --test`).
- **UI smoke test**: "▶ Run Full Suite" takes about 20 s. The **"💾 Load CPU Baseline"** / **"💾 Load GPU Baseline"** buttons load recorded data without running anything; then toggle the **"COMPILER CHARTS"** view.
- **WASM build scripts** (`build:physics`, `build:omp`, `build:rust`, `build:cheerp`, etc.) require external toolchains (Emscripten, Rust/wasm-pack, WasmEdge, Cheerp) that are NOT installed by the update script. They are experimental/optional; prebuilt artifacts already exist under `public/benchmarks/` and `public/wasm/`, so the app runs without rebuilding them.
- **WebGPU is typically unavailable** in this headless environment; the app detects this and falls back to simulated numbers (WebGPU racks may show "OFFLINE").
