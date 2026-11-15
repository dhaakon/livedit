// The paper: everything between a pointer touching the page and a mark
// staying on it. Plain DOM and canvas, no React, so nothing re-renders while
// the pen is down.
//
//   wet  the stroke being drawn, on one viewport-sized canvas, repainted in
//        the same task its pointer samples arrive in (dirty rectangle only)
//   dry  finished strokes, one <path> each, in SVGs placed in document
//        coordinates: the browser scrolls them with the page on the
//        compositor, and undo or erasing is removing a node
//
// Input comes from @dhaakon/motion's pointer session: coalesced samples (every
// hardware sample, not one per frame) and predicted ones, which draw a short
// throwaway tail ahead of the pen and are replaced on the next event.
import { createPointerSession, VelocityEstimator } from '@dhaakon/motion/gesture';
import { bounds, highlightBlend, HIGHLIGHTER_OPACITY, outline, paletteFor, pathData, PRESETS, SIZES, tracePath } from './brush.js';
import { darkAt, elementAt } from '../dom.js';

const SVG = 'http://www.w3.org/2000/svg';
/**
 * Under the edit bar, which must stay usable over the ink. The bar's CSS says
 * 2147483000, but a minified build writes that as 2.14748e9 (2147480000), so
 * the ink sits clearly below either.
 */
const Z = 2147470000;
/** A touch this young or this short when a second finger lands was the start of a scroll. */
const YOUNG_MS = 300;
const SHORT_PX = 40;

const ERASER_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="9" fill="white" fill-opacity=".6" stroke="black" stroke-width="1.5"/></svg>',
)}") 12 12, cell`;

const percentile = (list, p) => {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
};

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function nearStroke(points, x, y, reach) {
  if (points.length === 1) return Math.hypot(points[0][0] - x, points[0][1] - y) <= reach;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (segmentDistance(x, y, a[0], a[1], b[0], b[1]) <= reach) return true;
  }
  return false;
}

/**
 * Lay the drawing layers into `root` (the bar's shadow root, or any node).
 * `host` is the element to look through when finding what's under the ink.
 * `onChange({ count, canUndo, canRedo })` fires when a stroke is finished,
 * undone, redone, erased or cleared, never during a stroke.
 */
