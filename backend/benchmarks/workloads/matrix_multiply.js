// Browser equivalent: runWasmBenchmark() in src/utils/workloads.js.
const { measure } = require('./measure');

// Inputs are all 1s and all 2s, so every cell is 2 * size. Targets return either
// the flat product or (Rust) the sum of its cells. A target returning nothing is
// rejected: its compiler may have removed the multiplication as dead code.
function isCorrect(result, size) {
  if (typeof result === 'number') return result === 2 * size ** 3;
  return !!result && result.length === size * size && Number(result[0]) === 2 * size;
}

module.exports = {
  id: 'matrix_multiply',
  isSupported: (target) => typeof target.matrix_multiply === 'function',
  runInNode(target, workload, options) {
    const { size } = workload.params;
    if (!isCorrect(target.matrix_multiply(size), size)) throw new Error('matrix_multiply returned a wrong or empty result');
    // AssemblyScript's minimal runtime never collects by itself.
    const collect = typeof target.__collect === 'function' ? () => target.__collect() : () => {};
    return measure(workload, () => { target.matrix_multiply(size); collect(); }, options);
  },
};
