const express = require('express');
const cors = require('cors');
const { configurations, findUnknown, runConfigsSequential } = require('./benchmarks/configs');
const { workloads } = require('./benchmarks/workloads');

const app = express();
app.use(cors());
app.use(express.json());

// GET /api/configurations -> list available configurations and workloads
app.get('/api/configurations', (req, res) => {
  res.json({ configurations, workloads });
});

// Runs are queued: two requests measuring at once would distort each other.
let queue = Promise.resolve();
function enqueue(job) {
  const run = queue.then(job);
  queue = run.catch(() => {});
  return run;
}

// POST /api/run -> { configs: ['js_inline', 'wasm_rust', ...] }
// Runs the requested configs sequentially and returns results. Configs Node can
// execute are measured; the rest are simulated and tagged (executionMode).
app.post('/api/run', async (req, res) => {
  const { configs } = req.body || {};
  if (!configs || !Array.isArray(configs) || configs.length === 0) {
    return res.status(400).json({ error: 'Please provide configs: ["id1","id2"]' });
  }
  const unknown = findUnknown(configs);
  if (unknown.length) {
    return res.status(400).json({ error: `Unknown config id: ${unknown.join(', ')}` });
  }

  try {
    const results = await enqueue(() => runConfigsSequential(configs));
    res.json(results);
  } catch (err) {
    console.error('Error running configs:', err);
    res.status(500).json({ error: err.message || 'internal' });
  }
});

if (require.main === module) {
  const PORT = process.env.BENCH_SERVER_PORT || 4000;
  app.listen(PORT, () => {
    console.log(`Bench server listening on port ${PORT}`);
  });
}

module.exports = app;
