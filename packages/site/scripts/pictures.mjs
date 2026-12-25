#!/usr/bin/env node
// Takes this page's pictures of itself from dist/: the five versions for the
// edit bar's History (public/demo/thumbs) and the one that is shown when the
// address is shared (public/share.png). Run it after changing how the top of
// the page looks, then build again.
//   npm run build:site && npm run pictures -w @live-edits/site && npm run build:site
//   CHROME_PATH   Chrome/Chromium binary (default: google-chrome)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const THUMBS = join(ROOT, 'public', 'demo', 'thumbs');
if (!existsSync(join(DIST, 'index.html'))) throw new Error('Build the site first: npm run build:site');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  const file = resolve(DIST, `.${path.endsWith('/') ? `${path}index.html` : path}`);
  if (!file.startsWith(DIST + sep) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const profile = mkdtempSync(join(tmpdir(), 'livedit-pictures-'));
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME_PATH ?? 'google-chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--password-store=basic', '--no-first-run', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });
let page;
for (let i = 0; i < 60 && !page; i++) {
  page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((all) => all.find((t) => t.type === 'page')).catch(() => null);
  if (!page) await sleep(200);
}
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((done) => (socket.onopen = done));
let next = 0;
const waiting = new Map();
socket.onmessage = ({ data }) => {
  const { id, result, error } = JSON.parse(data);
  waiting.get(id)?.(error ? Promise.reject(new Error(error.message)) : result);
  waiting.delete(id);
};
const send = (method, params = {}) => new Promise((done) => {
  waiting.set(++next, done);
  socket.send(JSON.stringify({ id: next, method, params }));
});
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

/** Open the finished page at a size, with nothing moving. */
async function open(width, height, css) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  for (let i = 0; i < 100 && !(await run(`Boolean(document.getElementById('live-edits-root')?.shadowRoot?.querySelector('.le-bar'))`)); i++) await sleep(100);
  await run(`document.fonts.ready.then(() => { document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} })); })`);
  await sleep(400);
}
async function take(file, params) {
  const { data } = await send('Page.captureScreenshot', params);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(file.slice(ROOT.length + 1));
}

try {
  mkdirSync(THUMBS, { recursive: true });
  // The bar shows these at 112 × 70.
  await open(1120, 700, '#live-edits-root, .marks { display: none }');
  const tags = await run(`[...document.querySelectorAll('.log__tag')].map((t) => t.textContent)`);
  for (const [i, tag] of tags.entries()) {
    await run(`document.querySelectorAll('.log li button')[${i}].click()`);
    await sleep(500);
    await take(join(THUMBS, `${tag}.webp`), { format: 'webp', quality: 80, clip: { x: 0, y: 0, width: 1120, height: 700, scale: 0.3 } });
  }
  // Only the headline and the bar: it is mostly seen very small.
  await open(1200, 630, '.hero__in { display: none } .headline { --fs: 17.6vw } .hero { padding-top: 0; min-height: 100vh }');
  await take(join(ROOT, 'public', 'share.png'), { format: 'png' });
} finally {
  chrome.kill();
  server.close();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
process.exit(0);
