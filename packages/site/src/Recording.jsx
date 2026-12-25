import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from '@dhaakon/motion/react';
import { Part, Section, Title } from './Part.jsx';

// Where each step begins in the recording, in seconds.
const STEPS = [
  { at: 0, title: 'Mark it up', text: 'A loop round the clock: “Take this out.” An arrow at the title, and a line about what should change.' },
  { at: 11.8, title: 'Check the list', text: 'The notes come back as a plain list. Rewrite a line, untick one, or answer a question.' },
  { at: 18, title: 'Look at the preview', text: 'An agent makes the change in its own copy of the site. Flip between before and after.' },
  { at: 28, title: 'Publish', text: 'It goes live as the next version. The one before is a single step back.' },
];
const LENGTH = 36.5;

export function Recording() {
  const video = useRef(null);
  const bar = useRef(null);
  const [watch, inView] = useInView({ amount: 0.35, once: false });
  const still = useReducedMotion();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stopped = useRef(false); // the visitor pressed pause: don't start it again for them

  useEffect(() => {
    const v = video.current;
    if (inView && !still && !stopped.current) v.play().catch(() => {});
    else if (!inView) v.pause();
  }, [inView, still]);

  // The bar under the picture follows the film; React only hears about a new step.
  useEffect(() => {
    if (!playing) return undefined;
    let frame;
    const draw = () => {
      const t = video.current.currentTime;
      bar.current?.style.setProperty('--at', t / LENGTH);
      setStep(STEPS.findLastIndex((s) => t >= s.at));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const toggle = () => {
    const v = video.current;
    stopped.current = !v.paused;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const go = (i) => {
    const v = video.current;
    v.currentTime = STEPS[i].at + 0.05;
    bar.current?.style.setProperty('--at', STEPS[i].at / LENGTH);
    setStep(i);
    stopped.current = false;
    if (!still) v.play().catch(() => {});
  };

  return (
    <Section id="recording" className="is-ink dhk-dark">
      <div className="split">
        <Title id="recording-title" />
        <Part id="recording-text" as="p" className="prose" />
      </div>
      <div className="film" ref={watch}>
        <figure className="film__picture">
          <video
            ref={video}
            src="./clips/livedit.mp4"
            poster="./clips/livedit.webp"
            width="1280"
            height="720"
            muted
            loop
            playsInline
            preload="none"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onClick={toggle}
            aria-label="A screen recording of livedit. A loop is drawn round the clock in a page’s header and an arrow at its title, each with a typed note. A list of two changes is approved. The changed page is compared with the one before, then published as the next version."
          />
          <button type="button" className="film__toggle" onClick={toggle}>{playing ? 'Pause the recording' : 'Play the recording'}</button>
        </figure>
        <ol className="film__steps" ref={bar}>
          {STEPS.map((s, i) => (
            <li key={s.title} data-on={i === step || undefined} style={{ '--from': s.at / LENGTH, '--to': (STEPS[i + 1]?.at ?? LENGTH) / LENGTH }}>
              <button type="button" onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}>
                <span className="film__name">{s.title}</span>
                <span className="film__text">{s.text}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <p className="vow">Nothing is built until you approve the list. <em>Nothing goes live until you say so.</em></p>
    </Section>
  );
}
