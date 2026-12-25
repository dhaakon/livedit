// The last step of `npm run build:site`, after Vite: writes the rendered page
// into index.html, asks for the headline's typefaces early, and puts the docs
// site at /docs/.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const { render } = await import(at('dist-server/server.js'));
const { html, look } = render();
const early = ['IBMPlexSans-Light-', 'IBMPlexSerif-LightItalic-', 'IBMPlexSans-Regular-']
  .map((name) => readdirSync(at('dist/assets')).find((f) => f.startsWith(name) && f.endsWith('.woff2')))
  .map((file) => {
    if (!file) throw new Error('A headline typeface is missing from the build.');
    return `<link rel="preload" href="./assets/${file}" as="font" type="font/woff2" crossorigin />`;
  });

const file = at('dist/index.html');
const page = readFileSync(file, 'utf8');
const style = Object.entries(look.vars).map(([k, v]) => `${k}:${v}`).join(';');
const done = page
  .replace('<html lang="en">', `<html lang="en" data-theme="${look.theme}" style="${style}">`)
  .replace('<!--page-->', () => html)
  .replace('</head>', () => `  ${early.join('\n    ')}\n  </head>`);
if (done.length < page.length + 2000 || !done.includes('data-theme=')) throw new Error('index.html was not filled in.');
writeFileSync(file, done);
rmSync(at('dist-server'), { recursive: true, force: true });

const docs = at('../docs/dist');
if (!existsSync(`${docs}/index.html`)) throw new Error('Build the docs first: npm run build:docs');
cpSync(docs, at('dist/docs'), { recursive: true });
console.log(`index.html ${(done.length / 1024).toFixed(0)} KB, docs copied to /docs/`);
