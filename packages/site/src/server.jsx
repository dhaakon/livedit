// Run once at build time (scripts/finish.mjs): the finished page as HTML, so
// it can be read before, or without, its script.
import { renderToString } from 'react-dom/server';
import { App } from './App.jsx';
import { createDemo } from './demo.js';
import { pageLook } from './look.js';

export function render() {
  const demo = createDemo();
  return { html: renderToString(<App demo={demo} bar={{}} />), look: pageLook(demo.read().doc) };
}
