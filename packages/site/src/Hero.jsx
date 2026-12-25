import { useState } from 'react';
import { Button } from '@dhaakon/ui';
import { copy } from './copy.js';
import { buttonLook, partLook } from './look.js';
import { groundOf, inkColour, isHidden, textOf, twoLines } from './page.js';
import { Part, usePage } from './Part.jsx';
import { Ringed } from './pen.jsx';
import logo from './dhaakon-logo.svg?raw';

const INSTALL = 'npm install -g @dhaakon/livedit';

function Banner() {
  const { doc } = usePage();
  if (!doc.banner) return null;
  return <Part raw id="banner" as="p" className="banner">{doc.banner}</Part>;
}

export function Top() {
  return (
    <header>
      <Banner />
      <div className="top">
        <Part id="logo" as="div" className="top__brand">
          <a href="https://dhaakon.com" aria-label="dhaakon" className="top__logo" dangerouslySetInnerHTML={{ __html: logo.replace(/<\?xml[^>]*\?>|<!--.*?-->/gs, '').replace('<svg ', '<svg fill="currentColor" aria-hidden="true" ') }} />
          <span><span className="top__slash">/</span> livedit</span>
        </Part>
        <Part id="links" as="nav" className="top__links" aria-label="Main">
          <a href="./docs/">Docs</a>
          <a href="https://www.npmjs.com/package/@dhaakon/livedit">npm ↗</a>
          <a href="https://ui.dhaakon.com" className="top__wide">UI ↗</a>
          <a href="https://motion.dhaakon.com" className="top__wide">Motion ↗</a>
        </Part>
      </div>
    </header>
  );
}

/** A headline can be rewritten into anything: keep its longest line, and then its longest word, inside the page. */
const longest = (parts) => Math.max(...parts.map((p) => p.length), 1);
const fit = (lines) => Math.min(1, 15 / longest(lines));
const LONG_WORD = 16;

function Headline() {
  const { doc } = usePage();
  if (isHidden(doc, 'headline')) return <h1 className="gone">livedit</h1>;
  const own = doc.parts.headline?.text;
  const [first, second] = own ? twoLines(own) : [textOf(doc, 'first-line'), textOf(doc, 'second-line')];
  const lines = [doc.parts['first-line']?.text ?? first, doc.parts['second-line']?.text ?? second];
  const shown = [!isHidden(doc, 'first-line') && lines[0], !isHidden(doc, 'second-line') && lines[1]];
  // The ring goes round the last word that is showing.
  const last = shown[1] ? 1 : 0;
  const ring = doc.parts.ring?.colour && inkColour(groundOf(doc, 'ring'), doc.parts.ring.colour);
  const words = (text, i) => {
    if (i !== last) return text;
    const at = text.lastIndexOf(' ') + 1;
    const [, word, end] = /^(.*?)([.!?…]*)$/.exec(text.slice(at));
    return <>{text.slice(0, at)}<span className={word.length < LONG_WORD ? 'nowrap' : undefined}><Ringed on={!isHidden(doc, 'ring')} colour={ring || undefined}>{word}</Ringed>{end}</span></>;
  };
  return (
    <Part raw id="headline" as="h1" className="headline" style={{ '--fit': fit(shown.filter(Boolean)), '--word': longest(shown.filter(Boolean).flatMap((l) => l.split(/\s+/))) }}>
      {['first-line', 'second-line'].map((id, i) => shown[i] && <Part raw key={id} id={id} as="span" className={`headline__${id}`}>{words(lines[i], i)} </Part>)}
    </Part>
  );
}

export function Hero() {
  const { doc, demo, bar } = usePage();
  const label = textOf(doc, 'button');
  return (
    <div className="hero">
      <Headline />
      {doc.photo && (
        <Part id="photo" as="figure" className="photo"><img src={doc.photo.src} alt={`The photo that came with a note: ${doc.photo.name}`} /></Part>
      )}
      <div className="hero__in">
        <div className="hero__say">
          <Part id="lead" as="p" className="lead" />
          <div className="hero__act">
            {!isHidden(doc, 'button') && (
              <span data-edit-id="button" className="part cta" style={{ ...partLook(doc, 'button'), ...buttonLook(doc) }}>
                <Button size="lg" onClick={() => bar.press('Type a note')}>{label}</Button>
              </span>
            )}
            <Part id="command" as="span" className="command"><Command /></Part>
          </div>
          <Part id="suggestions" className="try">
            <p>Or hand it a note. This page is a demo: a list of rules answers, not an AI.</p>
            <ul>
              {['Go dark', 'Make the headline orange', 'Put “Open late” across the top', 'Make it pop'].map((said) => (
                <li key={said}>
                  <button type="button" onClick={async () => { demo.say(said); await bar.press(/^\d+ notes?$/); }}>“{said}”</button>
                </li>
              ))}
            </ul>
          </Part>
        </div>
        <Versions />
      </div>
    </div>
  );
}

function Command() {
  const [copied, setCopied] = useState(false);
  const press = async () => {
    if (!(await copy(INSTALL))) return; // it can still be selected
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button type="button" className="command__copy" onClick={press} aria-label={copied ? 'Copied' : `Copy: ${INSTALL}`}>
      <code>{INSTALL}</code>
      <span aria-hidden="true">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

const STAGE = {
  summarizing: 'Reading the note',
  awaiting_review: 'Check the list',
  implementing: 'Making the change',
  building: 'Making the change',
  needs_answers: 'Has a question',
  ready_for_preview: 'Ready to look at',
  publishing: 'Making it live',
};

/** This page's versions, newest last, and the change that is on its way. */
function Versions() {
  const { snap, demo, bar, playing, replay } = usePage();
  const waiting = snap.requests.filter((r) => STAGE[r.status]).reverse();
  const showing = snap.viewing === 'live' ? snap.live : snap.viewing;
  const on = snap.versions.findIndex((v) => v.tag === showing);
  return (
    <Part id="versions" as="div" className="log">
      <p className="log__head">This page, one note at a time. Press any of them to go back to it.</p>
      <ol>
        {snap.versions.slice(-7).map((v) => (
          <li key={v.tag} data-ahead={playing && snap.versions.indexOf(v) > on ? '' : undefined}>
            <button type="button" aria-current={v.tag === showing ? 'true' : undefined} onClick={() => demo.show(v.tag)}>
              <span className="log__tag">{v.tag}</span>
              <span className="log__said">{v.said ? v.said.replace(/[“”]/g, (q) => (q === '“' ? '‘' : '’')).replace(/^(.*)$/s, '“$1”') : 'The first version'}</span>
              <span className="log__live">{v.tag === snap.live ? 'live' : ''}</span>
            </button>
          </li>
        ))}
        {waiting.map((r) => (
          <li key={r.id} className="log__next">
            <button type="button" onClick={() => bar.press(/need|Working|^Changes$/)}>
              <span className="log__tag">#{r.id}</span>
              <span className="log__said">{r.said ? `“${r.said.replace(/[“”]/g, (q) => (q === '“' ? '‘' : '’'))}”` : 'A marked-up page'}</span>
              <span className="log__live">{STAGE[r.status]}</span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="log__again" onClick={replay} disabled={playing}>Watch it happen again</button>
    </Part>
  );
}
