import { createRoot } from 'react-dom/client';
import { enableShadowDOM } from 'react-stately/private/flags/flags';
import kit from 'virtual:kit-css';
import { App } from './App.jsx';
import { BASE } from './api.js';
import css from './styles.css?inline';

// The kit's controls are React Aria's, which by default assumes its elements
// are in the document: inside a shadow root it sees every press as landing on
// the host element and drops it, so buttons, checkboxes and radios go dead
// under real mouse and touch input. This flag makes it look through the
// shadow boundary. It must stay on for as long as the bar lives in one.
enableShadowDOM();

// @font-face is ignored inside a shadow root, so the bar's faces are declared
// on the document — under their own family names, so a site that ships its
// own IBM Plex is never overridden. Each file loads only when first used.
const FACES = [
  ['Sans', 300, 'normal', 'IBMPlexSans-Light'],
  ['Sans', 400, 'normal', 'IBMPlexSans-Regular'],
  ['Sans', 600, 'normal', 'IBMPlexSans-SemiBold'],
  ['Sans Condensed', 600, 'normal', 'IBMPlexSansCondensed-SemiBold'],
  ['Mono', 400, 'normal', 'IBMPlexMono-Regular'],
  ['Serif', 300, 'italic', 'IBMPlexSerif-LightItalic'],
];

function declareFonts(base) {
  if (document.getElementById('live-edits-fonts')) return;
  const style = document.createElement('style');
  style.id = 'live-edits-fonts';
  style.textContent = FACES.map(
    ([family, weight, slant, file]) =>
      `@font-face{font-family:'Live Edits Plex ${family}';font-style:${slant};font-weight:${weight};font-display:swap;src:url('${base}fonts/${file}.woff2') format('woff2')}`,
  ).join('');
  document.head.appendChild(style);
}

/**
 * Mount the bar into the page. Lives in a shadow root so the site's styles
 * and the bar's can't touch each other.
 *   theme  'light' (default) | 'dark' | 'auto' (follow the OS)
 *   fonts  false when the page already provides IBM Plex (the docs demo)
 *   reserveSpace  pad the page's bottom so the bar never covers its content
 */
export function mount({ theme = 'light', fonts = true, reserveSpace = true } = {}) {
  if (document.getElementById('live-edits-root') || /(?:^|;\s*)le_nobar=1/.test(document.cookie)) return null;
  if (fonts) declareFonts(BASE);
  const host = document.createElement('div');
  host.id = 'live-edits-root';
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = kit + css;
  shadow.appendChild(style);
  const container = document.createElement('div');
  shadow.appendChild(container);
  const root = createRoot(container);
  root.render(<App host={host} theme={theme === 'auto' ? undefined : theme} />);

  // Keep the page's last content clear of the bar, and tell the sheet and
  // toasts how tall it is. The bar is position: fixed, so watch it directly
  // (re-attaching whenever React swaps it out).
  let observed = null;
  const update = () => {
    const h = observed?.isConnected ? observed.offsetHeight : 0;
    if (reserveSpace) document.body.style.paddingBottom = `${h}px`;
    container.style.setProperty('--bar-h', `${h}px`);
  };
  const resize = new ResizeObserver(update);
  const attach = () => {
    const bar = shadow.querySelector('.le-bar');
    if (bar !== observed) {
      if (observed) resize.unobserve(observed);
      if (bar) resize.observe(bar);
      observed = bar;
    }
    update();
  };
  const mutations = new MutationObserver(attach);
  mutations.observe(shadow, { childList: true, subtree: true });
  attach();

  return () => {
    mutations.disconnect();
    resize.disconnect();
    root.unmount();
    host.remove();
    if (reserveSpace) document.body.style.paddingBottom = '';
  };
}
