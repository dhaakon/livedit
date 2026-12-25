import { useEffect, useState } from 'react';
import { canRecord } from '../../bar/src/recorder.js';
import { Part, Section, Title, usePage } from './Part.jsx';

const TOOLS = [
  { name: 'Talk', press: 'Record', text: 'Say what should change while you look at it. livedit writes it down with whisper.cpp, on your own machine.' },
  { name: 'Type', press: 'Type a note', text: 'The same thing, for a quiet room.' },
  { name: 'Point', press: 'Point at something', text: 'Press the thing you mean. The note carries that part of the page and a picture of it.' },
  { name: 'Show', press: 'Add a photo', text: 'Add the picture that should go there.' },
  { name: 'Draw', press: 'Draw on the page', text: 'Ring it, cross it out, or draw an arrow. The ink stays where you put it as the page scrolls.' },
];

// Browsers keep the microphone for https addresses, and some have none to give.
const SILENT = { name: 'Talk', press: 'Type a note', text: 'Say what should change while you look at it. This browser gives the page no microphone, so here it opens a note to type.' };

export function Tools() {
  const { bar } = usePage();
  const [silent, setSilent] = useState(false);
  useEffect(() => setSilent(!canRecord()), []);
  return (
    <Section id="tools">
      <div className="split">
        <Title id="tools-title" />
        <Part id="tools-text" as="p" className="prose" />
      </div>
      <ul className="tools">
        {TOOLS.map((tool) => (silent && tool.press === 'Record' ? SILENT : tool)).map((t) => (
          <li key={t.name}>
            <button type="button" onClick={() => bar.press(t.press)}>
              <span className="tools__name">{t.name}</span>
              <span className="tools__text">{t.text}</span>
              <span className="tools__go" aria-hidden="true">↘</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="fine">
        While you talk, the browser also shows what it hears. Some browsers send the sound to a web service for that.
      </p>
    </Section>
  );
}
