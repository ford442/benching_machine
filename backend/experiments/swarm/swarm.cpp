/*
 * The four swarm racks (wasm_simd, wasm_threads, wasm_openmp, wasm_max). Each is
 * a separate build of this file plus ../emcc_scalar/bench.c, see build.sh:
 *
 *   simd     -msimd128              one thread, auto-vectorised
 *   threads  -pthread               std::thread, spawned and joined every step
 *   openmp   -pthread -fopenmp      libomp, a persistent team
 *   max      -pthread -msimd128     std::thread and auto-vectorised
 */
#include <emscripten/bind.h>

#include "../emcc_scalar/boids.h"

#if defined(_OPENMP)
#include <omp.h>
#elif defined(__EMSCRIPTEN_PTHREADS__)
#include <thread>
#include <vector>
#endif

using namespace emscripten;

extern "C" {
int fibonacci(int n);
int count_primes(int limit);
double matrix_multiply(int size);
}

// The same for std::thread and OpenMP, so that the two can be compared.
static const int NUM_THREADS = 4;

static void init_boids(int count) { boids_init(count); }

static void step_chunk(float dt, int t) {
    const int chunk = boid_count / NUM_THREADS;
    boids_step(dt, t * chunk, t == NUM_THREADS - 1 ? boid_count : (t + 1) * chunk);
}

#if defined(_OPENMP)
static void update_boids_openmp(float dt) {
    #pragma omp parallel for schedule(static) num_threads(NUM_THREADS)
    for (int t = 0; t < NUM_THREADS; t++) step_chunk(dt, t);
}
#elif defined(__EMSCRIPTEN_PTHREADS__)
static void update_boids(float dt) {
    std::vector<std::thread> threads;
    threads.reserve(NUM_THREADS);
    for (int t = 0; t < NUM_THREADS; t++) threads.emplace_back(step_chunk, dt, t);
    for (auto& t : threads) t.join();
}
#else
static void update_boids(float dt) { boids_step(dt, 0, boid_count); }
#endif

EMSCRIPTEN_BINDINGS(swarm) {
    function("fibonacci", &fibonacci);
    function("count_primes", &count_primes);
    function("matrix_multiply", &matrix_multiply);
    function("init_boids", &init_boids);
#if defined(_OPENMP)
    function("update_boids_openmp", &update_boids_openmp);
#else
    function("update_boids", &update_boids);
#endif
}
