import { useEffect, useRef } from 'react';
import { usePlayhead, useReducedMotion, useTransport, useTransportState } from '@dhaakon/motion/react';
import { Button } from '@dhaakon/ui';
import { ACTS, DURATION, FPS } from './script.js';
import './player.css';

const FRAMES = Math.round((DURATION / 1000) * FPS);

/**
 * Transport controls for the film: play, step a frame, scrub. `active` says
 * whether the film is on screen; it starts itself the first time it is,
 * unless the visitor prefers reduced motion (then it waits to be asked).
 */
export function Player({ active }) {
  const transport = useTransport();
  const { state } = useTransportState();
  const { timecode, time, frame } = usePlayhead({ fps: FPS });
  const reduced = useReducedMotion();
  const playing = state === 'playing';
  const wanted = useRef(!reduced);

  useEffect(() => {
    if (active && wanted.current) transport.play();
    if (!active) transport.pause();
  }, [active, transport]);

  const toggle = () => {
    wanted.current = !playing;
    if (playing) transport.pause();
    else transport.play();
  };
  const step = (by) => {
    wanted.current = false;
    transport.step(by);
  };
  const seekTo = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    transport.seek(Math.min(DURATION, Math.max(0, ((event.clientX - box.left) / box.width) * DURATION)));
  };
  const act = ACTS.findLast((a) => a.at <= time) ?? ACTS[0];

  return (
    <div className="player">
      <div className="player__row">
        <Button size="sm" variant="primary" onClick={toggle}>{playing ? 'Pause' : 'Play'}</Button>
        <Button size="sm" variant="outline" onClick={() => step(-1)} aria-label="Back one frame">−1f</Button>
        <Button size="sm" variant="outline" onClick={() => step(1)} aria-label="Forward one frame">+1f</Button>
        <span className="player__act dhk-eyebrow">{act.name}</span>
        <span className="player__time dhk-mono">{timecode} · f{String(frame).padStart(3, '0')}/{FRAMES} · {FPS}fps</span>
      </div>
      <div
        className="player__scrub"
        role="slider"
        tabIndex={0}
        aria-label="Film position"
        aria-valuemin={0}
        aria-valuemax={FRAMES}
        aria-valuenow={frame}
        aria-valuetext={`${act.name}, ${timecode}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          wanted.current = false;
          transport.pause();
          seekTo(event);
        }}
        onPointerMove={(event) => event.buttons === 1 && seekTo(event)}
        onKeyDown={(event) => {
          const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -FPS, PageUp: FPS }[event.key];
          if (by) { event.preventDefault(); step(by); }
          if (event.key === 'Home') { event.preventDefault(); transport.pause(); transport.seek(0); }
          if (event.key === ' ') { event.preventDefault(); toggle(); }
        }}
      >
        <span className="player__fill" style={{ transform: `scaleX(${time / DURATION})` }} />
        {ACTS.map((a) => (
          <span key={a.name} className="player__mark" style={{ left: `${(a.at / DURATION) * 100}%` }} data-on={a === act || undefined}>
            <span className="dhk-mono">{a.name}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
