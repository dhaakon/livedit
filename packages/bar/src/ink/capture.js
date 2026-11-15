// Turning ink into something Claude can read: strokes are grouped into marks
// (strokes that touch or nearly touch), and each mark becomes a picture of
// that part of the page with the ink on top, plus what the ink is on.
import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import { HIGHLIGHTER_OPACITY, overlaps, simplify, tracePath, union } from './brush.js';
import { backgroundOf, commonAncestor, describe, docRect, elementAt } from '../dom.js';

export const MAX_MARKS = 6; // the daemon takes 12 files per note; leave room for photos
const GROUP_PAD = 48; // strokes this close belong to the same mark
const REGION_PAD = 28;
const MIN_REGION = { w: 360, h: 240 }; // enough of the page around a small mark to see where it is
const LONG_EDGE = 1568; // the most an image model reads without scaling down
const SNAPSHOT_TIMEOUT = 6000;
const GREY = 'data:image/gif;base64,R0lGODlhAQABAIAAAMzMzAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';

const pad = (b, n) => ({ x: b.x - n, y: b.y - n, w: b.w + n * 2, h: b.h + n * 2 });
const gap = (a, b) =>
  Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));

/** Strokes whose padded boxes overlap become one mark; then the nearest marks merge down to `max`. */
export function groupStrokes(strokes, max = MAX_MARKS) {
  let groups = strokes.map((s) => ({ strokes: [s], box: s.box }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < groups.length && !merged; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if (overlaps(pad(groups[i].box, GROUP_PAD / 2), pad(groups[j].box, GROUP_PAD / 2))) {
          groups[i] = { strokes: groups[i].strokes.concat(groups[j].strokes), box: union(groups[i].box, groups[j].box) };
          groups.splice(j, 1);
          merged = true;
          break;
        }
      }
    }
  }
  while (groups.length > max) {
    let best = [0, 1, Infinity];
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = gap(groups[i].box, groups[j].box);
        if (d < best[2]) best = [i, j, d];
      }
    }
    const [i, j] = best;
    groups[i] = { strokes: groups[i].strokes.concat(groups[j].strokes), box: union(groups[i].box, groups[j].box) };
    groups.splice(j, 1);
  }
  // Top to bottom, the way the page reads.
  groups = groups.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  for (const g of groups) g.strokes.sort((a, b) => a.id - b.id);
  return groups;
}

