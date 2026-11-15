#!/usr/bin/env node
// Renders the film to a 1080p H.264 MP4, frame by frame.
//
// The film is a deterministic @dhaakon/motion composition, so this does not
// record a screen in real time: it asks the Transport for frame 0, 1, 2 … and
// screenshots each one in headless Chrome, then hands the PNGs to GStreamer.
// `npm run render:film` builds the film page first (vite build --mode film).
// Needs Chrome and gst-launch-1.0 (x264). Writes renders/livedit-film.mp4.
//   CHROME_PATH   Chrome/Chromium binary (default: google-chrome)
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist-film');
const FRAMES = join(ROOT, '.film-frames');
const OUT = join(ROOT, 'renders', 'livedit-film.mp4');
const POSTER = join(ROOT, 'renders', 'livedit-film.png');
if (!existsSync(join(DIST, 'film.html'))) throw new Error('Build the film page first: npm run build:film -w @live-edits/example');

// A static server for dist-film/ (the film page loads its fonts and script from it).
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.mp4': 'video/mp4' };
const server = createServer((req, res) => {
  const file = resolve(DIST, '.' + new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(DIST + sep) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

// Headless Chrome, driven over the DevTools protocol.
const debugPort = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME_PATH ?? 'google-chrome', [
  '--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'film-'))}`,
  '--no-first-run', '--hide-scrollbars', '--window-size=1920,1080', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let page;
for (let i = 0; i < 60 && !page; i++) {
  try {
    page = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find((t) => t.type === 'page');
  } catch {
    await sleep(200);
  }
}
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((done) => (socket.onopen = done));
let nextId = 0;
const waiting = new Map();
socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  waiting.get(message.id)?.(message);
  waiting.delete(message.id);
};
const send = (method, params = {}) => new Promise((done) => { waiting.set(++nextId, done); socket.send(JSON.stringify({ id: nextId, method, params })); });
const evaluate = async (expression) => {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply.result.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? 'evaluate failed');
  return reply.result.result.value;
};

try {
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${origin}/film.html?export` });
  for (let i = 0; i < 100 && !(await evaluate('Boolean(window.__film)')); i++) await sleep(100);
  await evaluate('document.fonts.ready.then(() => true)');
  const { frames, fps } = await evaluate('({ frames: window.__film.frames, fps: window.__film.fps })');

  rmSync(FRAMES, { recursive: true, force: true });
  mkdirSync(FRAMES, { recursive: true });
  mkdirSync(join(ROOT, 'renders'), { recursive: true });
  for (let frame = 0; frame < frames; frame++) {
    await evaluate(`window.__film.seek(${frame})`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const png = Buffer.from(shot.result.data, 'base64');
    writeFileSync(join(FRAMES, `frame-${String(frame).padStart(4, '0')}.png`), png);
    if (frame === Math.round(frames * 0.76)) writeFileSync(POSTER, png); // the before/after wipe
    if (frame % 48 === 0) process.stdout.write(`\rframe ${frame}/${frames}`);
  }
  process.stdout.write(`\r${frames} frames captured\n`);

  const encode = spawnSync('gst-launch-1.0', [
    '-q', '-e', 'multifilesrc', `location=${join(FRAMES, 'frame-%04d.png')}`, 'index=0', `caps=image/png,framerate=${fps}/1`,
    '!', 'pngdec', '!', 'videoconvert', '!', 'video/x-raw,format=I420',
    '!', 'x264enc', 'pass=quant', 'quantizer=18', 'speed-preset=slow', `key-int-max=${fps * 2}`,
    '!', 'video/x-h264,profile=high', '!', 'mp4mux', 'faststart=true', '!', 'filesink', `location=${OUT}`,
  ], { stdio: 'inherit' });
  if (encode.status !== 0) throw new Error('GStreamer could not encode the film (is x264enc installed?)');
  rmSync(FRAMES, { recursive: true, force: true });
  console.log(`wrote ${OUT}`);
} finally {
  socket.close();
  chrome.kill();
  server.close();
}
