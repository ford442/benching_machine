// Browser equivalent: runWasmBenchmark() in src/utils/workloads.js.
const { measure } = require('./measure');

module.exports = {
  id: 'fibonacci',
  isSupported: (target) => typeof target.fibonacci === 'function',
  runInNode(target, workload, options) {
    const { n } = workload.params;
    if (Number(target.fibonacci(20)) !== 6765) throw new Error('fibonacci(20) returned a wrong result');
    return measure(workload, () => target.fibonacci(n), options);
  },
};