export function createInkSurface({ root, host = null, onChange } = {}) {
  /** Settings the brush lab can change at run time. */
  const options = { predict: true, desynchronized: true, raw: true, presets: structuredClone(PRESETS) };
  let tool = 'pen';
  let colorIndex = 0;
  let sizeIndex = 1;
  let active = false;
  let visible = true;
  let penSeen = false; // once a stylus touches the screen, fingers only scroll
  let seq = 0;
  let wet = null; // the stroke being drawn
  let painted = null; // device-pixel box of what's on the canvas now
  let queued = false;
  const strokes = []; // committed, in id (paint) order
  const undoStack = [];
  const redoStack = [];

  // ------------------------------------------------------------ layers

  const dryLayer = (extra) => {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', '1');
    svg.setAttribute('height', '1');
    svg.setAttribute('aria-hidden', 'true');
    // 1×1 with overflow showing: the ink paints anywhere on the page without
    // ever making the page longer or wider.
    Object.assign(svg.style, {
      position: 'absolute', left: '0px', top: '0px', width: '1px', height: '1px', overflow: 'visible',
      pointerEvents: 'none', zIndex: String(Z - 1), margin: '0', padding: '0', border: '0', ...extra,
    });
    return svg;
  };
  // Highlighter darkens a light page like a marker and lightens a dark one;
  // each needs its own translucent layer.
  const highlightLayer = dryLayer({ opacity: String(HIGHLIGHTER_OPACITY), mixBlendMode: highlightBlend(false) });
  const glowLayer = dryLayer({ opacity: String(HIGHLIGHTER_OPACITY), mixBlendMode: highlightBlend(true) });
  const penLayer = dryLayer({});
  const dryLayers = [highlightLayer, glowLayer, penLayer];
  const layerFor = (s) => (s.tool !== 'highlighter' ? penLayer : s.dark ? glowLayer : highlightLayer);

  let canvas;
  let ctx;
  let dpr = 1;
  function makeCanvas() {
    const next = document.createElement('canvas');
    next.setAttribute('aria-hidden', 'true');
    Object.assign(next.style, { position: 'fixed', left: '0px', top: '0px', pointerEvents: 'none', zIndex: String(Z), margin: '0' });
    if (canvas) canvas.replaceWith(next);
    canvas = next;
    ctx = canvas.getContext('2d', { desynchronized: options.desynchronized });
    stats.desynchronized = Boolean(ctx.getContextAttributes?.().desynchronized);
    sizeCanvas();
  }

  const surface = document.createElement('div');
  surface.setAttribute('aria-hidden', 'true');
  Object.assign(surface.style, {
    position: 'fixed', inset: '0px', zIndex: String(Z), display: 'none', cursor: 'crosshair',
    touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', webkitTouchCallout: 'none',
  });
  surface.dataset.inkSurface = '';

  const stats = {
    desynchronized: false,
    /** Hardware samples per second in the last stroke. */
    sampleRate: 0,
    /** ms spent outlining and painting, per paint, last 240 paints. */
    paintMs: [],
    /** ms between a sample's event time and the paint that showed it. */
    ageMs: [],
    points: 0,
    paints: 0,
    p95: (key) => percentile(stats[key], 0.95),
  };
  const record = (list, v) => {
    list.push(v);
    if (list.length > 240) list.shift();
  };

  makeCanvas();
  root.prepend(...dryLayers, canvas, surface);

  function sizeCanvas() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    painted = null;
    if (wet) paintWet();
  }

  /**
   * Put the SVGs' origin on the document's origin. They're absolutely
   * positioned, so a site whose body is `position: relative` (with a margin,
   * or centred) would otherwise offset every mark.
   */
  function place() {
    for (const svg of dryLayers) {
      svg.style.left = '0px';
      svg.style.top = '0px';
    }
    const r = penLayer.getBoundingClientRect();
    const ox = r.left + scrollX;
    const oy = r.top + scrollY;
    for (const svg of dryLayers) {
      svg.style.left = `${-ox}px`;
      svg.style.top = `${-oy}px`;
    }
  }

  // ------------------------------------------------------------ wet ink

  const deviceBox = (b) =>
    b && {
      x: Math.floor((b.x - scrollX) * dpr) - 2,
      y: Math.floor((b.y - scrollY) * dpr) - 2,
      w: Math.ceil(b.w * dpr) + 4,
      h: Math.ceil(b.h * dpr) + 4,
    };

  function clearPainted() {
    if (!painted) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(painted.x, painted.y, painted.w, painted.h);
    painted = null;
  }

  function paintWet() {
    const s = wet;
    if (!s) return;
    const t0 = performance.now();
    const input = options.predict && s.predicted.length ? s.points.concat(s.predicted) : s.points;
    const pts = outline(input, s, false, options.presets[s.tool]);
    clearPainted();
    ctx.setTransform(dpr, 0, 0, dpr, -scrollX * dpr, -scrollY * dpr);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    tracePath(ctx, pts);
    ctx.fill();
    painted = deviceBox(bounds(pts));
    const t1 = performance.now();
    record(stats.paintMs, t1 - t0);
    if (s.lastT) record(stats.ageMs, t1 - s.lastT);
    stats.paints += 1;
  }

  /** Coalesced samples arrive one call at a time; paint once, after the last. */
  function schedulePaint() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      paintWet();
    });
  }

  function eraserRing(x, y) {
    clearPainted();
    const r = SIZES.eraser[sizeIndex] / 2;
    ctx.setTransform(dpr, 0, 0, dpr, -scrollX * dpr, -scrollY * dpr);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#101010';
    ctx.stroke();
    painted = deviceBox({ x: x - r - 2, y: y - r - 2, w: r * 2 + 4, h: r * 2 + 4 });
  }

  // ------------------------------------------------------------ strokes

  function startStroke(sample) {
    const dark = darkAt(host, sample.x, sample.y);
    const palette = paletteFor(tool, dark);
    wet = {
      dark,
      blend: highlightBlend(dark),
      id: ++seq,
      tool,
      color: palette[colorIndex].value,
      colorName: palette[colorIndex].name,
      size: SIZES[tool][sizeIndex],
      pressure: sample.type === 'pen',
      pointerId: sample.id,
      pointerType: sample.type,
      page: location.pathname,
      points: [],
      predicted: [],
      sawPredicted: false,
      started: performance.now(),
      firstT: sample.t,
      lastT: 0,
      length: 0,
    };
    // Highlighter ink is translucent as a layer; the wet canvas matches it.
    canvas.style.opacity = tool === 'highlighter' ? String(HIGHLIGHTER_OPACITY) : '1';
    canvas.style.mixBlendMode = tool === 'highlighter' ? highlightBlend(dark) : 'normal';
    addPoint(wet, sample);
  }

  function addPoint(s, sample) {
    const x = sample.x + scrollX;
    const y = sample.y + scrollY;
    if (sample.predicted) {
      if (!options.predict) return;
      s.predicted.push([x, y, s.pressure ? sample.pressure || 0.5 : 0.5]);
      s.sawPredicted = true;
      schedulePaint();
      return;
    }
    if (s.sawPredicted) {
      s.predicted.length = 0;
      s.sawPredicted = false;
    }
    const last = s.points.at(-1);
    if (last && last[0] === x && last[1] === y) return;
    if (last) s.length += Math.hypot(x - last[0], y - last[1]);
    s.points.push([x, y, s.pressure ? sample.pressure || 0.5 : 0.5]);
    s.lastT = sample.t;
    schedulePaint();
  }

  function discardWet() {
    wet = null;
    clearPainted();
  }

  function attach(s) {
    // Keep paint order when a stroke comes back from undo or redo.
    let at = strokes.findIndex((o) => o.id > s.id);
    if (at < 0) at = strokes.length;
    strokes.splice(at, 0, s);
    const layer = layerFor(s);
    const before = [...layer.children].find((n) => Number(n.dataset.id) > s.id) ?? null;
    layer.insertBefore(s.node, before);
  }

  function detach(s) {
    const at = strokes.indexOf(s);
    if (at >= 0) strokes.splice(at, 1);
    s.node.remove();
  }

  function commit() {
    const s = wet;
    wet = null;
    if (!s || !s.points.length) return discardWet();
    s.predicted = [];
    s.outline = outline(s.points, s, true, options.presets[s.tool]);
    s.d = pathData(s.outline);
    s.box = bounds(s.outline) ?? bounds(s.points, s.size / 2);
    const node = document.createElementNS(SVG, 'path');
    node.setAttribute('d', s.d);
    node.setAttribute('fill', s.color);
    node.dataset.id = String(s.id);
    s.node = node;
    attach(s);
    stats.points = s.points.length;
    const seconds = (s.lastT - s.firstT) / 1000;
    stats.sampleRate = seconds > 0.05 ? Math.round(s.points.length / seconds) : stats.sampleRate;
    // The SVG path shows on the next frame; keep the wet pixels until then so
    // the line never blinks out.
    const box = painted;
    painted = null;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!box) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(box.x, box.y, box.w, box.h);
        if (wet) paintWet();
      }),
    );
    push({ type: 'add', strokes: [s] });
    // What the stroke is on, read while it's still on screen, off the drawing path.
    setTimeout(() => hitTest(s), 0);
  }

  /** Which page elements a stroke crosses, circles, and sits over. */
  function hitTest(s) {
    const found = new Set();
    const step = Math.max(1, Math.floor(s.points.length / 16));
    for (let i = 0; i < s.points.length; i += step) {
      const el = elementAt(host, s.points[i][0] - scrollX, s.points[i][1] - scrollY);
      if (el) found.add(el);
    }
    const b = s.box;
    const cx = b.x + b.w / 2 - scrollX;
    const cy = b.y + b.h / 2 - scrollY;
    s.under = elementAt(host, cx, cy);
    const first = s.points[0];
    const lastPt = s.points.at(-1);
    s.closed = s.points.length > 8 && b.w > 24 && b.h > 24 && Math.hypot(first[0] - lastPt[0], first[1] - lastPt[1]) < Math.max(28, 0.3 * Math.hypot(b.w, b.h));
    s.circled = [];
    if (s.closed) {
      // The largest element under the middle that still fits inside the loop.
      const inside = (el) => {
        const r = el.getBoundingClientRect();
        const tol = 14;
        return r.width > 0 && r.left + scrollX >= b.x - tol && r.top + scrollY >= b.y - tol && r.right + scrollX <= b.x + b.w + tol && r.bottom + scrollY <= b.y + b.h + tol;
      };
      let el = s.under;
      let best = null;
      while (el && el !== document.body && inside(el)) {
        best = el;
        el = el.parentElement;
      }
      if (best) s.circled.push(best);
      for (const tagged of document.querySelectorAll('[data-edit-id]')) {
        if (s.circled.length >= 6) break;
        if (!s.circled.includes(tagged) && inside(tagged)) s.circled.push(tagged);
      }
    }
    s.touches = [...found].slice(0, 8);
  }

  // ------------------------------------------------------------ eraser

  let erasing = null; // { strokes: [], last: [x, y] }

  function eraseTo(x, y) {
    const r = SIZES.eraser[sizeIndex] / 2;
    const [lx, ly] = erasing.last ?? [x, y];
    const dist = Math.hypot(x - lx, y - ly);
    const steps = Math.max(1, Math.ceil(dist / (r / 2)));
    for (let k = 1; k <= steps; k++) {
      const px = lx + ((x - lx) * k) / steps;
      const py = ly + ((y - ly) * k) / steps;
      for (let i = strokes.length - 1; i >= 0; i--) {
        const s = strokes[i];
        const reach = r + s.size / 2;
        const b = s.box;
        if (px < b.x - reach || px > b.x + b.w + reach || py < b.y - reach || py > b.y + b.h + reach) continue;
        if (nearStroke(s.points, px, py, reach)) {
          detach(s);
          erasing.strokes.push(s);
        }
      }
    }
    erasing.last = [x, y];
    eraserRing(x, y);
  }

  function endErase() {
    if (erasing?.strokes.length) push({ type: 'erase', strokes: erasing.strokes });
    erasing = null;
    clearPainted();
  }

  // ------------------------------------------------------------ fingers scroll

  const pan = { pointers: new Map(), velocity: new VelocityEstimator({ window: 100 }), sx: 0, sy: 0, dx: 0, dy: 0, queued: false, raf: 0 };

  function stopGlide() {
    cancelAnimationFrame(pan.raf);
    pan.raf = 0;
  }

  function panAdd(sample) {
    if (!pan.pointers.size) {
      pan.sx = pan.sy = 0;
      pan.velocity.reset();
      pan.velocity.push(0, 0, sample.t);
    }
    pan.pointers.set(sample.id, { x: sample.x, y: sample.y });
  }

  function panMove(sample) {
    if (sample.predicted) return;
    const p = pan.pointers.get(sample.id);
    if (!p) return;
    // Each finger moves the centroid by its own movement over the count.
    const n = pan.pointers.size;
    const dx = (sample.x - p.x) / n;
    const dy = (sample.y - p.y) / n;
    p.x = sample.x;
    p.y = sample.y;
    pan.sx += dx;
    pan.sy += dy;
    pan.dx += dx;
    pan.dy += dy;
    pan.velocity.push(pan.sx, pan.sy, sample.t);
    if (pan.queued) return;
    pan.queued = true;
    queueMicrotask(() => {
      pan.queued = false;
      window.scrollBy({ left: -pan.dx, top: -pan.dy, behavior: 'instant' });
      pan.dx = pan.dy = 0;
    });
  }

  function panEnd(sample) {
    pan.pointers.delete(sample.id);
    if (pan.pointers.size) return;
    // Let go while moving: glide on and slow down, like a native scroll.
    const v = pan.velocity.velocity(sample.t);
    let vx = -v.x;
    let vy = -v.y;
    if (Math.hypot(vx, vy) < 0.15) return;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(48, now - last);
      last = now;
      window.scrollBy({ left: vx * dt, top: vy * dt, behavior: 'instant' });
      const f = Math.pow(0.95, dt / 16.7);
      vx *= f;
      vy *= f;
      pan.raf = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    pan.raf = requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ input

  const modes = new Map(); // pointerId -> 'draw' | 'erase' | 'pan' | 'ignore'

  function begin(sample) {
    stopGlide();
    const { type } = sample;
    if (type === 'pen') penSeen = true;
    let mode;
    if (type === 'touch' && penSeen) mode = 'pan';
    else if (type === 'touch' && (pan.pointers.size || (wet && wet.pointerType === 'touch'))) {
      // A second finger: the two of them scroll. The first finger's line is
      // kept only if it was clearly a line already.
      if (wet && wet.pointerType === 'touch') {
        const first = wet;
        const young = performance.now() - first.started < YOUNG_MS || first.length < SHORT_PX;
        const last = first.points.at(-1);
        if (young) discardWet();
        else commit();
        modes.set(first.pointerId, 'pan');
        panAdd({ id: first.pointerId, x: last[0] - scrollX, y: last[1] - scrollY, t: sample.t });
      }
      mode = 'pan';
    } else if (wet) {
      if (type === 'pen' && wet.pointerType === 'touch') {
        // A palm got there first.
        modes.set(wet.pointerId, 'ignore');
        discardWet();
        mode = tool === 'eraser' || sample.buttons & 32 ? 'erase' : 'draw';
      } else mode = 'ignore';
    } else if (erasing) mode = 'ignore';
    else mode = tool === 'eraser' || (type === 'pen' && sample.buttons & 32) ? 'erase' : 'draw';

    modes.set(sample.id, mode);
    if (mode === 'draw') startStroke(sample);
    else if (mode === 'erase') {
      erasing = { strokes: [], last: null };
      eraseTo(sample.x + scrollX, sample.y + scrollY);
    } else if (mode === 'pan') panAdd(sample);
  }

  // pointerrawupdate arrives as soon as the hardware reports, rather than
  // being held for the next frame like pointermove. Where the browser has it,
  // the stroke being drawn takes its points only from there: measured under
  // 4x CPU throttling, sample-to-paint p95 drops from ~17ms to ~2ms. Painting
  // pointermove's predicted tail as well doubled the paints and brought the
  // spikes back, so prediction is the fallback for browsers without raw
  // updates.
  const hasRaw = 'onpointerrawupdate' in surface;
  const usingRaw = () => options.raw && hasRaw;
  const onRaw = (e) => {
    if (!usingRaw() || !wet || wet.pointerId !== e.pointerId) return;
    const list = e.getCoalescedEvents?.() ?? [];
    for (const c of list.length ? list : [e]) {
      addPoint(wet, { x: c.clientX, y: c.clientY, t: c.timeStamp, pressure: c.pressure, predicted: false });
    }
  };
  surface.addEventListener('pointerrawupdate', onRaw, { passive: true });
  stats.raw = hasRaw;

  const session = createPointerSession({
    element: surface,
    touchAction: 'none',
    coalesce: true,
    predict: true,
    onSample(sample) {
      const mode = modes.get(sample.id);
      if (!mode) return sample.predicted ? undefined : begin(sample);
      if (mode === 'draw' && wet?.pointerId === sample.id) {
        if (usingRaw()) return undefined;
        addPoint(wet, sample);
      }
      else if (mode === 'erase' && erasing && !sample.predicted) eraseTo(sample.x + scrollX, sample.y + scrollY);
      else if (mode === 'pan') panMove(sample);
      return undefined;
    },
    onEnd(sample) {
      const mode = modes.get(sample.id);
      modes.delete(sample.id);
      if (mode === 'draw' && wet?.pointerId === sample.id) {
        if (usingRaw()) addPoint(wet, { ...sample, predicted: false }); // the lift-off point
        commit();
      }
      else if (mode === 'erase') endErase();
      else if (mode === 'pan') panEnd(sample);
    },
  });

  // ------------------------------------------------------------ history

  function push(action) {
    undoStack.push(action);
    redoStack.length = 0;
    emit();
  }

  function emit() {
    onChange?.({ count: strokes.length, canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });
  }

  function undo() {
    const a = undoStack.pop();
    if (!a) return;
    if (a.type === 'add') a.strokes.forEach(detach);
    else a.strokes.forEach(attach);
    redoStack.push(a);
    emit();
  }

  function redo() {
    const a = redoStack.pop();
    if (!a) return;
    if (a.type === 'add') a.strokes.forEach(attach);
    else a.strokes.forEach(detach);
    undoStack.push(a);
    emit();
  }

  function clear() {
    if (!strokes.length) return;
    const all = [...strokes];
    all.forEach(detach);
    push({ type: 'clear', strokes: all });
  }

  /** Forget everything, history included (after the sketch has been saved). */
  function reset() {
    discardWet();
    [...strokes].forEach(detach);
    undoStack.length = redoStack.length = 0;
    emit();
  }

  // ------------------------------------------------------------ the page

  const onResize = () => {
    sizeCanvas();
    place();
  };
  const onScroll = () => {
    // A wheel or trackpad scroll in the middle of a mouse stroke.
    if (wet) {
      clearPainted();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      paintWet();
    }
  };
  addEventListener('resize', onResize);
  addEventListener('scroll', onScroll, { passive: true });
  const reflow = new ResizeObserver(() => place());
  reflow.observe(document.documentElement);

  function setCursor() {
    surface.style.cursor = tool === 'eraser' ? ERASER_CURSOR : 'crosshair';
  }

  return {
    surface,
    options,
    stats,
    get strokes() {
      return strokes;
    },
    get count() {
      return strokes.length;
    },
    get tool() {
      return tool;
    },
    setTool(next) {
      tool = next;
      setCursor();
    },
    setColor(i) {
      colorIndex = i;
    },
    setSize(i) {
      sizeIndex = i;
    },
    /** Take pointer input (draw mode on) or let it through to the page. */
    setActive(on) {
      active = on;
      if (!on) {
        if (wet) commit();
        if (erasing) endErase();
        modes.clear();
        pan.pointers.clear();
        stopGlide();
      }
      surface.style.display = on ? 'block' : 'none';
      if (on) {
        place();
        sizeCanvas();
      }
    },
    get active() {
      return active;
    },
    /** Show or hide the ink without losing it. */
    setVisible(on) {
      visible = on;
      for (const el of [...dryLayers, canvas]) el.style.display = on ? '' : 'none';
    },
    get visible() {
      return visible;
    },
    setOption(key, value) {
      options[key] = value;
      if (key === 'desynchronized') makeCanvas();
    },
    undo,
    redo,
    clear,
    reset,
    destroy() {
      session.dispose();
      surface.removeEventListener('pointerrawupdate', onRaw);
      stopGlide();
      removeEventListener('resize', onResize);
      removeEventListener('scroll', onScroll);
      reflow.disconnect();
      for (const el of [...dryLayers, canvas, surface]) el.remove();
    },
  };
}
