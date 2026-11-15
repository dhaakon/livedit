// Reading the page: what an element is, where it is, and a picture of it.
// Shared by "Point at something" (picker.js) and draw mode (ink/).
import { toBlob } from 'html-to-image';

export function selectorPath(el) {
  const parts = [];
  for (let node = el; node && node.nodeType === 1 && node !== document.body && parts.length < 6; node = node.parentElement) {
    let part = node.tagName.toLowerCase();
    // CSS-module class names keep their readable part (_heroHeading_1masy_63).
    const cls = [...node.classList].slice(0, 2);
    if (cls.length) part += '.' + cls.map((c) => CSS.escape(c)).join('.');
    const parent = node.parentElement;
    if (parent) {
      const same = [...parent.children].filter((c) => c.tagName === node.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
    }
    parts.unshift(part);
  }
  return parts.join(' > ');
}

export const visibleText = (el, max = 200) =>
  (el.innerText || el.getAttribute?.('alt') || el.getAttribute?.('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, max);

/** Enough about an element for Claude to find it in the source. */
export function describe(el, textMax = 120) {
  const tagged = el.closest('[data-edit-id]');
  return {
    edit_id: tagged?.getAttribute('data-edit-id') ?? '',
    tag: el.tagName.toLowerCase(),
    selector: selectorPath(el),
    text: visibleText(el, textMax),
  };
}

/**
 * The page's own element at a viewport point, looking through anything the
 * bar has laid over the page (the shadow host stands in for all of it).
 */
export function elementAt(host, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= innerWidth || cy >= innerHeight) return null;
  for (const el of document.elementsFromPoint(cx, cy)) {
    if (el === host || host?.contains(el)) continue;
    if (el === document.documentElement || el === document.body) return null;
    return el;
  }
  return null;
}

/** The nearest element that contains all of `els` (null when that would be the body). */
export function commonAncestor(els) {
  const list = els.filter(Boolean);
  if (!list.length) return null;
  let anc = list[0];
  for (const el of list.slice(1)) {
    while (anc && !anc.contains(el)) anc = anc.parentElement;
  }
  return anc && anc !== document.body && anc !== document.documentElement ? anc : null;
}

/** The colour behind an element: its own, or the nearest ancestor's that isn't transparent. */
export function backgroundOf(el) {
  for (let node = el; node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor;
    if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
  }
  return '#ffffff';
}

/** Whether a CSS colour (rgb()/rgba() as getComputedStyle gives it) is dark. */
export function isDark(color) {
  const m = /rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(color);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
}

/** Whether the page behind a viewport point is dark. */
export function darkAt(host, cx, cy) {
  return isDark(backgroundOf(elementAt(host, cx, cy) ?? document.body));
}

/** An element's box in document coordinates. */
export function docRect(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
}

/** A small picture of one element, or null if the browser can't draw it in time. */
export async function snapshot(el) {
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const scale = Math.min(1, 900 / Math.max(rect.width, rect.height));
  try {
    return await Promise.race([
      toBlob(el, { pixelRatio: scale, cacheBust: false, skipFonts: true }),
      new Promise((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
  } catch {
    return null;
  }
}
