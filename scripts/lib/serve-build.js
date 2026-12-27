// Serves build/ the way the deployed site is hosted: under a sub-path, with the
// cross-origin isolation headers. A URL that is wrong on the real site (bundle
// relative, or rooted at "/") is a 404 here too.
const fs = require('fs');
const http = require('http');
const path = require('path');

const BUILD = path.resolve(__dirname, '..', '..', 'build');
const PREFIX = '/benching-machine/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png' };

async function serveBuild() {
  const missing = [];
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const relative = url.startsWith(PREFIX) ? url.slice(PREFIX.length) || 'index.html' : null;
    const file = relative && path.join(BUILD, path.normalize(relative));
    if (!file || !file.startsWith(BUILD + path.sep) || !fs.existsSync(file)) {
      if (!url.endsWith('/favicon.ico')) missing.push(url);
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    });
    if (req.method === 'HEAD') res.end();
    else fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}${PREFIX}`, missing, close: () => server.close() };
}

module.exports = { serveBuild };
