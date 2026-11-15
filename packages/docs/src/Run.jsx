import { useEffect, useRef, useState } from 'react';
import { Region, Transport, Tween, useMotionValue, usePlayhead, useReducedMotion, useTransport, useTransportState } from '@dhaakon/motion/react';
import { Button } from '@dhaakon/ui';

// One change, start to finish, as a looping 24fps composition: a Transport
// owns the clock, a Tween drives the playhead rule, and a Region per stage
// says which stop is lit. Pause it and the whole strip holds on that frame.
const STAGE_MS = 2400;
export const STAGES = [
  { key: 'say', title: 'Say it', detail: 'Record or type a note; point at the thing you mean.' },
  { key: 'check', title: 'Check the list', detail: 'Your notes come back as a plain-English checklist.' },
  { key: 'build', title: 'The agent builds', detail: 'Your agent edits the site in its own git worktree.' },
  { key: 'preview', title: 'Preview', detail: 'Flip between before and after on the real pages.' },
  { key: 'publish', title: 'Publish', detail: 'One tap makes it live. Step back any time.' },
];

export function Run() {
  const reduced = useReducedMotion();
  const progress = useMotionValue(0);
  const [stage, setStage] = useState(0);
  // Reduced motion: the same five stops as a still list, nothing looping.
  if (reduced) return <Strip stage={-1} />;
  return (
    <Transport frameRate={24} loop autoplay>
      <Tween target={progress} from={0} to={1} duration={STAGES.length * STAGE_MS} easing="linear" />
      {STAGES.map((s, i) => (
        <Region key={s.key} name={s.key} from={i * STAGE_MS} to={(i + 1) * STAGE_MS} onEnter={() => setStage(i)} />
      ))}
      <Strip stage={stage} progress={progress} controls={<Controls />} />
    </Transport>
  );
}

function Controls() {
  const transport = useTransport();
  const { state } = useTransportState();
  const { timecode } = usePlayhead({ fps: 12 });
  const playing = state === 'playing';
  return (
    <div className="run__controls">
      <span className="dhk-mono run__timecode" aria-hidden="true">{timecode}</span>
      <Button size="sm" variant="outline" onClick={() => (playing ? transport.pause() : transport.play())} aria-label={playing ? 'Pause the walkthrough' : 'Play the walkthrough'}>
        {playing ? 'Pause' : 'Play'}
      </Button>
    </div>
  );
}

function Strip({ stage, progress, controls }) {
  const rule = useRef(null);
  useEffect(() => {
    if (!progress) return undefined;
    const draw = () => {
      if (rule.current) rule.current.style.transform = `scaleX(${progress.get()})`;
    };
    draw();
    return progress.subscribe(draw);
  }, [progress]);
  return (
    <div className="run" role="group" aria-label="How a change travels from a note to the live site">
      <div className="run__head">
        <span className="dhk-eyebrow">One change, start to finish</span>
        {controls}
      </div>
      <div className="run__track" aria-hidden="true">{progress && <span ref={rule} className="run__rule" />}</div>
      <ol className="run__stages">
        {STAGES.map((s, i) => (
          <li key={s.key} className="run__stage" data-state={stage === -1 ? 'still' : i === stage ? 'current' : i < stage ? 'done' : 'ahead'}>
            <span className="dhk-mono run__index">{String(i + 1).padStart(2, '0')}</span>
            <span className="run__title">{s.title}</span>
            <span className="run__detail">{s.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
