import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from '@dhaakon/motion/react';
import { Part, Section, Title } from './Part.jsx';
import { arrow, Stroke } from './pen.jsx';

// Seconds from "send" to a first preview, for every change that got one on two
// live sites between 8 November and 24 December 2026. Read from livedit's own
// request log (events: queued → ready_for_preview); nothing is left out.
const TIMES = [19, 20, 22, 27, 29, 30, 30, 33, 38, 39, 39, 42, 43, 45, 46, 46, 52, 55, 55, 56, 56, 56, 58, 65, 66, 72, 77, 83, 86, 88, 89, 90, 91, 101, 108, 113, 113, 115, 134, 139, 179, 204, 217, 219, 252, 274, 330, 362, 371, 380];
const HALF = 70; // half were ready within this
const BIN = 15;
const BINS = 26; // to six and a half minutes
const MINUTES = [1, 2, 3, 4, 5, 6];

const columns = Array.from({ length: BINS }, (_, i) => TIMES.map((t, n) => ({ t, n })).filter(({ t }) => Math.floor(t / BIN) === i));
const spoken = (s) => {
  const m = Math.floor(s / 60);
  return `${m ? `${m} min ` : ''}${s % 60 || !m ? `${s % 60} s` : ''}`.trim();
};

export function Numbers() {
  const [view, inView] = useInView({ amount: 0.3, once: true });
  const still = useReducedMotion();
  const plot = useRef(null);
  const [near, setNear] = useState(null);
  const [size, setSize] = useState(null);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    watch.observe(plot.current);
    return () => watch.disconnect();
  }, []);

  // The nearest dot answers, so nobody has to hit a small one.
  const point = (e) => {
    const box = plot.current.getBoundingClientRect();
    const col = Math.max(0, Math.min(BINS - 1, Math.floor(((e.clientX - box.left) / box.width) * BINS)));
    const at = columns.map((c, i) => (c.length ? Math.abs(i - col) : Infinity));
    const i = at.indexOf(Math.min(...at));
    const step = box.width / BINS;
    const row = Math.max(0, Math.min(columns[i].length - 1, Math.floor((box.bottom - e.clientY) / step)));
    setNear(columns[i][row].n);
  };
  const keys = (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!by && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    setNear((n) => (e.key === 'Home' ? 0 : e.key === 'End' ? TIMES.length - 1 : Math.max(0, Math.min(TIMES.length - 1, (n ?? -1) + by))));
  };

  const step = size ? size.w / BINS : 0;
  const readout = near === null ? null : { x: (Math.floor(TIMES[near] / BIN) + 0.5) * step, y: (columns[Math.floor(TIMES[near] / BIN)].findIndex((d) => d.n === near) + 1) * step };
  const narrow = size && size.w < 640;
  // Down onto the seventy-second column, over the taller one beside it.
  const tip = size && [4.62 * step, size.h - step * 3.45];
  const tail = size && (narrow ? [step * 9.4, size.h - step * 11] : [step * 8.6, size.h - step * 7.4]);

  return (
    <Section id="numbers">
      <div className="split">
        <Title id="numbers-title" />
        <Part id="numbers-text" as="p" className="prose" />
      </div>
      <figure className="chart" ref={view} data-in={inView || still || undefined}>
        <div
          className="chart__plot"
          ref={plot}
          role="group"
          tabIndex={0}
          aria-label="Fifty changes by how long they took to reach a preview. Half took under 70 seconds, three in four under two minutes, and the slowest six minutes twenty. Use the arrow keys to go through them."
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setNear(null)}
          onKeyDown={keys}
          onBlur={() => setNear(null)}
        >
          {columns.map((dots, i) => (
            <div className="chart__col" key={i} aria-hidden="true">
              {dots.map(({ t, n }) => (
                <i key={n} data-half={t <= HALF || undefined} data-near={n === near || undefined} style={{ '--n': n }} />
              ))}
            </div>
          ))}
          {size && inView && (
            <svg className="chart__ink" width={size.w} height={size.h} aria-hidden="true">
              {arrow(tail, tip, [4.5 * step, tail[1] - step * 0.2]).map((points, i) => (
                <Stroke key={`${i}-${Math.round(size.w)}`} points={points} size={narrow ? 4.5 : 9} colour="var(--signal)" duration={i ? 200 : 520} delay={i ? 1500 : 1000} />
              ))}
            </svg>
          )}
          <p className="chart__note" style={size ? { left: tail[0] + (narrow ? 10 : 14), top: tail[1] } : undefined}>Half were ready within 70 seconds.</p>
          {readout && (
            <output className="chart__near" style={{ left: Math.max(56, Math.min(size.w - 56, readout.x)), bottom: readout.y + 8 }}><strong>{spoken(TIMES[near])}</strong></output>
          )}
        </div>
        <div className="chart__axis" aria-hidden="true">
          <span style={{ left: 0 }}>sent</span>
          {MINUTES.map((m) => <span key={m} style={{ left: `${((m * 60) / (BIN * BINS)) * 100}%` }}>{m}{m === 1 ? ' min' : ''}</span>)}
        </div>
        <figcaption className="chart__say">
          <p>43 of these changes were published, 35 of them right on the first preview. The other eight took one or two more notes.</p>
          <details>
            <summary>See it as a table</summary>
            <table>
              <thead><tr><th scope="col">Ready within</th><th scope="col">Changes</th></tr></thead>
              <tbody>
                {[60, 120, 180, 240, 300, 360, 420].map((limit) => (
                  <tr key={limit}><td>{limit / 60} min</td><td>{TIMES.filter((t) => t < limit).length} of {TIMES.length}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </figcaption>
      </figure>
    </Section>
  );
}
