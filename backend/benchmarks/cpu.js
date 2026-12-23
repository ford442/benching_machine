const Benchmark = require('benchmark');
const { js } = require('./workloads/kernels');
const { getWorkload } = require('./workloads');

/**
 * CPU Benchmark Module
 * Benchmark.js timings of the shared CPU workloads (names and parameters come from
 * shared/benchmark-registry.json, so they match `run --config` and the web UI).
 */

class CPUBenchmark {
  constructor() {
    this.suite = new Benchmark.Suite('CPU');
    this.results = [];
  }

  /**
   * Run all CPU benchmarks
   */
  async run() {
    return new Promise((resolve) => {
      const fib = getWorkload('fibonacci');
      const prime = getWorkload('prime_check');
      const matrix = getWorkload('matrix_multiply');

      this.suite
        .add(fib.testName, () => {
          js.fibonacci(fib.params.n);
        })
        .add(prime.testName, () => {
          js.count_primes(prime.params.limit);
        })
        .add(matrix.testName, () => {
          js.matrix_multiply(matrix.params.size);
        })
        .on('cycle', (event) => {
          const benchmark = event.target;
          this.results.push({
            name: benchmark.name,
            opsPerSec: benchmark.hz,
            stats: {
              mean: benchmark.stats.mean,
              deviation: benchmark.stats.deviation,
              margin: benchmark.stats.rme
            }
          });
        })
        .on('complete', () => {
          resolve(this.results);
        })
        .run({ async: true });
    });
  }

  getResults() {
    return this.results;
  }
}

module.exports = CPUBenchmark;