/** The marked area plus some page around it, kept inside the document. */
export function regionFor(box) {
  const docW = Math.max(document.documentElement.scrollWidth, innerWidth);
  const docH = Math.max(document.documentElement.scrollHeight, innerHeight);
  let { x, y, w, h } = pad(box, REGION_PAD);
  if (w < MIN_REGION.w) {
    x -= (MIN_REGION.w - w) / 2;
    w = MIN_REGION.w;
  }
  if (h < MIN_REGION.h) {
    y -= (MIN_REGION.h - h) / 2;
    h = MIN_REGION.h;
  }
  w = Math.min(w, docW);
  h = Math.min(h, docH);
  x = Math.max(0, Math.min(x, docW - w));
  y = Math.max(0, Math.min(y, docH - h));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

const contains = (outer, inner) =>
  outer.x <= inner.x + 1 && outer.y <= inner.y + 1 && outer.x + outer.w >= inner.x + inner.w - 1 && outer.y + outer.h >= inner.y + inner.h - 1;

/** The smallest element that holds the whole region: the one to take a picture of. */
function frameFor(start, region) {
  for (let el = start; el && el !== document.documentElement; el = el.parentElement) {
    if (el === document.body) return el;
    if (contains(docRect(el), region)) return el;
  }
  return document.body;
}

/** The page under the region, drawn by html-to-image. Null if it fails or takes too long. */
async function pagePicture(frame, region, scale, host, fontEmbedCSS) {
  const f = docRect(frame);
  const work = toCanvas(frame, {
    width: region.w,
    height: region.h,
    pixelRatio: scale,
    cacheBust: false,
    // The page's own typefaces: in a fallback font, text wraps differently
    // and the picture no longer matches what was drawn on.
    ...(fontEmbedCSS ? { fontEmbedCSS } : { skipFonts: true }),
    imagePlaceholder: GREY,
    backgroundColor: backgroundOf(frame),
    filter: (node) => node !== host && !(node.id === 'live-edits-root'),
    // width/height above size the picture, and html-to-image also writes them
    // onto the copied element, which would re-wrap its text: put its own back.
    style: {
      width: getComputedStyle(frame).width,
      height: getComputedStyle(frame).height,
      transform: `translate(${f.x - region.x}px, ${f.y - region.y}px)`,
      transformOrigin: '0 0',
      margin: '0',
    },
  });
  try {
    return await Promise.race([work, new Promise((resolve) => setTimeout(() => resolve(null), SNAPSHOT_TIMEOUT))]);
  } catch {
    return null;
  }
}

/** When the page can't be drawn: outline boxes and labels for what's in the region. */
function wireframe(ctx, frame, region, scale) {
  ctx.fillStyle = backgroundOf(frame);
  ctx.fillRect(0, 0, region.w * scale, region.h * scale);
  ctx.setTransform(scale, 0, 0, scale, -region.x * scale, -region.y * scale);
  ctx.textBaseline = 'top';
  let n = 0;
  for (const el of [frame, ...frame.querySelectorAll('*')]) {
    if (++n > 800) break;
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 10) continue;
    const box = { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
    if (!overlaps(box, region)) continue;
    const tag = el.tagName.toLowerCase();
    if (['img', 'picture', 'video', 'svg', 'canvas', 'iframe'].includes(tag)) {
      ctx.fillStyle = '#e4e4e0';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = '#77776f';
      ctx.font = '12px sans-serif';
      ctx.fillText(tag === 'img' ? `image${el.alt ? `: ${el.alt.slice(0, 40)}` : ''}` : tag, box.x + 6, box.y + 6);
      continue;
    }
    if (box.w > 40 && box.h > 20) {
      ctx.strokeStyle = '#d6d6d0';
      ctx.lineWidth = 1 / scale;
      ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    }
    const own = [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join(' ').trim().replace(/\s+/g, ' ');
    if (own) {
      const size = Math.min(28, Math.max(11, parseFloat(getComputedStyle(el).fontSize) || 14));
      ctx.fillStyle = '#55554f';
      ctx.font = `${/^h[1-6]$/.test(tag) ? '600 ' : ''}${size}px sans-serif`;
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
      ctx.fillText(own.slice(0, 120), box.x + 2, box.y + 2);
      ctx.restore();
    }
  }
}

function paintInk(ctx, strokes, region, scale) {
  const w = Math.round(region.w * scale);
  const h = Math.round(region.h * scale);
  const transform = (c) => c.setTransform(scale, 0, 0, scale, -region.x * scale, -region.y * scale);
  const fill = (c, list) => {
    for (const s of list) {
      c.fillStyle = s.color;
      c.beginPath();
      tracePath(c, s.outline);
      c.fill();
    }
  };
  for (const highlights of [strokes.filter((s) => s.tool === 'highlighter' && !s.dark), strokes.filter((s) => s.tool === 'highlighter' && s.dark)]) {
    if (!highlights.length) continue;
    // One translucent layer, as on screen, so overlaps don't darken.
    const layer = document.createElement('canvas');
    layer.width = w;
    layer.height = h;
    const lc = layer.getContext('2d');
    transform(lc);
    fill(lc, highlights);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = HIGHLIGHTER_OPACITY;
    ctx.globalCompositeOperation = highlights[0].blend ?? 'multiply';
    ctx.drawImage(layer, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  transform(ctx);
  fill(ctx, strokes.filter((s) => s.tool !== 'highlighter'));
}

const toJpeg = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));

/** Distinct elements, most specific first: an element that contains another one in the list is dropped. */
function unique(els, max) {
  const out = [];
  const seen = new Set();
  const live = [...new Set(els.filter((el) => el?.isConnected))];
  const specific = live.filter((el) => !live.some((other) => other !== el && el.contains(other)));
  for (const el of specific) {
    const info = describe(el, 80);
    const key = info.edit_id ? `id:${info.edit_id}` : info.selector;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(info);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Everything a sketch note carries: `{ sketch, images }`, where `sketch` is
 * the JSON for the daemon and `images` are `[blob, 'sketch-N.jpg']` pairs.
 * `fallback` forces the wireframe background (used by tests).
 */
/** The page's @font-face rules with the font files inlined; once per sketch, shared by every mark. */
async function pageFonts() {
  try {
    const css = await Promise.race([
      getFontEmbedCSS(document.body, { preferredFontFormat: 'woff2' }),
      new Promise((resolve) => setTimeout(() => resolve(''), SNAPSHOT_TIMEOUT)),
    ]);
    return css || '';
  } catch {
    return '';
  }
}

export async function captureSketch(strokes, { host, fallback = false } = {}) {
  const groups = groupStrokes(strokes.filter((s) => s.box));
  const fontEmbedCSS = fallback ? '' : await pageFonts();
  const marks = [];
  const images = [];
  for (const [i, g] of groups.entries()) {
    const region = regionFor(g.box);
    const scale = Math.min(2, LONG_EDGE / Math.max(region.w, region.h));
    const touched = g.strokes.flatMap((s) => s.touches ?? []);
    const circled = g.strokes.flatMap((s) => s.circled ?? []);
    const container =
      commonAncestor(touched) ??
      g.strokes.map((s) => s.under).find(Boolean) ??
      elementAt(host, region.x + region.w / 2 - scrollX, region.y + region.h / 2 - scrollY);
    const frame = frameFor(container ?? document.body, region);

    const out = document.createElement('canvas');
    out.width = Math.round(region.w * scale);
    out.height = Math.round(region.h * scale);
    const ctx = out.getContext('2d');
    const page = fallback ? null : await pagePicture(frame, region, scale, host, fontEmbedCSS);
    let background = 'page';
    if (page && page.width) {
      ctx.drawImage(page, 0, 0, out.width, out.height);
    } else {
      wireframe(ctx, frame, region, scale);
      background = 'outline';
    }
    paintInk(ctx, g.strokes, region, scale);
    const name = `sketch-${i + 1}.jpg`;
    const blob = await toJpeg(out);
    if (blob) images.push([blob, name]);

    const inks = [...new Set(g.strokes.map((s) => `${s.colorName.toLowerCase()} ${s.tool}`))];
    marks.push({
      image: name,
      region,
      background,
      container: container && container !== document.body ? describe(container, 80) : null,
      touches: unique(touched, 12),
      circled: unique(circled, 6),
      inks,
      strokes: g.strokes.length,
      loops: g.strokes.filter((s) => s.closed).length,
    });
  }

  const sketch = {
    page: strokes[0]?.page ?? location.pathname,
    viewport: `${innerWidth}x${innerHeight}`,
    document: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
    marks,
    // The strokes themselves, simplified, so a sketch can be drawn again later.
    vectors: groups.flatMap((g, mark) =>
      g.strokes.map((s) => ({
        mark,
        tool: s.tool,
        color: s.color,
        size: s.size,
        points: simplify(s.points, 0.75).map(([x, y, p]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(p * 100) / 100]),
      })),
    ),
  };
  if (JSON.stringify(sketch).length > 400_000) sketch.vectors = [];
  return { sketch, images };
}
