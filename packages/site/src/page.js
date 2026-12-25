// This page as data. A version is one of these documents and a change is a
// list of operations on it, so stepping between versions, previewing and
// publishing are real here: nothing is a picture of a change.

/**
 * What can be changed, by data-edit-id. `name` is what the checklist calls it,
 * `words` are the other things people call it. `section` parts can be moved.
 * `is` is how it looks before anyone asks, where that differs from PLAIN
 * below; null means a mixture, so any answer changes something.
 */
export const PARTS = {
  headline: { name: 'the headline', words: ['headline', 'main title', 'title', 'main heading', 'heading', 'h1', 'big text', 'big words'], lines: ['first-line', 'second-line'], big: true },
  'first-line': { name: 'the first line', words: ['first line', 'top line'], big: true },
  'second-line': { name: 'the second line', words: ['second line', 'bottom line', 'last line'], big: true },
  ring: { name: 'the ring', words: ['ring', 'circle', 'loop'] },
  photo: { name: 'the photo', words: ['photo', 'picture', 'image'] },
  banner: { name: 'the banner', words: ['banner', 'announcement', 'strip at the top'], is: { align: 'center' } },
  lead: { name: 'the introduction', words: ['introduction', 'intro', 'opening text', 'paragraph', 'description', 'subtitle', 'body text'] },
  button: { name: 'the button', words: ['main button', 'button', 'call to action'], is: { weight: null } },
  command: { name: 'the install command', words: ['install command', 'npm command', 'npm line'], is: { face: 'mono' } },
  suggestions: { name: 'the suggestions', words: ['suggestions', 'examples'], plural: true, is: { face: null, colour: null } },
  versions: { name: 'the list of versions', words: ['list of versions', 'version list', 'versions'], is: { face: null, weight: null, colour: null } },
  logo: { name: 'the logo', words: ['logo', 'wordmark'], is: { face: 'mono', caps: true } },
  links: { name: 'the links at the top', words: ['links at the top', 'top links', 'navigation', 'nav', 'menu'], plural: true },

  recording: { name: 'the recording', words: ['recording section', 'recording', 'video', 'film', 'clip'], section: true },
  'recording-title': { name: 'the heading over the recording', big: true },
  'recording-text': { name: 'the text beside the recording' },
  numbers: { name: 'the chart', words: ['chart section', 'numbers section', 'chart', 'graph', 'numbers', 'statistics', 'stats'], section: true },
  'numbers-title': { name: 'the heading over the chart', big: true },
  'numbers-text': { name: 'the text beside the chart' },
  tools: { name: 'the tools', words: ['tools section', 'list of tools', 'tools'], section: true, plural: true },
  'tools-title': { name: 'the heading over the tools', big: true },
  'tools-text': { name: 'the text beside the tools' },
  folders: { name: 'the folders', words: ['folders section', 'folders', 'git section', 'repository section', 'files section'], section: true, plural: true },
  'folders-title': { name: 'the heading over the folders', big: true },
  'folders-text': { name: 'the text beside the folders' },
  agents: { name: 'the agents', words: ['agents section', 'agent section', 'agents', 'models section', 'models'], section: true, plural: true },
  'agents-title': { name: 'the heading over the agents', big: true },
  'agents-text': { name: 'the text beside the agents' },
  install: { name: 'the install section', words: ['install section', 'install steps', 'install instructions', 'installation', 'instructions', 'setup section', 'setup'], section: true },
  'install-title': { name: 'the heading over the install section', big: true },
  'install-text': { name: 'the text beside the install section' },
  footer: { name: 'the footer', words: ['footer', 'bottom of the page'], is: { colour: null } },
};

export const SECTIONS = Object.keys(PARTS).filter((id) => PARTS[id].section);
// A section and its heading are set in two faces.
for (const id of SECTIONS) {
  PARTS[id].is = { face: null, weight: id === 'folders' ? null : 'light' };
  PARTS[`${id}-title`].is = { face: null };
}
/** Only text can be lined up; a button or a logo stays where the layout has it. */
export const LINES_UP = (id) => !['button', 'command', 'suggestions', 'versions', 'logo', 'links', 'ring', 'photo'].includes(id);
/** These take a colour as their background; everything else takes it as ink. */
export const WEARS_COLOUR = (id) => id === 'button' || id === 'banner' || Boolean(PARTS[id]?.section);

/** Section headings: two lines, the second in the serif italic. */
export const TITLES = {
  'recording-title': ['Here is', 'a real one.'],
  'numbers-title': ['About a minute', 'from yes to preview.'],
  'tools-title': ['Say it', 'however it comes out.'],
  'folders-title': ['Every change', 'is a commit.'],
  'agents-title': ['Bring the agent', 'you already use.'],
  'install-title': ['Put it', 'on your site.'],
};

