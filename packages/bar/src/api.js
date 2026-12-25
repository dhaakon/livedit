// Talks to the live-edits daemon. By default the API base is wherever this
// script was loaded from: a hosted preview's nginx serves /_live-edits/bar.js
// (the daemon's default project), and /_live-edits/p/<project>/bar.js scopes
// it to one project. A host that injects the bar some other way (a browser
// extension, a dev-server plugin) calls configure() before mount instead.
function scriptBase() {
  try {
    const src = document.currentScript?.src;
    if (src) return new URL('.', src).pathname;
  } catch {
    /* fall through */
  }
  return '/_live-edits/';
}

export let BASE = scriptBase();
let transportFetch = (...args) => fetch(...args);
let customEvents = null;
let customNavigate = null;
let customView = null;
/** Whoever does the work, as the bar's buttons and messages name them. */
export let agentName = 'Claude';

/**
 * Override how the bar reaches the daemon. `base` must end with "/".
 * A host without a real daemon behind a URL (the docs demo, a browser
 * extension) can also supply `events(onMessage) => stop` in place of the
 * event stream, and `navigate(target, path)` / `viewing()` in place of the
 * preview cookie and redirect. `agent` names whoever does the work, where that
 * is not Claude: "Send to Codex", "Send to the demo".
 */
export function configure({ base, fetch: customFetch, events, navigate, viewing, agent } = {}) {
  if (base) BASE = base.endsWith('/') ? base : `${base}/`;
  if (customFetch) transportFetch = customFetch;
  if (events) customEvents = events;
  if (navigate) customNavigate = navigate;
  if (viewing) customView = viewing;
  if (agent) agentName = agent;
}

const TOKEN_KEY = 'live-edits-token';

function readToken() {
  try {
    const fromUrl = new URLSearchParams(location.search).get('edit');
    if (fromUrl) {
      localStorage.setItem(TOKEN_KEY, fromUrl);
      const url = new URL(location.href);
      url.searchParams.delete('edit');
      history.replaceState(history.state, '', url);
    }
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

let token = readToken();

export function setToken(value) {
  token = value.trim();
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* private mode: keep it for this page only */
  }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const res = await transportFetch(BASE + 'api/' + path, {
    method,
    headers: { 'X-Live-Edits-Token': token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Something went wrong (${res.status}).`, res.status);
  return data;
}

export function subscribe(onMessage) {
  if (customEvents) return customEvents(onMessage);
  let source;
  let retry;
  const open = () => {
    source = new EventSource(`${BASE}api/events?token=${encodeURIComponent(token)}`);
    source.onmessage = (e) => {
      try {
        onMessage(JSON.parse(e.data));
      } catch {
        /* ignore malformed */
      }
    };
    source.onerror = () => {
      source.close();
      retry = setTimeout(open, 3000);
    };
  };
  open();
  return () => {
    clearTimeout(retry);
    source?.close();
  };
}

/** Switch what this browser sees (live / a version / a request preview). */
export function view(target, path = location.pathname) {
  if (customNavigate) return customNavigate(target, path);
  location.href = `${BASE}view?target=${encodeURIComponent(target)}&path=${encodeURIComponent(path)}`;
}

export function currentView() {
  if (customView) return customView();
  const m = /(?:^|;\s*)le_view=([^;]+)/.exec(document.cookie);
  return m ? decodeURIComponent(m[1]) : 'live';
}

/**
 * Where a sketch image is. The daemon gives `api/sketches/<file>` paths
 * (an <img> can't send the token header, so it rides in the query); a host
 * without a daemon (the docs demo) may hand back blob: or absolute URLs.
 */
export function sketchUrl(path) {
  if (!path) return '';
  if (/^(blob:|data:|https?:|\/)/.test(path)) return path;
  const rel = path.includes('/') ? path : `api/sketches/${encodeURIComponent(path)}`;
  return `${BASE}${rel}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}
