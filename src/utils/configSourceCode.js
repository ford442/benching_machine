/**
 * Representative source-code snippets for each benchmark configuration.
 * Used by the User Bench playback page to show visitors what each
 * compiler / toolchain actually runs under the hood.
 */

export const configSourceCode = {
  js_inline: `// ── Inline Script (HTML) ──
function fibonacci(n) {
  return n < 2 ? n : fibonacci(n - 1) + fibonacci(n - 2);
}

for (let i = 0; i < 100000; i++) {
  fibonacci(35);
}`,

  js_external: `// ── External File (.js) ──
// math.js
function fibonacci(n) {
  return n < 2 ? n : fibonacci(n - 1) + fibonacci(n - 2);
}

module.exports = { fibonacci };`,

  js_wasm_std: `// ── JS + WASM (Vanilla Loading) ──
// Timed: one cold start of an already-fetched module
const module = await WebAssembly.compile(bytes);
const instance = await WebAssembly.instantiate(module, imports);
instance.exports.fibonacci(10);`,

  js_terser: `// ── Terser (Minified & Mangled) ──
// Input: standard JS
// Output: minified by Terser
function f(n){return n<2?n:f(n-1)+f(n-2)}for(let i=0;i<1e5;i++)f(35);`,

  js_closure: `// ── Google Closure Compiler (ADVANCED) ──
// Input: standard JS
// Output: aggressively optimized
function a(b){return 2>b?b:a(b-1)+a(b-2)}for(var c=0;1E5>c;c++)a(35);`,

  js_esbuild: `// ── esbuild (Go-based Bundler) ──
// Bundled & tree-shaken in milliseconds
import { fib } from './math.js';
for (let i = 0; i < 100000; i++) fib(35);`,

  js_swc: `// ── SWC (Rust-based Transpiler) ──
// Babel-compatible, written in Rust
const fib = (n) => n < 2 ? n : fib(n - 1) + fib(n - 2);
for (let i = 0; i < 100000; i++) fib(35);`,

  js_tsc: `// ── TypeScript (tsc → ES2020) ──
function fibonacci(n: number): number {
  return n < 2 ? n : fibonacci(n - 1) + fibonacci(n - 2);
}
for (let i = 0; i < 100000; i++) {
  fibonacci(35);
}`,

  js_bigint: `// ── JS BigInt (64-bit Integer Math) ──
function fib(n) {
  let a = 0n, b = 1n;
  for (let i = 0n; i < n; i++) {
    [a, b] = [b, a + b];
  }
  return a;
}
fib(1000n);`,

  wasm_rust: `// ── Rust → wasm-pack ──
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn fibonacci(n: u32) -> u32 {
    if n < 2 { n }
    else { fibonacci(n - 1) + fibonacci(n - 2) }
}`,

  wasm_cheerp: `// ── Cheerp (C++ → WASM) ──
#include <cheerp/client.h>

[[cheerp::jsexport]]
int fibonacci(int n) {
  if (n < 2) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}`,

  wasm_emcc: `// ── Emscripten (Pure C → WASM) ──
// emcc -O3 --no-entry -s STANDALONE_WASM=1
int fibonacci(int n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}`,

  wasm_as: `// ── AssemblyScript ──
export function fibonacci(n: i32): i32 {
  if (n < 2) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}`,

  wasm_simd: `// ── WASM + SIMD128 ──
// emcc -O3 -msimd128 — no intrinsics, the compiler vectorises this loop
for (int i = start; i < end; i++) {
  const float nx = x[i] + vx[i] * dt;
  x[i] = nx;
  vx[i] = ((nx < 0) | (nx > WIDTH)) ? -vx[i] : vx[i];
}`,

  wasm_threads: `// ── WASM + Pthreads ──
// emcc -O3 -pthread — 4 threads, spawned and joined every step
for (int t = 0; t < 4; t++) threads.emplace_back(step_chunk, dt, t);
for (auto& t : threads) t.join();`,

  wasm_openmp: `// ── WASM + OpenMP ──
// emcc -O3 -pthread -fopenmp -lomp — a persistent team of 4
#pragma omp parallel for schedule(static) num_threads(4)
for (int t = 0; t < 4; t++) step_chunk(dt, t);`,

  wasm_max: `// ── WASM Max (Threads + SIMD) ──
// emcc -O3 -pthread -msimd128
// The std::thread version of the step, each chunk auto-vectorised
for (int t = 0; t < 4; t++) threads.emplace_back(step_chunk, dt, t);
for (auto& t : threads) t.join();`,

  wasm64: `// ── WASM64 (64-bit Memory) ──
// The Emscripten (C) rack's source with one more flag:
// emcc -O3 -m64 -s STANDALONE_WASM=1
double *c = malloc(cells * sizeof *c);  // 64-bit pointers`,

  webgl_compute: `// ── WebGL Compute (Fragment Shader GPGPU) ──
#version 300 es
precision highp float;

uniform sampler2D u_input;
out vec4 fragColor;

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  // General-Purpose GPU via framebuffer ping-pong
  fragColor = texelFetch(u_input, coord, 0) * 2.0;
}`,

  webgpu_compute: `// ── WebGPU Compute Shader (WGSL) ──
@compute @workgroup_size(64)
fn main(
  @builtin(global_invocation_id) gid: vec3<u32>
) {
  let idx = gid.x;
  let a = buffer_a[idx];
  let b = buffer_b[idx];
  buffer_c[idx] = a * b;
}`,
};
