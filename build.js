'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');

async function build() {
  await fs.mkdir(out, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(root, 'src', 'main.jsx')],
    jsx: 'automatic',
    bundle: true,
    minify: true,
    target: ['es2022'],
    outfile: path.join(out, 'app.js'),
    define: { 'process.env.NODE_ENV': '"production"' }
  });
  execFileSync(process.execPath, [require.resolve('tailwindcss/lib/cli.js'), '--minify',
    '--output', path.join(out, 'tailwind.css')], { cwd: root, stdio: 'inherit' });
}

build().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
