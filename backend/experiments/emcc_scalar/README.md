# Scalar Emscripten baseline (`wasm_emcc`)

Plain C compiled with `emcc -O3`: no threads, SIMD or OpenMP. It is the reference
point for the C/C++ feature configs (`wasm_simd`, `wasm_threads`, `wasm_openmp`,
`wasm_max`).

```bash
npm run build:emcc   # → public/benchmarks/emcc/emcc_benchmark.wasm
```

The output is a standalone module with no imports and no JS glue. It exports
`fibonacci(n)`, `count_primes(limit)` and `matrix_multiply(size)` (returns the
sum of the product's cells). The artifact is small and committed; rebuild and
commit it after changing `bench.c`.