/** What the parts say before anyone changes them. The page renders from these. */
export const TEXTS = {
  'first-line': 'Say it.',
  'second-line': 'See it change.',
  lead: 'An edit bar for the website you already have. Say what should change, and an agent changes it in your own repository. You see it before anyone else does.',
  button: 'Change this page',
  'recording-text': 'dhaakon edits its own 2026 review with livedit. These are two of those edits, made again on a copy of the page. Only the waiting is shortened.',
  'numbers-text': 'Each dot is a real change on one of two live websites, made with Claude Code. It shows how long the agent took to get from an approved list to a preview.',
  'tools-text': 'Press one. It opens in the bar at the bottom of this page.',
  'folders-text': 'This is what livedit keeps in your repository, following what you do here. Publishing adds a version, and “current” says which one visitors get. That is why stepping back is instant.',
  'agents-text': 'Claude Code does the work unless you say otherwise. Codex and models on your own machine work too, and every site can have its own.',
  'install-text': 'livedit runs on your own computer or server, next to the site’s git repository. Today it works for sites built with Vite.',
  ...Object.fromEntries(Object.entries(TITLES).map(([id, lines]) => [id, lines.join(' ')])),
};

/** Page colours, and the same names as ink on a light and on a dark page. */
export const COLOURS = {
  white: { page: '#ffffff', onLight: '#ffffff', onDark: '#ffffff' },
  paper: { page: '#f0eee8', onLight: '#f0eee8', onDark: '#f0eee8' },
  dark: { page: '#101010', onLight: '#101010', onDark: '#101010' },
  orange: { page: '#ff5a1f', onLight: '#e6480f', onDark: '#ff5a1f' },
  yellow: { page: '#d9ff43', onLight: '#d9ff43', onDark: '#d9ff43' },
  red: { page: '#c22b1c', onLight: '#c22b1c', onDark: '#ff6b57' },
  pink: { page: '#ffb3c7', onLight: '#c93a6b', onDark: '#ff9dbb' },
  green: { page: '#17633e', onLight: '#1f7a4d', onDark: '#4fd18b' },
  blue: { page: '#2452dc', onLight: '#2452dc', onDark: '#7c9dff' },
  violet: { page: '#6a3de8', onLight: '#6a3de8', onDark: '#a98bff' },
  grey: { page: '#c9c7c0', onLight: '#6b6a64', onDark: '#a9a79f' },
};

const INK = '#101010';
const PAPER = '#f0eee8';

const channel = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** The ink that reads best on a colour. */
export const inkOn = (hex) => (contrast(hex, INK) >= contrast(hex, PAPER) ? INK : PAPER);
export const isDark = (doc) => inkOn(COLOURS[doc.page].page) === PAPER;
/** What is behind a part: its section's own colour, or the page's. The recording sits on ink. */
export function groundOf(doc, id) {
  const section = SECTIONS.find((s) => id === s || id.startsWith(`${s}-`));
  const own = section && doc.parts[section]?.colour;
  if (own) return COLOURS[own].page;
  return section === 'recording' ? INK : COLOURS[doc.page].page;
}
/** A named colour as ink on a background. */
export const inkColour = (ground, name) => COLOURS[name][inkOn(ground) === PAPER ? 'onDark' : 'onLight'];
/** The pen's orange where it shows, plain ink where it would not. */
export const penOn = (ground) => (contrast(COLOURS.orange.page, ground) >= 2.4 ? COLOURS.orange.page : inkOn(ground));
/** The same for small filled things, which need a little more contrast. */
export const signalOn = (ground) => (contrast(inkColour(ground, 'orange'), ground) >= 3 ? inkColour(ground, 'orange') : inkOn(ground));

/** The first version: the words, and nothing done to them yet. */
export const START = {
  page: 'white',
  banner: '',
  photo: null,
  order: SECTIONS,
  parts: {
    headline: { size: -5, weight: 'bold' },
    button: { colour: 'dark' },
    ring: { hidden: true },
  },
};

const SMALLEST = -6;
const LARGEST = 3;
const clampSize = (n) => Math.max(SMALLEST, Math.min(LARGEST, n));
export const scaleOf = (part) => 1.25 ** (part?.size ?? 0);

export const isHidden = (doc, id) => (id === 'banner' ? !doc.banner : id === 'photo' ? !doc.photo : Boolean(doc.parts[id]?.hidden));

/** What a part says now, for "change X to Y". The headline is its two lines. */
export function textOf(doc, id) {
  if (id === 'banner') return doc.banner;
  if (id === 'headline') return doc.parts.headline?.text ?? PARTS.headline.lines.map((line) => textOf(doc, line)).filter(Boolean).join(' ');
  return doc.parts[id]?.text ?? TEXTS[id] ?? '';
}

