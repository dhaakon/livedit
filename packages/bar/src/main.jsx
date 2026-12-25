import { configure } from './api.js';
import { mount } from './mount.jsx';

// Injected into the page by a host — today a hosted preview's nginx
// (LIVE-EDITS.md §2.1); later the browser extension or a dev-server plugin.
// A host can set window.__LIVE_EDITS_CONFIG__ = { base, theme, agent } before the
// script runs to point the bar at a particular daemon/project and pick its
// theme ('light' by default, 'dark', or 'auto' to follow the OS).
const config = window.__LIVE_EDITS_CONFIG__ ?? {};
if (window.__LIVE_EDITS_CONFIG__) configure(config);

export { configure, mount };

const start = () => mount({ theme: config.theme });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
