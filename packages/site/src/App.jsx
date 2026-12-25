import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DhaakonProvider } from '@dhaakon/ui';
import { useReducedMotion } from '@dhaakon/motion/react';
import { changedParts, groundOf, PARTS, penOn, TITLES } from './page.js';
import { dress } from './look.js';
import { Marks } from './pen.jsx';
import { Page, Part } from './Part.jsx';
import { Hero, Top } from './Hero.jsx';
import { Recording } from './Recording.jsx';
import { Numbers } from './Numbers.jsx';
import { Tools } from './Tools.jsx';
import { Folders } from './Folders.jsx';
import { Agents, Install } from './Setup.jsx';

const SECTION = { recording: Recording, numbers: Numbers, tools: Tools, folders: Folders, agents: Agents, install: Install };
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// How the page builds itself when it is first opened: each note is marked on
// the page, then its version is shown. The same versions stay in the bar.
const OPENING = [
  { tag: 'v1.1.0', part: 'headline', kind: 'loop' },
  { tag: 'v1.2.0', part: 'second-line', kind: 'line' },
  { tag: 'v1.3.0', part: 'button', kind: 'loop' },
  { tag: 'v1.4.0', part: null },
];

export function App({ demo, bar, opening = false }) {
  const snap = useSyncExternalStore(demo.subscribe, demo.read, demo.read);
  const site = useRef(null);
  const still = useReducedMotion();
  const [marks, setMarks] = useState([]);
  const [playing, setPlaying] = useState(false);
  const { doc } = snap;

  useBeforePaint(() => dress(document.documentElement, doc), [doc]);

  const seen = useRef(doc); // the document as last drawn, to find what a change touched

  // ---- the opening
  const replay = useRef(() => {});
  useBeforePaint(() => {
    let run = 0;
    const timers = new Set();
    const wait = (ms) => new Promise((done) => timers.add(setTimeout(done, ms)));
    const STOP = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    const finish = () => {
      run += 1;
      timers.forEach(clearTimeout);
      timers.clear();
      for (const type of STOP) window.removeEventListener(type, finish, true);
      setMarks([]);
      setPlaying(false);
      demo.show(demo.read().versions.at(-1).tag);
      seen.current = demo.read().doc; // skipping ahead is not a change to point out
      bar.ensure();
    };
    replay.current = async () => {
      const mine = ++run;
      setPlaying(true);
      demo.show('v1.0.0');
      window.scrollTo({ top: 0 });
      for (const type of STOP) window.addEventListener(type, finish, { capture: true, passive: true });
      await Promise.race([document.fonts.ready, wait(1500)]);
      await wait(900);
      for (const { tag, part, kind } of OPENING) {
        if (mine !== run) return;
        if (part) {
          setMarks([{ key: tag, part, kind, note: demo.read().versions.find((v) => v.tag === tag).said }]);
          await wait(1050);
          if (mine !== run) return;
          setMarks([]);
        }
        demo.show(tag);
        await wait(part ? 700 : 1000);
      }
      if (mine === run) finish();
    };
    if (opening) replay.current();
    else bar.mount();
    document.documentElement.classList.remove('opening');
    return () => {
      run += 1;
      timers.forEach(clearTimeout);
      for (const type of STOP) window.removeEventListener(type, finish, true);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- after a change, show where it is
  useEffect(() => {
    const before = seen.current;
    seen.current = doc;
    if (playing || before === doc) return undefined;
    const parts = changedParts(before, doc).map((id) => (PARTS[id].section ? `${id}-title` : id)).filter((id) => !TITLES[id] || !doc.parts[id]?.hidden);
    if (!parts.length) return undefined;
    const first = site.current.querySelector(`[data-edit-id="${parts[0]}"]`);
    const box = first?.getBoundingClientRect();
    const away = box && (box.bottom < 80 || box.top > innerHeight - 160);
    if (away) first.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    // Let the change itself settle before drawing round it.
    const on = setTimeout(() => setMarks(parts.slice(0, 3).map((part) => ({ key: `${part}-${Date.now()}`, part, kind: 'loop', colour: penOn(groundOf(doc, part)) }))), away ? 900 : 650);
    const off = setTimeout(() => setMarks([]), away ? 2700 : 2400);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
      setMarks([]);
    };
  }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps

  const page = useMemo(() => ({ doc, snap, demo, bar, playing, replay: () => replay.current() }), [doc, snap, demo, bar, playing]);
  return (
    <DhaakonProvider locale="en">
      <Page.Provider value={page}>
        <div className="site" ref={site} data-playing={playing || undefined}>
          <a className="skip" href="#main">Skip to the page</a>
          <Top />
          <main id="main">
            <Hero />
            {doc.order.map((id) => {
              const Content = SECTION[id];
              return <Content key={id} />;
            })}
          </main>
          <Footer />
          <Marks marks={marks} within={site} />
        </div>
      </Page.Provider>
    </DhaakonProvider>
  );
}

function Footer() {
  return (
    <Part id="footer" as="footer" className="foot">
      <div className="foot__in">
        <p className="foot__small">
          The bar on this page is the real edit bar. What answers it here is a short list of rules, not an AI, so it reads
          a few kinds of request and asks about the rest. Your changes stay in this tab and are gone when you reload. If
          you record a note here, your browser writes down what it hears, and some browsers send the sound to a web
          service for that.
        </p>
        <nav className="foot__links" aria-label="More">
          <a href="./docs/">Docs</a>
          <a href="https://www.npmjs.com/package/@dhaakon/livedit">npm</a>
          <a href="https://github.com/dhaakon/livedit">Source</a>
          <a href="https://ui.dhaakon.com">dhaakon ui</a>
          <a href="https://motion.dhaakon.com">dhaakon motion</a>
          <a href="https://dhaakon.com">dhaakon.com</a>
        </nav>
      </div>
    </Part>
  );
}
