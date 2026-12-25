import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createCssMotionComponent, useReducedMotion } from '@dhaakon/motion/react';
import { outline, pathData } from '../../bar/src/ink/brush.js';

// Marks in the edit bar's own ink: the same brush that shapes a visitor's
// strokes (packages/bar/src/ink) shapes the ones this page draws on itself.

const TAU = Math.PI * 2;
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** A loop round a box, the way a hand draws one: not quite an ellipse, and the ends overshoot. */
export function loop(w, h, { reach = 1 } = {}) {
  const points = [];
  const rx = w / 2 + Math.min(34, 12 + w * 0.03) * reach;
  const ry = h / 2 + Math.min(20, 8 + h * 0.06) * reach;
  for (let i = 0; i <= 72; i++) {
    const t = i / 72;
    const a = -2.2 + t * TAU * 1.09;
    const drift = 0.97 + t * 0.075;
    const c = Math.cos(a);
    const s = Math.sin(a);
    points.push([
      w / 2 + Math.sign(c) * Math.abs(c) ** 0.86 * rx * drift + Math.sin(a * 2 + 0.6) * w * 0.006,
      h / 2 + Math.sign(s) * Math.abs(s) ** 0.9 * ry * drift + Math.cos(a * 3) * h * 0.014,
    ]);
  }
  return points;
}

/** A quick line under a box, with a little return at the end. */
export function underline(w, h) {
  const points = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    points.push([t * w * 1.01 - w * 0.005, h + 6 + Math.sin(t * 5.2) * 3.2 - t * 5]);
  }
  for (let i = 1; i <= 14; i++) {
    const t = i / 14;
    points.push([w * 1.005 - t * w * 0.22, h + 3 + t * 13 + Math.sin(t * 3) * 1.5]);
  }
  return points;
}

/** A line down the margin, the way an editor marks a passage that changed. */
export function edge(h, x) {
  return Array.from({ length: 41 }, (_, i) => [x + Math.sin((i / 40) * 4.4) * 3 - i / 20, (i / 40) * h]);
}

/** An arrow from one point to another, bending round `via`, with its head drawn after the shaft. */
export function arrow([x0, y0], [x1, y1], [vx, vy]) {
  const shaft = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    shaft.push([a * x0 + b * vx + c * x1, a * y0 + b * vy + c * y1]);
  }
  const [bx, by] = shaft.at(-4);
  const at = Math.atan2(y1 - by, x1 - bx);
  const size = Math.min(24, Math.hypot(x1 - x0, y1 - y0) * 0.24);
  const tip = (turn) => [x1 - Math.cos(at + turn) * size, y1 - Math.sin(at + turn) * size];
  const between = (a, b) => Array.from({ length: 8 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 7, a[1] + ((b[1] - a[1]) * i) / 7]);
  return [shaft, [...between(tip(0.55), [x1, y1]), ...between([x1, y1], tip(-0.55))]];
}

const Reveal = createCssMotionComponent('path');
const UNDRAWN = { strokeDashoffset: 1 };
const DRAWN = { strokeDashoffset: 0 };

/** One stroke of the pen, drawn on when it appears. `points` are pixels. */
export function Stroke({ points, size = 6, colour = 'var(--pen)', duration = 620, delay = 0 }) {
  const mask = useId();
  const still = useReducedMotion();
  const ink = useMemo(() => pathData(outline(points.map(([x, y]) => [x, y, 0.5]), { tool: 'pen', size, pressure: false }, true)), [points, size]);
  if (still) return <path d={ink} fill={colour} />;
  return (
    <>
      <mask id={mask} maskUnits="userSpaceOnUse" x="-400" y="-400" width="6000" height="6000">
        <Reveal
          d={`M${points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}`}
          pathLength="1"
          fill="none"
          stroke="#fff"
          strokeWidth={size * 2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1 1.2"
          initial={UNDRAWN}
          animate={DRAWN}
          transition={{ duration, delay, easing: 'cubic-bezier(0.45, 0.05, 0.3, 1)' }}
        />
      </mask>
      <path d={ink} fill={colour} mask={`url(#${mask})`} />
    </>
  );
}

/** Its children, with a loop drawn round them that follows their size. */
export function Ringed({ on, colour, children }) {
  const word = useRef(null);
  const [box, setBox] = useState(null);
  useBeforePaint(() => {
    if (!on || !word.current) return undefined;
    const measure = () => {
      const { offsetWidth: w, offsetHeight: h } = word.current;
      setBox((b) => (b && Math.abs(b.w - w) < 1 && Math.abs(b.h - h) < 1 ? b : { w, h }));
    };
    const watch = new ResizeObserver(measure);
    watch.observe(word.current);
    measure();
    return () => watch.disconnect();
  }, [on]);
  return (
    <span className="ringed" ref={word}>
      {children}
      {on && box && box.w > 0 && (
        <svg className="ringed__ink" aria-hidden="true" width={box.w} height={box.h}>
          <Loop w={box.w} h={box.h} colour={colour} />
        </svg>
      )}
    </span>
  );
}

function Loop({ w, h, colour }) {
  // The line box is taller than the letters in it: go round the letters, and let the odd ascender poke out.
  const points = useMemo(() => loop(w * 0.985, h * 0.8, { reach: 0.62 }).map(([x, y]) => [x + w * 0.012, y + h * 0.125]), [w, h]);
  return <Stroke points={points} size={Math.max(5, Math.min(12, h * 0.055))} colour={colour} duration={820} />;
}

/** A loop needs air round it, which a banner at the top or a button across a phone has not got. */
function shape({ kind, x, y, w, h, room }) {
  const tight = y < 16 || room < 14 + w * 0.045;
  if (h > 280 || (tight && h > 90)) return edge(h, -Math.min(20, x * 0.45));
  return kind === 'line' || tight ? underline(w, h * 0.94) : loop(w, h);
}

/**
 * Marks drawn over the page for a moment: a loop or a line on a part, with
 * the note that goes with it. `marks` is `[{ key, part, kind, colour, note }]`.
 */
export function Marks({ marks, within }) {
  const [placed, setPlaced] = useState([]);
  useBeforePaint(() => {
    const root = within.current;
    if (!root) return;
    const origin = root.getBoundingClientRect();
    setPlaced(
      marks.flatMap((mark) => {
        const el = root.querySelector(`[data-edit-id="${mark.part}"]`);
        if (!el) return [];
        // Round the words, not the block they sit in.
        const range = document.createRange();
        range.selectNodeContents(el);
        const words = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2);
        const box = words.length
          ? { left: Math.min(...words.map((r) => r.left)), top: Math.min(...words.map((r) => r.top)), right: Math.max(...words.map((r) => r.right)), bottom: Math.max(...words.map((r) => r.bottom)) }
          : el.getBoundingClientRect();
        const [x, w] = [box.left - origin.left, box.right - box.left];
        return [{ ...mark, x, y: box.top - origin.top, w, h: box.bottom - box.top, room: Math.min(x, origin.width - x - w) }];
      }),
    );
  }, [marks, within]);
  if (!marks.length) return null;
  return (
    <div className="marks" aria-hidden="true">
      {placed.map((mark) => (
        <div key={mark.key} className="mark" style={{ left: mark.x, top: mark.y, width: mark.w, height: mark.h }}>
          <svg width={mark.w} height={mark.h}>
            <Stroke points={shape(mark)} size={Math.max(4, Math.min(9, mark.h * 0.06))} colour={mark.colour} />
          </svg>
          {mark.note && <span className="mark__note">{mark.note}</span>}
        </div>
      ))}
    </div>
  );
}
