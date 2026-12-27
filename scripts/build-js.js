#!/usr/bin/env node
// Builds the JavaScript racks: the kernels in backend/benchmarks/workloads/kernels.js
// run through each toolchain into public/benchmarks/js/<config id>.js. Each output
// is a classic script that leaves its entry points on globalThis.__benchKernels.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const swc = require('@swc/core');
const terser = require('terser');
const ts = require('typescript');
const ClosureCompiler = require('google-closure-compiler').compiler;

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'benchmarks', 'js');
const KERNELS = path.join(ROOT, 'backend', 'benchmarks', 'workloads', 'kernels.js');

// Quoted property names survive minifiers that rename properties.
const exportsOf = (pick) => `globalThis['__benchKernels'] = {
  'fibonacci': ${pick('fibonacci')},
  'count_primes': ${pick('count_primes')},
  'matrix_multiply': ${pick('matrix_multiply')},
};`;

function source(pick) {
  const body = fs.readFileSync(KERNELS, 'utf8').replace(/^module\.exports.*$/m, '');
  return `(function () {\n${body}\n${exportsOf(pick)}\n})();\n`;
}

async function closure(code) {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bench-closure-'));
  const input = path.join(dir, 'kernels.js');
  const output = path.join(dir, 'out.js');
  fs.writeFileSync(input, code);
  try {
    await new Promise((resolve, reject) => {
      new ClosureCompiler({
        js: input,
        js_output_file: output,
        compilation_level: 'ADVANCED',
        language_out: 'ECMASCRIPT_2020',
        warning_level: 'QUIET',
      }).run((code_, stdout, stderr) => (code_ === 0 ? resolve() : reject(new Error(`closure: ${stderr}`))));
    });
    return fs.readFileSync(output, 'utf8');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const plain = source((name) => name);

const builds = {
  js_inline: () => plain,
  js_external: () => plain,
  js_bigint: () => source((name) => `js_bigint.${name}`),
  js_terser: async () => (await terser.minify(plain, { compress: true, mangle: true })).code,
  js_closure: () => closure(plain),
  js_esbuild: async () => (await esbuild.build({
    stdin: { contents: plain, loader: 'js' }, bundle: true, minify: true, format: 'iife', write: false,
  })).outputFiles[0].text,
  js_swc: async () => (await swc.minify(plain, { compress: true, mangle: true })).code,
  js_tsc: () => ts.transpileModule(plain, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText,
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [id, build] of Object.entries(builds)) {
    const code = await build();
    fs.writeFileSync(path.join(OUT, `${id}.js`), `${code.trimEnd()}\n`);
    console.log(`built  public/benchmarks/js/${id}.js  (${Buffer.byteLength(code)} bytes)`);
  }
}

main().catch((e) => { console.error(`build:js failed: ${e.message}`); process.exit(1); });
