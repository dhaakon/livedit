import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MotionValue } from '@dhaakon/motion';
import { Marker, Track, Transport, usePlayheadValue } from '@dhaakon/motion/react';
import { ACTS, EDITS, FPS, HITS, INSTALL, levelAt, sceneAt, STAGE, STATIONS, TAGLINE, TRACKS } from './script.js';
import logoSvg from './dhaakon-logo.svg?raw';
import './film.css';

// The dhaakon signature, as drawn (one path). Inlined so it takes the card's colour.
const LOGO = logoSvg.slice(logoSvg.indexOf('<svg'));

/**
 * The film: one 60fps Transport, one Track per moving quantity, and a stage
 * that only ever reads them. `children` (player controls, the export hook)
 * render inside the Transport, so they can reach it with useTransport().
 */
export function Film({ children, loop = false }) {
  const values = useMemo(
    () => Object.fromEntries(Object.entries(TRACKS).map(([name, keyframes]) => [name, new MotionValue(keyframes[0].value)])),
    [],
  );
  return (
    <Transport frameRate={FPS} snap loop={loop} autoplay={false} respectReducedMotion={false}>
      {/* at={0}: without a position, each item would start where the last one ends. */}
      {Object.entries(TRACKS).map(([name, keyframes]) => (
        <Track key={name} name={name} target={values[name]} keyframes={keyframes} at={0} />
      ))}
      {ACTS.map((act) => (
        <Marker key={act.name} name={act.name} at={act.at} />
      ))}
      <Stage values={values} />
      {children}
    </Transport>
  );
}

/** The stepped part of the picture, re-rendered only when it actually changes. */
function useScene() {
  const playhead = usePlayheadValue();
  const [scene, setScene] = useState(() => sceneAt(playhead.get()));
  const shown = useRef(JSON.stringify(scene));
  useEffect(
    () =>
      playhead.subscribe(() => {
        const next = sceneAt(playhead.get());
        const key = JSON.stringify(next);
        if (key === shown.current) return;
        shown.current = key;
        // Synchronously, so a captured frame never shows last frame's text.
        flushSync(() => setScene(next));
      }),
    [playhead],
  );
  return scene;
}

