import { useEffect, useRef, useState } from 'react';
import { createCssMotionTokens } from '@dhaakon/motion/css';
import { createCssMotionComponent, cssMotion, useReducedMotion } from '@dhaakon/motion/react';
import { motion as kitMotion } from '@dhaakon/ui/tokens';

// One timing vocabulary for the kit's own CSS transitions and for the bar's
// surfaces: 'surface.enter' (360ms), 'surface.exit' (120ms), 'feedback' (200ms).
export const motionTokens = createCssMotionTokens(kitMotion);

const REST = { opacity: 1, transform: 'none' };
export const RISE = { opacity: 0, transform: 'translateY(16px)' };
export const DROP = { opacity: 0, transform: 'translateY(-8px)' };
export const SLIDE_UP = { opacity: 1, transform: 'translateY(100%)' };
export const POP = { opacity: 0, transform: 'translateY(8px) scale(0.96)' };

/**
 * Mounts its children with an entrance, and keeps them mounted (inert, with
 * the content they last had) for the exit before removing them. The state
 * that drives `show` changes immediately; only the pixels linger.
 */
export function Presence({ show, as = 'div', from = RISE, children, ...rest }) {
  const [mounted, setMounted] = useState(show);
  const last = useRef(children);
  const showing = useRef(show);
  showing.current = show;
  if (show) last.current = children;
  if (show && !mounted) setMounted(true);
  if (!mounted) return null;
  const Tag = cssMotion[as];
  return (
    <Tag
      {...rest}
      initial="out"
      animate={show ? 'in' : 'out'}
      variants={{ in: REST, out: from }}
      transition={show ? 'surface.enter' : 'surface.exit'}
      onMotionComplete={() => {
        if (!showing.current) setMounted(false);
      }}
      inert={!show}
    >
      {last.current}
    </Tag>
  );
}

const MotionLi = createCssMotionComponent('li');

/** A list row that rises into place, a beat after the one before it. */
export function StaggerItem({ index = 0, ...rest }) {
  return (
    <MotionLi
      {...rest}
      initial={RISE}
      animate={REST}
      transition={{ duration: motionTokens['surface.enter'].duration, delay: Math.min(index, 6) * 40, easing: kitMotion.ease }}
    />
  );
}

/**
 * The record button's dot, swelling with the microphone level. The level is
 * a MotionValue written once per audio frame straight to the element, so the
 * bar never re-renders while someone is talking.
 */
export function LevelDot({ level, live }) {
  const node = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = node.current;
    if (!el || !live || reduced) return undefined;
    const stop = level.subscribe(() => {
      el.style.transform = `scale(${1 + level.get() * 0.9})`;
    });
    return () => {
      stop();
      el.style.transform = '';
    };
  }, [level, live, reduced]);
  return <span ref={node} className="le-dot" aria-hidden="true" />;
}
