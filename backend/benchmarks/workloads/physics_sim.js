// Browser equivalent: runWasmBenchmark() in src/utils/workloads.js.
const { measure } = require('./measure');

const stepFn = (target) => target.update_boids_openmp || target.update_boids;

module.exports = {
  id: 'physics_sim',
  isSupported: (target) => typeof stepFn(target) === 'function',
  runInNode(target, workload, options) {
    const { count, dt } = workload.params;
    const step = stepFn(target);
    if (target.init_boids) target.init_boids(count);
    return measure(workload, () => step.call(target, dt), options);
  },
};
