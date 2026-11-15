// The brush: tool presets and the one outline function both the wet canvas
// and the dry SVG use, so a line never changes shape when it dries.
// perfect-freehand turns input points into a filled outline (a variable-width
// stroke); everything here is plain data and maths, cheap enough to rerun on
// every pointer event.
import { getStroke } from 'perfect-freehand';

export const TOOLS = ['pen', 'highlighter', 'eraser'];

/** Each tool's inks, swatch by swatch. The highlighter's first ink is yellow. */
export const PALETTES = {
  pen: [
    { name: 'Black', value: '#101010' },
    { name: 'Orange', value: '#ff5a1f' },
    { name: 'Blue', value: '#2d62ff' },
  ],
  highlighter: [
    { name: 'Yellow', value: '#ffe14d' },
    { name: 'Orange', value: '#ffa47a' },
    { name: 'Blue', value: '#8fb0ff' },
  ],
};

/**
 * The same inks for a dark background, chosen per stroke from what's under
 * the pen as it lands: black ink becomes white there, blue gets lighter.
 */
export const DARK_PALETTES = {
  pen: [
    { name: 'White', value: '#f4f2ec' },
    { name: 'Orange', value: '#ff5a1f' },
    { name: 'Blue', value: '#7c9dff' },
  ],
  highlighter: [
    { name: 'Yellow', value: '#ffe14d' },
    { name: 'Orange', value: '#ff8a5c' },
    { name: 'Blue', value: '#6f95ff' },
  ],
};

export const paletteFor = (tool, dark = false) => (dark ? DARK_PALETTES : PALETTES)[tool] ?? (dark ? DARK_PALETTES : PALETTES).pen;
/** What the toolbar calls each pen swatch: the first one is black or white, whichever shows. */
export const SWATCH_NAMES = { pen: ['Black or white', 'Orange', 'Blue'], highlighter: ['Yellow', 'Orange', 'Blue'] };

/**
 * How highlighter ink mixes with the page: multiply darkens a light page
 * like a real marker; on a dark page that would be invisible, so it lightens.
 */
export const highlightBlend = (dark) => (dark ? 'screen' : 'multiply');

/** Small, medium, large: the base diameter in CSS pixels. */
export const SIZES = {
  pen: [3, 6, 12],
  highlighter: [14, 24, 40],
  eraser: [16, 28, 48],
};

/**
 * The feel. These four numbers per tool are what the brush lab
 * (npm run dev:ink) tunes; paste its "Copy presets" output here.
 *   thinning    how much pressure (or speed) changes the width, -1..1
 *   smoothing   how soft the outline's edges are, 0..1
 *   streamline  how much the line trails the pointer to iron out jitter, 0..1
 */
export const PRESETS = {
  pen: { thinning: 0.55, smoothing: 0.5, streamline: 0.4 },
  highlighter: { thinning: 0, smoothing: 0.6, streamline: 0.55 },
};

/** Drawn at this opacity as one layer, so overlapping passes don't darken. */
export const HIGHLIGHTER_OPACITY = 0.42;

/**
 * Outline points for a stroke. `points` are [x, y, pressure]. Real pen
 * pressure is used as given; mouse and touch report none worth having, so
 * the width follows speed instead (simulatePressure).
 */
export function outline(points, { tool, size, pressure }, last = false, preset = PRESETS[tool]) {
  return getStroke(points, {
    size,
    thinning: preset.thinning,
    smoothing: preset.smoothing,
    streamline: preset.streamline,
    simulatePressure: !pressure && tool === 'pen',
    easing: (t) => t,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last,
  });
}

const avg = (a, b) => (a + b) / 2;
const r = (n) => Math.round(n * 100) / 100;

/** A closed SVG path through the outline, with quadratic curves between the midpoints. */
export function pathData(pts) {
  const n = pts.length;
  if (n < 4) {
    if (!n) return '';
    // A single dab: a tiny circle at the first point.
    const [x, y] = pts[0];
    return `M${r(x - 0.5)},${r(y)}a0.5,0.5 0 1,0 1,0a0.5,0.5 0 1,0 -1,0Z`;
  }
  let a = pts[0];
  let b = pts[1];
  const c = pts[2];
  let d = `M${r(a[0])},${r(a[1])}Q${r(b[0])},${r(b[1])} ${r(avg(b[0], c[0]))},${r(avg(b[1], c[1]))}T`;
  for (let i = 2; i < n - 1; i++) {
    a = pts[i];
    b = pts[i + 1];
    d += `${r(avg(a[0], b[0]))},${r(avg(a[1], b[1]))} `;
  }
  return d + 'Z';
}

/**
 * The same curve as pathData, traced straight onto a canvas context (no
 * string to build and parse on every pointer event). SVG's T reflects the
 * previous control point, which for these midpoints is the next outline
 * point, so Q-through-each-point here is the identical shape.
 */
export function tracePath(ctx, pts) {
  const n = pts.length;
  if (!n) return;
  if (n < 4) {
    ctx.moveTo(pts[0][0] + 0.5, pts[0][1]);
    ctx.arc(pts[0][0], pts[0][1], 0.5, 0, Math.PI * 2);
    return;
  }
  ctx.moveTo(pts[0][0], pts[0][1]);
  ctx.quadraticCurveTo(pts[1][0], pts[1][1], avg(pts[1][0], pts[2][0]), avg(pts[1][1], pts[2][1]));
  for (let i = 2; i < n - 1; i++) {
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], avg(pts[i][0], pts[i + 1][0]), avg(pts[i][1], pts[i + 1][1]));
  }
  ctx.closePath();
}

/** Bounding box of a list of [x, y, …] points, as { x, y, w, h }. */
export function bounds(pts, pad = 0) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p[0] < x0) x0 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[0] > x1) x1 = p[0];
    if (p[1] > y1) y1 = p[1];
  }
  if (x0 === Infinity) return null;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}

export function union(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Ramer–Douglas–Peucker: drop points that don't change the line by more than `eps` pixels. */
export function simplify(points, eps = 0.75) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const [ax, ay] = points[s];
    const [bx, by] = points[e];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let worst = 0;
    let at = -1;
    for (let i = s + 1; i < e; i++) {
      const dist = Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / len;
      if (dist > worst) {
        worst = dist;
        at = i;
      }
    }
    if (worst > eps && at > 0) {
      keep[at] = 1;
      stack.push([s, at], [at, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
