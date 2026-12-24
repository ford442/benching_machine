# WebGPU WASM Dispatch Benchmark

C++ side of the WebGPU dispatch-overhead comparison (`webgpu_dispatch_wasm`). It runs the same loop as
`generativeShaderOverheadJS()` in `public/webgpu-benchmarks.js`, through Emscripten's `emdawnwebgpu` bindings.
See section 4 of `AGENTS.md` for what is measured, and for the known limitations.

## Build

Install the Emscripten version in `emsdk-version.txt` and activate it, then from the repo root:

```bash
npm run build:webgpu
```

This writes `public/wasm/webgpu_bench.js` and `public/wasm/webgpu_bench.wasm`. Commit both: CI rebuilds them with the
same version and fails if they differ. The first build downloads the `emdawnwebgpu` port. Set `OPT_LEVEL=-O0` to debug;
never commit or time such a build.

Browser and toolchain requirements:

- Chrome or Edge 113+ (Windows, macOS, ChromeOS), Chrome 121+ on Android. Linux Chrome may need
  `--enable-unsafe-webgpu --enable-features=Vulkan`. Other browsers work if `navigator.gpu.requestAdapter()` succeeds,
  but only Chromium is tested. The page must be served from localhost or HTTPS.
- Emscripten 4.0.10+ to rebuild. The committed files use the version in `backend/experiments/webgpu_wasm/emsdk-version.txt`.

## Exports

Everything asynchronous is started, then polled. `src/utils/webgpuWasmBenchLoader.js` is the reference caller.

| Function | Purpose |
|----------|---------|
| `initializeWebGPUDevice()` | Request a device. Call again to retry; a ready device is kept |
| `isWebGPUDeviceReady()` / `hasWebGPUDeviceFailed()` | Poll the request |
| `getLastWebGPUError()` | Message of the last failure |
| `startGenerativeShaderOverhead(frames)` | Start a run; returns 1 if started |
| `getRunState()` | 1 warming up, 2 measuring, 3 done, -1 failed |
| `getEncodeMs()` / `getTotalMs()` | CPU encode + submit time / the same plus the GPU wait |
