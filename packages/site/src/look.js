// From the page as data to what CSS needs. Shared by the browser and by the
// build, which writes the finished page's look into index.html.
import { COLOURS, groundOf, inkColour, inkOn, isDark, PARTS, penOn, scaleOf, signalOn, WEARS_COLOUR } from './page.js';

const FACE = {
  serif: { fontFamily: 'var(--dhk-font-serif)', fontStyle: 'italic', fontWeight: 300 },
  sans: { fontFamily: 'var(--dhk-font-sans)', fontStyle: 'normal' },
  mono: { fontFamily: 'var(--dhk-font-mono)', fontStyle: 'normal', fontWeight: 400, letterSpacing: '-0.06em' },
  condensed: { fontFamily: 'var(--dhk-font-condensed)', fontStyle: 'normal' },
};
const WEIGHT = { bold: 600, light: 300 };
const NEUTRAL = ['white', 'paper', 'dark'];

/** What goes on <html>: the kit's theme, and the page's colour. */
export function pageLook(doc) {
  const page = COLOURS[doc.page].page;
  return {
    theme: isDark(doc) ? 'dark' : 'light',
    tint: !NEUTRAL.includes(doc.page),
    vars: { '--page': page, '--pen': penOn(page), '--signal': signalOn(page) },
  };
}

export function dress(root, doc) {
  const { theme, tint, vars } = pageLook(doc);
  root.dataset.theme = theme;
  root.toggleAttribute('data-tint', tint);
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
}

/** Inline style for one part. */
export function partLook(doc, id) {
  const p = doc.parts[id];
  if (!p) return undefined;
  const look = {};
  if (p.size) look['--k'] = scaleOf(p);
  if (p.face) Object.assign(look, FACE[p.face]);
  if (p.weight) look.fontWeight = WEIGHT[p.weight];
  if (p.caps !== undefined) look.textTransform = p.caps ? 'uppercase' : 'lowercase';
  if (p.align) look.textAlign = p.align;
  if (p.align && !PARTS[id].section) look.marginInline = { left: '0 auto', center: 'auto', right: 'auto 0' }[p.align];
  if (p.colour && !WEARS_COLOUR(id)) look.color = inkColour(groundOf(doc, id), p.colour);
  if (p.colour && id === 'banner') Object.assign(look, { background: COLOURS[p.colour].page, color: inkOn(COLOURS[p.colour].page) });
  return look;
}

/** A section that was given a colour wears it as its background, with ink that reads on it. */
export function sectionLook(doc, id) {
  const { colour, size, ...text } = doc.parts[id] ?? {};
  const look = { ...partLook({ ...doc, parts: { [id]: text } }, id) };
  if (size) look.zoom = Math.max(0.6, Math.min(1.45, scaleOf({ size: size * 0.7 })));
  if (!colour) return { style: look };
  const ground = COLOURS[colour].page;
  return {
    style: { ...look, '--ground': ground, '--pen': penOn(ground), '--signal': signalOn(ground) },
    theme: inkOn(ground) === '#101010' ? 'dhk-light' : 'dhk-dark',
    tint: !NEUTRAL.includes(colour),
  };
}

/** The button wears its colour as a fill; on a page of the same colour it turns to ink. */
export function buttonLook(doc) {
  const named = COLOURS[doc.parts.button?.colour ?? 'orange'].page;
  const page = COLOURS[doc.page].page;
  const fill = named === page ? inkOn(page) : named;
  return { '--fill': fill, '--on-fill': inkOn(fill) };
}
