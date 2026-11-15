// The brush lab (npm run dev:ink): the real drawing surface on a long dummy
// page, with the feel exposed as sliders and the latency as numbers. Nothing
// here ships in bar.js.
import { record, replay } from '@dhaakon/motion/gesture';
import { createInkSurface } from '../src/ink/surface.js';
import { captureSketch } from '../src/ink/capture.js';

const $ = (sel) => document.querySelector(sel);
const host = document.createElement('div');
host.id = 'lab-ink';
document.body.appendChild(host);
const root = host.attachShadow({ mode: 'open' });

let changes = 0;
const surface = createInkSurface({ root, host, onChange: () => (changes += 1) });
surface.setActive(true);
window.__ink = surface;

const feelTool = () => (surface.tool === 'highlighter' ? 'highlighter' : 'pen');

function showFeel() {
  const preset = surface.options.presets[feelTool()];
  $('#feel-tool').textContent = feelTool();
  for (const key of ['thinning', 'smoothing', 'streamline']) {
    const input = $(`#${key}`);
    input.value = preset[key];
    input.nextElementSibling.value = Number(preset[key]).toFixed(2);
  }
  $('#presets').value = JSON.stringify(surface.options.presets, null, 2);
}

for (const radio of document.querySelectorAll('input[name=tool]')) {
  radio.addEventListener('change', () => {
    surface.setTool(radio.value);
    showFeel();
  });
}
$('#color').addEventListener('change', (e) => surface.setColor(Number(e.target.value)));
$('#size').addEventListener('change', (e) => surface.setSize(Number(e.target.value)));
$('#on').addEventListener('change', (e) => surface.setActive(e.target.checked));
$('#predict').addEventListener('change', (e) => surface.setOption('predict', e.target.checked));
$('#raw').addEventListener('change', (e) => surface.setOption('raw', e.target.checked));
$('#desync').addEventListener('change', (e) => surface.setOption('desynchronized', e.target.checked));
for (const key of ['thinning', 'smoothing', 'streamline']) {
  $(`#${key}`).addEventListener('input', (e) => {
    surface.options.presets[feelTool()][key] = Number(e.target.value);
    showFeel();
  });
}
$('#undo').addEventListener('click', () => surface.undo());
$('#redo').addEventListener('click', () => surface.redo());
$('#clear').addEventListener('click', () => surface.clear());
$('#min').addEventListener('click', () => $('#panel').classList.toggle('min'));
$('#copy').addEventListener('click', async () => {
  const text = `export const PRESETS = ${JSON.stringify(surface.options.presets, null, 2).replace(/"(\w+)":/g, '$1:')};`;
  $('#presets').value = text;
  try {
    await navigator.clipboard.writeText(text);
    $('#copy').textContent = 'Copied';
  } catch {
    $('#presets').select();
  }
});

// Record one stroke as it was drawn, then replay it while changing the feel.
let recorder = null;
let recording = null;
$('#rec').addEventListener('click', () => {
  if (recorder) {
    recording = recorder.stop();
    recorder = null;
    $('#rec').textContent = 'Record a stroke';
    $('#replay').disabled = !recording.samples.length;
  } else {
    recorder = record(surface.surface);
    $('#rec').textContent = 'Stop recording';
  }
});
$('#replay').addEventListener('click', () => recording && replay(recording, surface.surface));

$('#capture').addEventListener('click', async () => {
  const shots = $('#shots');
  shots.textContent = 'Capturing…';
  const t0 = performance.now();
  const { sketch, images } = await captureSketch(surface.strokes, { host, fallback: $('#outline-only').checked });
  shots.textContent = `${images.length} image(s) in ${Math.round(performance.now() - t0)} ms`;
  window.__lastCapture = { sketch, images };
  for (const [blob, name] of images) {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(blob);
    img.title = `${name}, ${Math.round(blob.size / 1024)} kB`;
    shots.appendChild(img);
  }
  const pre = document.createElement('textarea');
  pre.value = JSON.stringify({ ...sketch, vectors: `${sketch.vectors.length} strokes` }, null, 2);
  shots.appendChild(pre);
});

const ms = (n) => n.toFixed(2).padStart(6);
setInterval(() => {
  const s = surface.stats;
  $('#readout').textContent = [
    `low-latency canvas ${s.desynchronized ? 'yes' : 'no (browser declined)'}`,
    `raw pointer events ${s.raw ? (surface.options.raw ? 'yes' : 'off') : 'not in this browser'}`,
    `samples/s (last)   ${String(s.sampleRate).padStart(6)}`,
    `paint ms  p95      ${ms(s.p95('paintMs'))}`,
    `sample age p95 ms  ${ms(s.p95('ageMs'))}`,
    `points (last)      ${String(s.points).padStart(6)}`,
    `paints             ${String(s.paints).padStart(6)}`,
    `strokes            ${String(surface.count).padStart(6)}`,
    `changes emitted    ${String(changes).padStart(6)}`,
  ].join('\n');
}, 250);

showFeel();