function Stage({ values }) {
  const stage = useRef(null);
  const frame = useRef(null);
  const playhead = usePlayheadValue();
  const scene = useScene();

  // Tracks → CSS custom properties, once per tick, with no React render. The
  // stylesheet does the rest with calc() and color-mix().
  useEffect(() => {
    const el = stage.current;
    const stops = Object.entries(values).map(([name, value]) => {
      const write = () => el.style.setProperty(`--${name}`, String(value.get()));
      write();
      return value.subscribe(write);
    });
    const level = () => {
      el.style.setProperty('--level', levelAt(playhead.get()).toFixed(3));
      el.style.setProperty('--t', String(Math.round(playhead.get()))); // for the banner's crawl
    };
    level();
    stops.push(playhead.subscribe(level));
    return () => stops.forEach((stop) => stop());
  }, [values, playhead]);

  // The stage is always 1920×1080; it is scaled to whatever box it is given.
  useEffect(() => {
    const fit = () => {
      if (frame.current && stage.current) stage.current.style.setProperty('--fit', String(frame.current.clientWidth / STAGE.width));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const edit = EDITS[scene.edit];
  return (
    <div className="fm-frame" ref={frame}>
      <div className="fm-stage dhk-root dhk-light" ref={stage} aria-hidden="true">
        <div className="fm-window">
          <div className="fm-chrome">
            <span className="fm-chrome__dots"><i /><i /><i /></span>
            <span className="fm-chrome__url dhk-mono">acme.studio</span>
            <span className="fm-chrome__state dhk-mono">{scene.version} · live</span>
          </div>

          <div className="fm-viewport">
            <FakeSite />
            <div className="fm-before"><FakeSite /></div>
            <div className="fm-divider">
              <span className="dhk-mono">v1.0.0</span>
              <span className="dhk-mono">v1.1.0</span>
            </div>

            <div className="fm-voice">
              <span className="fm-wave">{[0.9, 0.5, 1, 0.65, 0.85, 0.45, 0.75].map((w, i) => <i key={i} style={{ '--w': w }} />)}</span>
              <span className="fm-voice__text">{scene.caption}<span className="fm-caret" /></span>
            </div>

            <div className="fm-toast">
              <span className="dhk-eyebrow">Got it</span>
              <span><span className="dhk-mono">v1.1.0</span> is live. Step back any time.</span>
            </div>

            <div className="fm-sheet">
              <div className="fm-sheet__head">
                <span className="dhk-eyebrow">Acme Studio</span>
                <span className="fm-sheet__title">Changes</span>
              </div>
              <div className="fm-card">
                <div className="fm-card__meta">
                  <strong>Change #{scene.publishing ? 3 : scene.edit + 1}</strong>
                  <span className={scene.status === 'Published' ? 'dhk-badge dhk-badge--success' : 'dhk-badge dhk-badge--accent'}>{scene.status}</span>
                </div>
                <ol className="fm-steps">
                  {['Notes', 'Check', 'Build', 'Preview', 'Live'].map((name, i) => (
                    <li key={name} data-state={i < scene.step ? 'done' : i === scene.step ? 'now' : 'next'}>{name}</li>
                  ))}
                </ol>
                {scene.publishing ? (
                  <>
                    <ul className="fm-list">
                      {EDITS.map((e) => <li key={e.key}><Tick on />{e.item}</li>)}
                    </ul>
                    <div className="fm-actions">
                      <span className="dhk-btn dhk-btn--outline">Preview</span>
                      <span className="dhk-btn dhk-btn--primary fm-publish">Publish</span>
                      <span className="dhk-btn dhk-btn--outline">Not quite</span>
                    </div>
                  </>
                ) : (
                  <>
                    <ul className="fm-list">
                      <li><Tick on={scene.ticked} box />{edit.item}</li>
                    </ul>
                    <div className="fm-build">
                      <span className="dhk-mono">claude -p · worktree change-{scene.edit + 1}</span>
                      <span className="fm-build__bar"><i /></span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="fm-bar">
              <span className={scene.listening ? 'dhk-btn dhk-btn--primary fm-rec' : 'dhk-btn dhk-btn--outline fm-rec'}>
                <i className="fm-dot" />{scene.listening ? 'Stop' : 'Record'}
              </span>
              <span className="fm-tools">
                <span className="dhk-btn dhk-btn--outline">Type</span>
                <span className="dhk-btn dhk-btn--outline fm-point">Point</span>
                <span className="dhk-btn dhk-btn--outline">Photo</span>
              </span>
              <span className="fm-chip dhk-mono">{edit.target}</span>
              {scene.notes > 0 && <span className="dhk-btn dhk-btn--outline">{scene.notes} note{scene.notes > 1 ? 's' : ''}</span>}
              <span className="fm-bar__version">
                <span className="dhk-btn dhk-btn--outline"><span className="dhk-mono">{scene.version}</span>&nbsp;&nbsp;Latest</span>
              </span>
            </div>
          </div>
        </div>

        <svg className="fm-cursor" viewBox="0 0 28 28" width="34" height="34">
          <circle className="fm-cursor__ring" cx="5" cy="4" r="12" />
          <path d="M5 4v17l4.600-4.400 3.100 7.200 2.800-1.200-3.100-7.100H19z" />
        </svg>

        <div className="fm-how">
          <div className="fm-how__head">
            <span className="dhk-eyebrow">How it works</span>
            <span className="fm-how__title">Five handoffs. No meetings.</span>
          </div>
          <div className="fm-rail"><i /></div>
          <ol className="fm-stations">
            {STATIONS.map((station, i) => (
              <li key={station.key} className="fm-station" style={{ '--h': `var(--h${i + 1})` }} data-now={scene.station === i || undefined}>
                <span className="dhk-mono fm-station__index">{String(i + 1).padStart(2, '0')}</span>
                <span className="fm-station__name">{station.name}</span>
                <span className="dhk-mono fm-station__tech">{station.tech}</span>
                <div className="fm-vignette">{VIGNETTES[station.key]}</div>
                <span className="fm-station__caption">{station.caption}</span>
              </li>
            ))}
          </ol>
          <div className="fm-how__foot">Your repository. Your machine. <em>Your history.</em></div>
        </div>

        <div className="fm-card-full fm-intro">
          <span className="fm-forget fm-forget--1"><span>Forget Lovable.</span></span>
          <span className="fm-forget fm-forget--2"><span>Forget Squarespace.</span></span>
          <span className="fm-era">This is creating in the<br /><em>agentic era.</em></span>
        </div>
        <div className="fm-card-full fm-outro">
          <span className="dhk-eyebrow fm-outro__late">Made in New York City</span>
          {/* The city's line is "If you see something, say something." Here it runs the other way. */}
          <span className="fm-card-full__title fm-words">
            <span className="fm-words__line"><span style={{ '--i': 0 }}>Say</span><span style={{ '--i': 1 }}>something.</span></span>
            <span className="fm-words__line fm-words__line--see"><span style={{ '--i': 2 }}>See</span><span style={{ '--i': 3 }}>something.</span></span>
          </span>
          <span className="fm-card-full__sub fm-outro__late">livedit. {TAGLINE} Four sentences, one publish, no meetings.</span>
        </div>

        <div className="fm-card-full fm-end">
          <span className="fm-logo fm-end__logo" dangerouslySetInnerHTML={{ __html: LOGO }} />
          <span className="fm-end__install dhk-mono"><i>$</i>{INSTALL}</span>
        </div>

        <div className="fm-card-full fm-presents dhk-dark">
          <div className="fm-curtain">
            <span className="fm-logo fm-logo--first" dangerouslySetInnerHTML={{ __html: LOGO }} />
            <div className="fm-roles">
              {/* Long roles are set a little smaller so every one fits the frame. */}
              {HITS.map((word, i) => (
                <span key={word} className="fm-role" style={{ '--i': i, fontSize: Math.min(214, Math.floor(1700 / (word.length * 0.435))) }}>{word}</span>
              ))}
            </div>
            <span className="fm-curtain__bar"><i /></span>
          </div>

          <span className="fm-lived">
            <span>I lived it.</span>
            <span>So I built it.</span>
          </span>

          <span className="fm-presents__title">
            live<span className="fm-presents__cut">-e</span>dit
          </span>
        </div>
      </div>
    </div>
  );
}

const Tick = ({ on, box }) => (
  <span className={box ? 'fm-tick fm-tick--box' : 'fm-tick'} data-on={on || undefined}>
    <svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 8.500l3.500 3.500 6.500-8" /></svg>
  </span>
);

/** One reveal line inside a station; lines appear in order as the station's progress runs 0 → 1. */
const L = ({ i, n = 5, className = '', children }) => (
  <span className={`fm-line ${className}`} style={{ '--i': i, '--n': n }}>{children}</span>
);

const VIGNETTES = {
  note: (
    <>
      <L i={0}><span className="fm-wave fm-wave--small">{[0.9, 0.5, 1, 0.65, 0.85, 0.45, 0.75, 0.6, 0.95].map((w, i) => <i key={i} style={{ '--w': w }} />)}</span></L>
      <L i={1} className="fm-kv"><b>audio</b> note.webm · 4.2s</L>
      <L i={2} className="fm-kv"><b>pointed</b> h1 · headline</L>
      <L i={3} className="fm-kv"><b>route</b> /</L>
      <L i={4} className="fm-kv"><b>photo</b> none</L>
    </>
  ),
  whisper: (
    <>
      <L i={0} className="fm-kv"><b>in</b> note.webm</L>
      <L i={1} className="fm-quote">“Make the headline huge.</L>
      <L i={2} className="fm-quote">And say what we</L>
      <L i={3} className="fm-quote">actually do.”</L>
      <L i={4} className="fm-kv"><b>out</b> transcript · ready</L>
    </>
  ),
  summary: (
    <>
      <L i={0} n={6} className="fm-code">{'{ "items": [{'}</L>
      <L i={1} n={6} className="fm-code">{'  "owner_summary":'}</L>
      <L i={2} n={6} className="fm-code fm-code--hot">{'   "Headline: far larger…",'}</L>
      <L i={3} n={6} className="fm-code">{'  "kind": "copy",'}</L>
      <L i={4} n={6} className="fm-code">{'  "confidence": "high" }],'}</L>
      <L i={5} n={6} className="fm-code">{'  "questions": [] }'}</L>
    </>
  ),
  build: (
    <>
      <L i={0} n={6} className="fm-code">$ git worktree add -b edit/0001</L>
      <L i={1} n={6} className="fm-code fm-code--minus">- Welcome to our website</L>
      <L i={2} n={6} className="fm-code fm-code--plus">+ We make brands impossible…</L>
      <L i={3} n={6} className="fm-code">$ git commit</L>
      <L i={4} n={6} className="fm-code fm-code--dim">  Live-Edit-Request: 0001</L>
      <L i={5} n={6} className="fm-kv"><b>preview</b> previews/req-1/</L>
    </>
  ),
  release: (
    <>
      <L i={0} className="fm-tag">v1.0.0</L>
      <L i={1} className="fm-tag fm-tag--live">v1.1.0 · live</L>
      <L i={2} className="fm-code">current → releases/v1.1.0</L>
      <L i={3} className="fm-code fm-code--dim">step back:</L>
      <L i={4} className="fm-code fm-code--dim">current → releases/v1.0.0</L>
    </>
  ),
};

const WORK = ['Kiln Coffee', 'Northlight', 'Okapi Records', 'Field & Fen', 'Parallel', 'Sundial'];

/** The site being edited. It reads --p1…--p3 (how far each edit has landed) and nothing else. */
function FakeSite() {
  return (
    <div className="fs">
      <div className="fs-banner">
        <div className="fs-banner__crawl">
          {Array.from({ length: 8 }, (_, i) => <span key={i}>New work out now <b>↗</b> Kiln Coffee rebrand <b>↗</b> Spring 2027 bookings open <b>↗</b></span>)}
        </div>
      </div>
      <span className="fs-pick fs-pick--4"><b className="dhk-mono">header · banner</b></span>
      <div className="fs-nav">
        <span className="fs-logo"><i />Acme Studio</span>
        <span className="fs-links"><span>Work</span><span>About</span><span>Contact</span></span>
      </div>
      <div className="fs-hero">
        <div className="fs-h1">
          <span className="fs-h1__old">Welcome to our website</span>
          <span className="fs-h1__new">We make brands <em>impossible</em> to ignore.</span>
        </div>
        <div className="fs-sub">
          <span className="fs-sub__old">We are a company that does design and other things. Please contact us for more information.</span>
          <span className="fs-sub__new">Identity, packaging and motion for people with something to say.</span>
        </div>
        <span className="fs-pick fs-pick--1"><b className="dhk-mono">h1 · headline</b></span>
      </div>
      <div className="fs-work">
        <div className="fs-work__old"><span>image</span><span>image</span><span>image</span></div>
        <div className="fs-work__new">
          {WORK.map((name, i) => (
            <div className="fs-tile" key={name} style={{ '--i': i }}>
              <div className={`fs-art fs-art--${i + 1}`}><i /><i /><i /></div>
              <span className="dhk-mono">{String(i + 1).padStart(2, '0')}</span>
              <span>{name}</span>
            </div>
          ))}
        </div>
        <span className="fs-pick fs-pick--3"><b className="dhk-mono">section · work</b></span>
      </div>
      <span className="fs-pick fs-pick--2"><b className="dhk-mono">body · page</b></span>
    </div>
  );
}
