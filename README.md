# 🚀 Benching Machine

A comprehensive benchmarking tool for comparing performance across JavaScript, Rust, and WebAssembly (WASM). Features an immersive visualization resembling a "long hallway of rack computers" where each rack displays live benchmark bars and test results.

## ✨ Features

- **Modular Benchmarks**: CPU, Memory, Compilation, and GPU benchmarks
- **GPU Acceleration**: WebGL and WebGPU compute shader benchmarks
- **Multiple Technologies**: JavaScript (with Rust and WASM stubs for future expansion)
- **CLI Runner**: Command-line interface for running benchmarks
- **Interactive Web UI**: React-based visualization with animated server rack hallway
- **Real-time Results**: Live benchmark bars with operations per second metrics
- **2D/Perspective Views**: Toggle between visualization modes (3D ready for future expansion)

## 📋 Prerequisites

- Node.js (v14 or higher)
- npm or yarn

## 🚀 Quick Start

### Installation

```bash
# Install dependencies
npm install
```

### Running Benchmarks

#### CLI Mode

```bash
# Run all benchmarks
npm run bench

# Or use the start script
npm start

# Run specific benchmark categories
node backend/cli.js run --cpu          # CPU benchmarks only
node backend/cli.js run --memory       # Memory benchmarks only
node backend/cli.js run --compilation  # Compilation benchmarks only
node backend/cli.js run --gpu          # GPU benchmarks (CPU implementations)

# Run web UI racks by config ID (same workloads and test names)
node backend/cli.js run --config wasm_as,js_inline
node backend/cli.js run --config wasm_as,js_inline --output results.json

# Save results to file
node backend/cli.js run --output results.json

# List available benchmarks
node backend/cli.js list
```

#### Web UI Mode

```bash
# Start the web visualization
npm run web
```

Then open your browser to `http://localhost:3000` to see the interactive hallway visualization.

## 📊 Benchmark Categories

### CPU Benchmarks
- **Fibonacci (Base)**: Recursive fibonacci(20) calculation testing CPU-intensive operations
- **Prime Check**: Tests 10,000 numbers for primality
- **Matrix Multiply (64x64)**: float64 matrix multiplication

### Memory Benchmarks
- **Array Operations**: 10k element array manipulation
- **Object Creation**: Create 1k objects with properties
- **String Concatenation**: 1k string operations
- **Typed Array Operations**: 10k element typed array processing

### Compilation Benchmarks
- **Regular Function**: 10k function calls baseline
- **Arrow vs Regular**: Compare function types
- **Dynamic Function Creation**: Runtime function generation
- **WASM Compilation**: Simulated WebAssembly compilation

### GPU Benchmarks
- **Matrix Multiplication**: 256x256 matrix multiply (WebGL/WebGPU/CPU)
- **Particle Simulation**: 10,000 particle physics simulation
- **Image Processing**: 512x512 convolution filter (edge detection)
- **Ray Marching**: 256x256 sphere ray marching (50 steps)

**Note**: GPU benchmarks use hardware-accelerated WebGL/WebGPU in the browser, and CPU implementations in CLI mode for baseline comparison.

## 🎨 Visualization

The web UI features an immersive "hallway of rack computers" visualization:

- **2D View**: Flat view of server racks showing benchmark results
- **Perspective View**: Depth-based perspective for immersive experience
- **Live Updates**: Real-time animated bars showing operations per second
- **Color-coded Results**: Performance metrics with gradient animations
- **Blinking LEDs**: Visual indicators for active benchmarks
- **GPU Racks**: Dedicated visualization for WebGL and WebGPU compute benchmarks

### GPU Benchmark Button

The web UI includes a dedicated "🎮 GPU Benchmarks" button that:
- Runs only WebGL and WebGPU benchmarks
- Displays GPU support status (WebGL/WebGPU availability)
- Shows real-time performance comparisons
- Highlights massive performance gains for parallel workloads

### Future 3D Expansion

The current implementation uses 2D Canvas with notes for 3D expansion:
- Placeholder for Three.js/WebGL integration
- Camera navigation controls
- Interactive rack exploration
- Detailed per-server views

## 📁 Project Structure

```
benching_machine/
├── backend/                    # CLI and benchmark logic
│   ├── benchmarks/
│   │   ├── cpu.js              # CPU benchmark module
│   │   ├── memory.js           # Memory benchmark module
│   │   ├── compilation.js      # Compilation benchmark module
│   │   ├── gpu.js              # GPU benchmark module (CPU implementations)
│   │   ├── configs.js          # Configuration-based benchmarks
│   │   ├── index.js            # Benchmark exports
│   │   ├── rust/              # Rust benchmarks (stub)
│   │   │   └── README.md      # Rust setup instructions
│   │   └── wasm/              # WebAssembly benchmarks (stub)
│   │       └── README.md      # WASM setup instructions
│   ├── utils/
│   │   └── formatter.js        # Result formatting utilities
│   ├── cli.js                  # CLI runner
│   └── server.js               # Benchmark API server
├── src/                        # React app source
│   ├── index.js                # React entry point
│   ├── App.js                  # Main React component
│   └── components/
│       ├── Header.js           # Header component
│       ├── BenchmarkRunner.js  # Benchmark controls
│       └── HallwayVisualization.js  # Canvas visualization
├── public/
│   ├── index.html              # HTML entry point
│   ├── webgl-benchmarks.js     # WebGL GPU benchmarks
│   ├── webgpu-benchmarks.js    # WebGPU compute benchmarks
│   └── gpu-benchmark-runner.js # GPU benchmark coordinator
├── package.json
└── README.md
```

