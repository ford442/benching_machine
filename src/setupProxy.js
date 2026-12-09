// Picked up automatically by react-scripts' dev server (CRA). Adds the headers
// required for cross-origin isolation so SharedArrayBuffer (threaded WASM) works.
module.exports = function setupProxy(app) {
  app.use((req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    next();
  });
};
