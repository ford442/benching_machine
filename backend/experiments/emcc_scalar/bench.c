/*
 * C kernels for the Emscripten racks. On its own this is the scalar baseline
 * (wasm_emcc) and, with -sMEMORY64=1, the wasm64 rack. ../swarm/build.sh
 * compiles the same file with each swarm rack's flags.
 * Same algorithms as backend/benchmarks/workloads/kernels.js.
 */
#include <stdlib.h>

int fibonacci(int n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

static int is_prime(int num) {
  if (num <= 1) return 0;
  if (num <= 3) return 1;
  if (num % 2 == 0 || num % 3 == 0) return 0;
  for (int i = 5; i * i <= num; i += 6) {
    if (num % i == 0 || num % (i + 2) == 0) return 0;
  }
  return 1;
}

int count_primes(int limit) {
  int count = 0;
  for (int i = 0; i < limit; i++) count += is_prime(i);
  return count;
}

/*
 * Returns the sum of the product's cells (-1 if out of memory): with no result
 * the optimiser could drop the multiplication, and callers could not check it.
 */
double matrix_multiply(int size) {
  const size_t cells = (size_t)size * size;
  double *a = malloc(cells * sizeof *a);
  double *b = malloc(cells * sizeof *b);
  double *c = malloc(cells * sizeof *c);
  double total = -1.0;
  if (a && b && c) {
    for (size_t i = 0; i < cells; i++) {
      a[i] = 1.0;
      b[i] = 2.0;
    }
    for (int i = 0; i < size; i++) {
      for (int j = 0; j < size; j++) {
        double sum = 0.0;
        for (int k = 0; k < size; k++) sum += a[i * size + k] * b[k * size + j];
        c[i * size + j] = sum;
      }
    }
    total = 0.0;
    for (size_t i = 0; i < cells; i++) total += c[i];
  }
  free(a);
  free(b);
  free(c);
  return total;
}

/* The swarm modules define their own (threaded) init_boids/update_boids. */
#ifndef BENCH_KERNELS_ONLY
#include "boids.h"

void init_boids(int count) { boids_init(count); }
void update_boids(float dt) { boids_step(dt, 0, boid_count); }
#endif
