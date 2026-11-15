// Sketches: what the bar's draw mode sends with a note (see the bar's
// ink/capture.js). The JSON comes from a browser, so it is rebuilt here from
// known fields with bounded sizes, never stored as given.

export const MAX_SKETCH_BYTES = 600_000;
export const MAX_MARKS = 6;
/** Sketch images as uploaded, and as stored (`<note id>-sketch-<n>.jpg`). */
export const SKETCH_UPLOAD = /^sketch-([1-9])\.jpg$/;
export const SKETCH_FILE = /^\d+-sketch-[1-9]\.jpg$/;

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(v) ? Math.round(v) : 0);

function element(e) {
  if (!e || typeof e !== 'object') return null;
  return { edit_id: str(e.edit_id, 120), tag: str(e.tag, 20), selector: str(e.selector, 300), text: str(e.text, 120) };
}

const elements = (list, max) => (Array.isArray(list) ? list.slice(0, max).map(element).filter(Boolean) : []);

/**
 * A clean copy of a sketch, or null if it isn't one. `stored` maps each
 * uploaded image name (sketch-1.jpg) to `{ name, path }` where it was saved;
 * a mark whose picture didn't arrive is dropped.
 */
export function cleanSketch(raw, stored) {
  if (typeof raw !== 'string' || raw.length > MAX_SKETCH_BYTES) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.marks)) return null;
  const marks = data.marks
    .slice(0, MAX_MARKS)
    .map((m) => {
      const image = stored.get(str(m?.image, 40));
      if (!image) return null;
      const r = m.region ?? {};
      return {
        image: image.name,
        path: image.path,
        region: { x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h) },
        background: m.background === 'outline' ? 'outline' : 'page',
        container: element(m.container),
        touches: elements(m.touches, 12),
        circled: elements(m.circled, 6),
        inks: Array.isArray(m.inks) ? m.inks.slice(0, 6).map((i) => str(i, 40)) : [],
        strokes: num(m.strokes),
        loops: num(m.loops),
      };
    })
    .filter(Boolean);
  if (!marks.length) return null;
  const vectors = Array.isArray(data.vectors)
    ? data.vectors.slice(0, 400).map((v) => ({
        mark: num(v?.mark),
        tool: ['pen', 'highlighter'].includes(v?.tool) ? v.tool : 'pen',
        color: /^#[0-9a-f]{6}$/i.test(v?.color) ? v.color : '#101010',
        size: num(v?.size),
        points: Array.isArray(v?.points)
          ? v.points.slice(0, 4000).filter((p) => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite)).map((p) => p.slice(0, 3))
          : [],
      }))
    : [];
  const doc = data.document ?? {};
  return {
    page: str(data.page, 300),
    viewport: str(data.viewport, 20),
    document: { w: num(doc.w), h: num(doc.h) },
    marks,
    vectors,
  };
}

/** A sketch as the agents read it: pictures and what they're on, not the stroke data. */
export function sketchForPrompt(sketch) {
  if (!sketch) return undefined;
  return {
    viewport: sketch.viewport,
    marks: sketch.marks.map(({ image, path, region, background, container, touches, circled, inks, strokes, loops }) => ({
      image,
      path,
      region,
      ...(background === 'outline' && { picture: 'outline only: the page could not be drawn, so boxes stand in for it' }),
      container,
      touches,
      circled,
      inks,
      strokes,
      loops,
    })),
  };
}

/** Every sketch image a set of notes carries, as { name, path }. */
export const sketchImages = (notes) => notes.flatMap((n) => n.sketch?.marks.map((m) => ({ name: m.image, path: m.path })) ?? []);