/** Two lines out of one text: at the end of a sentence if there is one, else about halfway. */
export function twoLines(text) {
  const sentence = /^(.+?[.!?])\s+(.+)$/.exec(text);
  if (sentence) return [sentence[1], sentence[2]];
  const words = text.split(' ');
  if (words.length < 2) return [text, ''];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}

/** Which parts look different between two documents, to show a visitor where to look. */
export function changedParts(before, after) {
  const parts = [];
  for (const id of ['banner', 'photo']) if (before[id] !== after[id] && after[id]) parts.push(id);
  for (const id of new Set([...Object.keys(before.parts), ...Object.keys(after.parts)])) {
    if (JSON.stringify(before.parts[id]) !== JSON.stringify(after.parts[id]) && !isHidden(after, id) && id !== 'ring') parts.push(id);
  }
  const from = (id) => before.order.indexOf(id);
  const moved = after.order.map((id, i) => [Math.abs(i - from(id)), id]).sort((a, b) => b[0] - a[0])[0];
  if (moved[0] > 0) parts.push(moved[1]);
  // A line and the headline it belongs to are one place.
  return parts.filter((id) => !(PARTS.headline.lines.includes(id) && parts.includes('headline')));
}

const PLAIN = { size: 0, caps: false, hidden: false, face: 'sans', weight: 'light', align: 'left' };

/** What a part looks like now, in the words an operation would use. */
function lookOf(doc, id, key) {
  const own = doc.parts[id]?.[key];
  if (own !== undefined) return own;
  const part = PARTS[id];
  if (part.is && key in part.is) return part.is[key];
  const whole = Object.keys(PARTS).find((w) => PARTS[w].lines?.includes(id));
  if (whole && key !== 'size' && key !== 'hidden') return lookOf(doc, whole, key);
  if (key !== 'colour') return PLAIN[key];
  if (part.section) return id === 'recording' ? 'dark' : doc.page;
  if (id === 'ring') return penOn(groundOf(doc, id)) === COLOURS.orange.page ? 'orange' : null;
  return inkOn(groundOf(doc, id)) === INK ? 'dark' : 'paper';
}

/** One operation, applied. Returns a new document; returns the same one when there is nothing to do. */
export function apply(doc, op) {
  if (op.do === 'page') return doc.page === op.colour ? doc : { ...doc, page: op.colour };
  if (op.do === 'banner') return doc.banner === op.text ? doc : { ...doc, banner: op.text };
  if (op.do === 'photo') return { ...doc, photo: { src: op.src, name: op.name } };
  if (op.do === 'move') {
    const order = doc.order.filter((id) => id !== op.part);
    const at = op.to === 'top' ? 0
      : op.to === 'bottom' ? order.length
        : op.to === 'up' ? Math.max(0, doc.order.indexOf(op.part) - 1)
          : op.to === 'down' ? Math.min(order.length, doc.order.indexOf(op.part) + 1)
            : order.indexOf(op.by) + (op.to === 'below' ? 1 : 0);
    order.splice(at, 0, op.part);
    return order.join() === doc.order.join() ? doc : { ...doc, order };
  }
  if (op.do === 'hide' && op.part === 'banner') return doc.banner ? { ...doc, banner: '' } : doc;
  if (op.do === 'hide' && op.part === 'photo') return doc.photo ? { ...doc, photo: null } : doc;

  const now = doc.parts[op.part] ?? {};
  const change = {
    size: () => ({ size: clampSize(Math.max((now.size ?? 0) + op.by, op.least ?? -Infinity)) }),
    colour: () => ({ colour: op.colour }),
    face: () => ({ face: op.face }),
    weight: () => ({ weight: op.weight }),
    caps: () => ({ caps: op.on }),
    align: () => ({ align: op.align }),
    text: () => ({ text: op.text }),
    hide: () => ({ hidden: true }),
    show: () => ({ hidden: false }),
  }[op.do]();
  const [[key, value]] = Object.entries(change);
  const alike = lookOf(doc, op.part, key) === value && (PARTS[op.part].lines ?? []).every((line) => (doc.parts[line]?.[key] ?? value) === value);
  if (alike && key !== 'text') return doc;

  const parts = { ...doc.parts, [op.part]: { ...now, ...change } };
  // What is said about the whole headline replaces what was said about a line of it.
  if (['colour', 'face', 'weight', 'caps', 'text'].includes(key)) {
    for (const line of PARTS[op.part].lines ?? []) {
      if (parts[line]?.[key] !== undefined) {
        parts[line] = { ...parts[line] };
        delete parts[line][key];
      }
    }
  }
  return { ...doc, parts };
}

export const applyAll = (doc, ops) => ops.reduce(apply, doc);

// ------------------------------------------------------------ in words

