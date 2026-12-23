// Browser equivalent: runWasmBenchmark() in src/utils/workloads.js. No WASM
// artifact exports count_primes yet, so only the JS targets run this for real.
const { measure } = require('./measure');

module.exports = {
  id: 'prime_check',
  isSupported: (target) => typeof target.count_primes === 'function',
  runInNode(target, workload, options) {
    const { limit } = workload.params;
    if (Number(target.count_primes(10000)) !== 1229) throw new Error('count_primes(10000) returned a wrong result');
    return measure(workload, () => target.count_primes(limit), options);
  },
};
