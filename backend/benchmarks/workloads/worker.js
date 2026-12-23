// Child process that measures one config and sends the result to its parent.
// A process per config keeps JIT state, Emscripten globals and thread pools from
// one config out of the next one's numbers, and keeps the API server responsive.

const { configurations } = require('../configs.generated');
const { loadTarget } = require('./targets');
const { runWorkloads } = require('./index');

async function main() {
  const config = configurations.find((c) => c.id === process.argv[2]);
  return runWorkloads(config, await loadTarget(config));
}

main().then(
  (result) => process.send(result, () => process.exit(0)),
  (error) => process.send({ error: error.message }, () => process.exit(1))
);