## 🔧 Technology Stack

- **Frontend**: React 18, Canvas API for visualization
- **Backend/CLI**: Node.js, Commander.js for CLI
- **Benchmarking**: Benchmark.js
- **Styling**: CSS3 with modern effects (backdrop-filter, gradients)
- **Future**: Three.js/WebGL for 3D visualization

## 🎮 GPU Benchmarks

The benchmarking suite now includes comprehensive GPU acceleration tests comparing WebGL, WebGPU, and CPU implementations.

### Supported GPU APIs

- **WebGL 2.0**: Fragment shader-based compute for matrix operations, particle simulations, and image processing
- **WebGPU**: Modern compute shader API using WGSL for massive parallelism

### GPU Benchmark Tasks

1. **Matrix Multiplication** (256×256)
   - WebGL: Texture-based computation
   - WebGPU: Compute shader with workgroups
   - CPU: Baseline triple-nested loop

2. **Particle Simulation** (10,000 particles, 10 steps)
   - WebGL: Point sprite rendering with shader physics
   - WebGPU: Compute shader particle updates
   - CPU: Sequential particle physics

3. **Image Processing** (512×512 Sobel edge detection)
   - WebGL: Fragment shader convolution
   - WebGPU: Compute shader 2D processing
   - CPU: Nested loop convolution

4. **Ray Marching** (256×256, 50 steps)
   - WebGL: Fragment shader ray marching
   - WebGPU: Compute shader distance fields
   - CPU: Per-pixel ray marching

### Browser Requirements

- **WebGL**: Supported in all modern browsers (Chrome, Firefox, Safari, Edge)
- **WebGPU**: Chrome 113+, Edge 113+ (experimental in Firefox/Safari)

The web UI automatically detects GPU support and displays availability status.

### Performance Characteristics

- **GPU excels at**: Parallel operations (matrix multiply, particles, image filters)
- **CPU excels at**: Branching logic, recursion, small datasets
- **Expected speedups**: 10-100x for GPU-friendly workloads

## 🦀 Rust Integration (Future)

The project includes stubs for Rust benchmarks. To implement:

1. Follow instructions in `src/benchmarks/rust/README.md`
2. Install Rust and wasm-pack
3. Create Rust implementations of benchmarks
4. Compile to WebAssembly
5. Integrate with JavaScript runner

## 🌐 WebAssembly Integration (Future)

WASM benchmarks can be added by:

1. See `src/benchmarks/wasm/README.md` for detailed instructions
2. Create WASM modules from C/C++, Rust, or AssemblyScript
3. Add loading utilities in the benchmark runner
4. Compare performance with JavaScript implementations

Note: This repository includes an AssemblyScript physics example at `backend/experiments/physics`. You can build it (if you have the tools installed) with:

```bash
npm run build:physics
```

## 📈 Output Format

Benchmark results include:

```json
{
  "timestamp": "2024-01-08T12:00:00.000Z",
  "benchmarks": {
    "cpu": [
      {
        "name": "Fibonacci (Base)",
        "opsPerSec": 125000,
        "stats": {
          "mean": 0.000008,
          "deviation": 0.0000002,
          "margin": 2.5
        }
      }
    ]
  }
}
```

With `--config`, the output has the web UI's shape instead: `{ timestamp, configurations: [{ id, executionMode, tests, ... }] }`.

## Bench API (server)

This repository includes a small bench API you can run locally to execute configuration-based benchmarks and return results as JSON. Configurations Node can execute are measured for real, each in its own process; the rest (GPU, missing artifacts) are simulated and tagged with `executionMode` and `fallbackReason`. See `BENCHMARKS_STATUS.md` for which is which. Requests are queued so that runs do not distort each other.

- Start the server:

```bash
npm run serve
```

- Endpoints:
  - GET /api/configurations — returns available configurations and workloads
  - POST /api/run — JSON body { configs: ["id1","id2"] } — runs configurations sequentially and returns results (400 for unknown IDs)

To have the front-end call the server when running locally, set environment variables (create a .env):

```
REACT_APP_USE_BACKEND=true
REACT_APP_BENCH_API=http://localhost:4000
```

This makes `BenchmarkRunner` POST to the bench API for every configuration Node can run. GPU and simulated configurations stay in the browser, and a failed API call falls back to the browser.

## 🤝 Contributing

Contributions welcome! Areas for expansion:

- Additional benchmark implementations
- Rust/WASM integration
- 3D visualization with Three.js
- Performance comparison tools
- More comprehensive test suites

## 📄 License

MIT

## 🎯 Roadmap

- [x] Basic JavaScript benchmarks
- [x] CLI runner
- [x] React web UI
- [x] 2D/Perspective canvas visualization
- [x] GPU benchmarks (WebGL/WebGPU)
- [x] Browser GPU support detection
- [x] Performance comparison (CPU vs GPU)
- [ ] Rust benchmark implementations
- [ ] WebAssembly module integration
- [ ] Full 3D hallway with Three.js
- [ ] Real-time streaming results
- [ ] Historical benchmark tracking
- [ ] Comparison dashboard