const FACES = {
  serif: ['in the serif italic', 'in the serif italic'],
  sans: ['in the plain sans', 'in the plain sans'],
  mono: ['in the typewriter face', 'in the typewriter face'],
  condensed: ['in the condensed face', 'in the condensed face'],
};
export const COLOUR_NAMES = { dark: 'black', paper: 'the colour of paper' };
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** An operation as a line on the checklist: "Make the headline bigger." */
export function ask(op) {
  const name = PARTS[op.part]?.name;
  switch (op.do) {
    case 'page': return op.colour === 'dark' ? 'Turn the page dark.' : op.colour === 'paper' ? 'Put the page on warm paper.' : `Make the page ${op.colour}.`;
    case 'banner': return `Put “${op.text}” across the top of the page.`;
    case 'photo': return `Put ${op.name || 'the photo'} under the headline.`;
    case 'move': {
      const where = { top: 'to the top', bottom: 'to the bottom', up: 'up', down: 'down' }[op.to] ?? `${op.to} ${PARTS[op.by].name}`;
      return `Move ${name} ${where}.`;
    }
    case 'size': return `Make ${name} ${sizeWord(op)}.`;
    case 'colour': return `Make ${name} ${COLOUR_NAMES[op.colour] ?? op.colour}.`;
    case 'face': return `Set ${name} ${FACES[op.face][0]}.`;
    case 'weight': return `Make ${name} ${op.weight === 'bold' ? 'bolder' : 'lighter'}.`;
    case 'caps': return `Set ${name} in ${op.on ? 'capitals' : 'lower case'}.`;
    case 'align': return op.align === 'center' ? `Centre ${name}.` : `Align ${name} to the ${op.align}.`;
    case 'text': return `Change ${name} to “${op.text}”.`;
    case 'hide': return `Take out ${name}.`;
    case 'show': return op.part === 'ring' ? 'Draw a ring round the last word of the headline.' : `Bring back ${name}.`;
    default: return '';
  }
}

function sizeWord({ by, least }) {
  if (least !== undefined) return 'huge';
  const how = Math.abs(by) >= 2 ? 'much ' : Math.abs(by) < 1 ? 'a little ' : '';
  return `${how}${by > 0 ? 'bigger' : 'smaller'}`;
}

/**
 * The same operation, reported back once it is done: what changed, and
 * anything worth knowing about it. `before` and `after` are documents.
 */
export function report(op, before, after) {
  const part = PARTS[op.part];
  const Name = part && capital(part.name);
  const is = part?.plural ? 'are' : 'is';
  if (before === after) {
    if (op.do === 'size') return { status: 'skipped', note: `${Name} ${is} already as ${op.by > 0 ? 'big as it fits' : 'small as it reads'}, so nothing changed.` };
    return { status: 'skipped', note: `${op.do === 'page' ? 'The page' : op.do === 'banner' ? 'The banner' : Name} already looks like that, so nothing changed.` };
  }
  const note = {
    page: () => (op.colour === 'dark' ? 'The page is dark now.' : op.colour === 'paper' ? 'The page is on warm paper now.' : `The page is ${op.colour} now.`),
    banner: () => `“${op.text}” runs across the top now.`,
    photo: () => 'The photo is under the headline now.',
    move: () => `${Name} ${is} ${{ top: 'at the top', bottom: 'at the bottom', up: 'one place higher', down: 'one place lower' }[op.to] ?? `${op.to} ${PARTS[op.by].name}`} now.`,
    size: () => `${Name} ${is} ${sizeWord(op)} now.`,
    colour: () => `${Name} ${is} ${COLOUR_NAMES[op.colour] ?? op.colour} now.`,
    face: () => `${Name} ${is} ${FACES[op.face][1]} now.`,
    weight: () => `${Name} ${is} ${op.weight === 'bold' ? 'bolder' : 'lighter'} now.`,
    caps: () => `${Name} ${is} in ${op.on ? 'capitals' : 'lower case'} now.`,
    align: () => `${Name} ${is} ${op.align === 'center' ? 'centred' : `on the ${op.align}`} now.`,
    text: () => `${Name} ${part?.plural ? 'say' : 'says'} “${op.text}” now.`,
    hide: () => `${Name} ${is} gone.`,
    show: () => (op.part === 'ring' ? 'The last word of the headline has a ring round it now.' : `${Name} ${is} back.`),
  }[op.do]();
  const worry = concern(op, after);
  return { status: 'done', note: worry ? `${note} ${worry}` : note };
}

/** Worth saying, though it was done as asked. */
function concern(op, doc) {
  if (op.hint) return op.hint;
  if (op.do === 'colour' && !WEARS_COLOUR(op.part)) {
    const ground = groundOf(doc, op.part);
    const ratio = contrast(inkColour(ground, op.colour), ground);
    if (ratio < (PARTS[op.part]?.big ? 2.5 : 4)) return 'It is hard to read on this page, though.';
  }
  return '';
}
