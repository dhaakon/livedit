// A stand-in daemon for this page. The edit bar talks to it through
// configure({ fetch, events, navigate, viewing }) exactly as it talks to the
// real one; what it edits is this page (page.js), and what does the editing is
// a list of rules (agent.js). Nothing is sent anywhere or stored: it all lives
// in this tab until the page is reloaded.
import { answer, read } from './agent.js';
import { apply, applyAll, ask, PARTS, report, START } from './page.js';

/** The notes that made this page, read by the same rules as a visitor's. */
export const HISTORY = [
  'Make the headline huge, and lighter.',
  'Set the second line in italics.',
  'Warm paper instead of white, and make the button orange.',
  'Put a ring round “change”.',
];

const YOUR_TURN = ['awaiting_review', 'needs_answers', 'ready_for_preview', 'published'];
const days = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const opsOf = (entries) => entries.filter((e) => e.op).map((e) => e.op);
/** A commit is named after the first thing on its list. */
const titleOf = (ops) => ask(ops[0]).replace(/\.$/, '');
const bump = (tag) => {
  const [major, minor] = tag.slice(1).split('.').map(Number);
  return `v${major}.${minor + 1}.0`;
};

/** Apply operations in order, and say what became of each one. */
function carryOut(doc, ops) {
  const notes = new Map();
  let now = doc;
  for (const op of ops) {
    const next = apply(now, op);
    // A later round about the same thing replaces the earlier line.
    const key = `${op.do}:${op.part ?? ''}`;
    notes.delete(key);
    notes.set(key, report(op, now, next));
    now = next;
  }
  return { doc: now, notes: [...notes.values()] };
}

/**
 * `step` is how long each simulated stage takes. `measure(id)` gives a part's
 * box in page coordinates, to tell a crossing-out from a loop. `onView` hears
 * when the visitor switches between live, a version and a preview, `onTurn`
 * when a change is back with them.
 */
export function createDemo({ step = 1100, measure = () => null, onView = () => {}, onTurn = () => {} } = {}) {
  const pages = new Map([['v1.0.0', START]]);
  const versions = [{ tag: 'v1.0.0', date: days(HISTORY.length), lines: ['First version of this page'], said: null, request: null, title: 'First version of this page', route: '/', based_on: null, set_aside_by: null, thumbnail: 'thumbs/v1.0.0.webp' }];
  for (const [i, said] of HISTORY.entries()) {
    const base = versions.at(-1).tag;
    const tag = bump(base);
    const ops = opsOf(read(said, pages.get(base)));
    const done = carryOut(pages.get(base), ops);
    pages.set(tag, done.doc);
    versions.push({ tag, date: days(HISTORY.length - 1 - i), lines: done.notes.map((n) => n.note), said, request: i + 1, title: titleOf(ops), route: '/', based_on: base, set_aside_by: null, thumbnail: `thumbs/${tag}.webp` });
  }

  const state = { project: 'this-page', name: 'This page', owner: 'You', dev: 'the developer', live: versions.at(-1).tag, latest: versions.at(-1).tag, versions, notes: [], requests: [] };
  /** What the bar doesn't need to see: a request's operations and its page. */
  const work = new Map();
  let viewing = 'live';
  let nextNote = 1;
  let nextRequest = versions.length;
  const timers = new Set();
  const bars = new Set();
  const pagesListening = new Set();
  let snapshot = null;

  const changed = () => {
    snapshot = null;
    for (const tell of bars) tell({ type: 'changed' });
    for (const tell of pagesListening) tell();
  };
  const theirs = () => state.requests.filter((r) => YOUR_TURN.includes(r.status)).map((r) => r.id + r.status).join();
  const later = (fn, steps = 1) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      const before = theirs();
      fn();
      changed();
      if (theirs() !== before) onTurn();
    }, step * steps);
    timers.add(timer);
  };
  const find = (id) => state.requests.find((r) => r.id === Number(id));
  const pageFor = (target) => (target === 'live' ? pages.get(state.live) : pages.get(target) ?? work.get(Number(/^req-(\d+)$/.exec(target)?.[1]))?.doc ?? pages.get(state.live));

  function switchTo(target) {
    if (viewing === target) return;
    viewing = target;
    changed();
    onView(target);
  }

  // ------------------------------------------------------------ notes

  /** What a sketch is on, and whether it crosses it out. */
  function readSketch(sketch) {
    const mark = sketch?.marks[0];
    if (!mark) return { target: null, mark: null };
    const target = [...mark.circled ?? [], ...mark.touches, mark.container].find((t) => PARTS[t?.edit_id])?.edit_id ?? null;
    if (mark.loops || !target) return { target, mark: target && 'ring' };
    const box = measure(target);
    const points = sketch.vectors.filter((v) => v.mark === 0).flatMap((v) => v.points);
    if (!box || !points.length) return { target, mark: 'line' };
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
    const through = middle > box.y + box.h * 0.2 && middle < box.y + box.h * 0.8;
    return { target, mark: through && Math.max(...xs) - Math.min(...xs) > box.w * 0.3 ? 'strike' : 'line' };
  }

  function addNote({ said = '', target = null, pointed = null, photo = null, sketch = null, images = new Map(), unheard = false }) {
    const drawn = readSketch(sketch);
    const note = {
      id: nextNote++, created_at: days(0), route: '/', status: 'ready', said, audio: null, pointed, attachments: photo ? [photo.name] : [],
      sketch: sketch && { marks: sketch.marks.map((m) => ({ image: images.get(m.image), touches: m.touches.map((t) => t.text || t.edit_id || t.tag).slice(0, 3) })) },
    };
    state.notes.push(note);
    work.set(`note-${note.id}`, { said, unheard, photo, target: target ?? drawn.target, mark: drawn.mark });
    return note;
  }

  function noteFrom(form) {
    const pointed = form.get('pointed') ? JSON.parse(form.get('pointed')) : null;
    const file = form.getAll('attachments').find((f) => f.name !== 'pointed-element.png');
    const said = (form.get('typed') || form.get('caption') || '').trim();
    const unheard = !said && Boolean(form.get('audio'));
    return addNote({
      said: said || (unheard ? 'Your browser did not write that one down, so this page can’t read it. livedit would transcribe the recording.' : ''),
      unheard,
      target: PARTS[pointed?.edit_id] ? pointed.edit_id : null,
      pointed: pointed && { edit_id: pointed.edit_id || 'element', text: pointed.text?.slice(0, 80) },
      photo: file ? { name: file.name, src: URL.createObjectURL(file) } : null,
      sketch: form.get('sketch') ? JSON.parse(form.get('sketch')) : null,
      images: new Map(form.getAll('sketch_images').map((f) => [f.name, URL.createObjectURL(f)])),
    });
  }

  const readNote = (note, doc, last = null) => {
    const { said, unheard, photo, target, mark } = work.get(`note-${note.id}`);
    if (unheard) return [{ ask: 'What should change?', options: ['Make the headline bigger', 'Turn the page dark', 'Set the headline in the typewriter face'], target }];
    return read(said, doc, { target: target ?? last?.part ?? null, last, photo, mark });
  };

  // ------------------------------------------------------------ changes

  /** Put what was understood on the checklist, and what was not among the questions. */
  function fill(r, entries, sketches = []) {
    const w = work.get(r.id);
    for (const entry of entries) {
      if (entry.op) {
        const text = ask(entry.op);
        w.items.push({ op: entry.op, text });
        r.summary.items.push({ include: true, owner_summary: text, route: '/', sketches });
      } else {
        w.questions.push(entry);
        r.summary.questions.push({ item: null, ask: entry.ask, options: entry.options, answer: '' });
      }
    }
  }

  function start() {
    const notes = state.notes;
    state.notes = [];
    const r = { id: nextRequest++, status: 'summarizing', created_at: days(0), base_version: state.live, latest_at_creation: state.latest, version: null, error: null, has_preview: false, progress: [], summary: null, report: null };
    state.requests.unshift(r);
    work.set(r.id, { said: notes.map((n) => work.get(`note-${n.id}`).unheard ? '' : n.said).filter(Boolean).join(' '), items: [], questions: [], ops: [], doc: null });
    later(() => {
      r.status = 'awaiting_review';
      r.summary = { items: [], questions: [] };
      for (const n of notes) fill(r, readNote(n, pages.get(r.base_version)), n.sketch?.marks.map((m) => m.image).filter(Boolean) ?? []);
    });
    return r;
  }

  function submit(r) {
    const w = work.get(r.id);
    const answered = r.summary.questions.map((q, i) => ({ q: w.questions[i], text: q.answer.trim() })).filter(({ text }) => text);
    if (answered.length) {
      // An answer can become new lines on the list, so it comes back to be checked.
      r.status = 'summarizing';
      later(() => {
        r.status = 'awaiting_review';
        w.questions = w.questions.filter((q) => !answered.some((a) => a.q === q));
        r.summary.questions = w.questions.map((q) => ({ item: null, ask: q.ask, options: q.options, answer: '' }));
        for (const { q, text } of answered) fill(r, answer(q, text, pages.get(r.base_version)));
      });
      return;
    }
    const base = pages.get(r.base_version);
    w.ops = [];
    const unread = [];
    for (const [i, item] of r.summary.items.entries()) {
      if (!item.include) continue;
      // A line that was rewritten is read again, as written.
      const entries = item.owner_summary.trim() === w.items[i].text ? [w.items[i]] : read(item.owner_summary, base);
      const ops = opsOf(entries);
      if (ops.length) w.ops.push(...ops);
      else unread.push(item.owner_summary.trim());
    }
    build(r, unread, ['Finding the right place…', 'Making a change…']);
  }

  function build(r, unread, progress) {
    const w = work.get(r.id);
    r.status = 'implementing';
    r.progress = [progress[0]];
    progress.slice(1).forEach((line, i) => later(() => r.progress.push(line), i + 1));
    later(() => {
      r.status = 'building';
      r.progress.push('Checking the site still builds…');
    }, progress.length);
    later(() => {
      const base = pages.get(r.base_version);
      const done = carryOut(base, w.ops);
      const notes = [...done.notes, ...unread.map((text) => ({ status: 'skipped', note: `“${text}” is beyond this page’s few rules, so it was left alone.` }))];
      r.progress = [];
      if (done.doc === base) {
        r.status = 'needs_answers';
        r.report = { items: notes.map((n, i) => ({ item: i + 1, ...n })).concat({ item: notes.length + 1, status: 'needs_clarification', note: 'Nothing was changed yet.', question: 'What should change instead? For example: “make the headline orange”.' }) };
        return;
      }
      w.doc = done.doc;
      r.report = { items: notes.map((n, i) => ({ item: i + 1, ...n })) };
      r.status = 'ready_for_preview';
      r.has_preview = true;
    }, progress.length + 1);
  }

  /** "Not quite": read the reply against what was just changed. */
  function followUp(r, { noteIds, text }) {
    const w = work.get(r.id);
    const last = w.ops.at(-1) ?? null;
    const doc = w.doc ?? pages.get(r.base_version);
    let entries;
    if (noteIds) {
      const notes = state.notes.filter((n) => noteIds.includes(n.id));
      state.notes = state.notes.filter((n) => !noteIds.includes(n.id));
      entries = notes.flatMap((n) => readNote(n, doc, last));
    } else {
      const said = text.split('\n').filter((l) => l.startsWith('A: ')).map((l) => l.slice(3)).join('. ') || text;
      entries = read(said, doc, { target: last?.part ?? null, last });
    }
    const ops = opsOf(entries);
    if (ops.length) {
      w.ops.push(...ops);
      return build(r, [], ['Reading your reply…', 'Adjusting the change…']);
    }
    r.status = 'implementing';
    r.progress = ['Reading your reply…'];
    later(() => {
      r.status = 'needs_answers';
      r.progress = [];
      r.report = { items: [...(r.report?.items ?? []).filter((i) => i.status !== 'needs_clarification'), { item: 99, status: 'needs_clarification', note: 'That reply is beyond this page’s few rules.', question: 'What should be different? For example: “smaller”, “orange” or “take it out”.' }] };
    });
  }

  function publish(r) {
    const w = work.get(r.id);
    r.status = 'publishing';
    r.progress = ['Getting the new version ready…'];
    later(() => {
      const tag = bump(state.latest);
      // Another version went out while this one waited: do it again on top of that.
      const moved = state.latest !== r.latest_at_creation;
      pages.set(tag, moved ? applyAll(pages.get(state.latest), w.ops) : w.doc);
      const based = moved ? state.latest : r.base_version;
      const at = versions.findIndex((v) => v.tag === based);
      for (const v of versions.slice(at + 1)) v.set_aside_by ??= tag;
      versions.push({ tag, date: days(0), lines: r.report.items.filter((i) => i.status === 'done').map((i) => i.note), said: w.said, request: r.id, title: titleOf(w.ops), route: '/', based_on: based, set_aside_by: null, thumbnail: null });
      state.live = state.latest = r.version = tag;
      r.status = 'published';
      r.has_preview = false;
      r.progress = [];
      viewing = 'live';
    });
  }

  function goLive(tag) {
    state.live = tag;
    viewing = 'live';
  }

  // ------------------------------------------------------------ the bar's API

  const OK = { ok: true };
  const routes = [
    ['GET', /^state$/, () => ({ ...state, working: state.requests.some((r) => ['summarizing', 'implementing', 'building', 'publishing'].includes(r.status)) })],
    ['POST', /^notes$/, (_, { form }) => ({ id: noteFrom(form).id })],
    ['DELETE', /^notes\/(\d+)$/, ([id]) => { state.notes = state.notes.filter((n) => n.id !== Number(id)); return OK; }],
    ['POST', /^requests$/, () => ({ id: start().id })],
    ['PATCH', /^requests\/(\d+)$/, ([id], { body }) => {
      const { summary } = find(id);
      summary.items.forEach((item, i) => Object.assign(item, body.items?.[i]));
      summary.questions.forEach((q, i) => { q.answer = body.questions?.[i]?.answer ?? q.answer; });
      return OK;
    }],
    ['POST', /^requests\/(\d+)\/submit$/, ([id]) => { submit(find(id)); return OK; }],
    ['POST', /^requests\/(\d+)\/followup$/, ([id], { body }) => { followUp(find(id), body); return OK; }],
    ['POST', /^requests\/(\d+)\/publish$/, ([id]) => { publish(find(id)); return OK; }],
    ['POST', /^requests\/(\d+)\/discard$/, ([id]) => { state.requests = state.requests.filter((r) => r.id !== Number(id)); return OK; }],
    // The real bar reloads the page after this. Here the page changes in
    // place, so the answer is empty and the bar only refreshes itself.
    ['POST', /^live$/, (_, { body }) => {
      const at = versions.findIndex((v) => v.tag === state.live);
      const to = body.version ? versions.findIndex((v) => v.tag === body.version) : at + (body.step ?? 0);
      if (versions[to]) goLive(versions[to].tag);
      return null;
    }],
  ];

  async function fetch(url, { method = 'GET', body } = {}) {
    const path = String(url).split('api/')[1]?.split('?')[0] ?? '';
    const input = body instanceof FormData ? { form: body } : { body: body ? JSON.parse(body) : {} };
    for (const [verb, pattern, handler] of routes) {
      const match = verb === method && pattern.exec(path);
      if (!match) continue;
      const result = handler(match.slice(1), input);
      if (method !== 'GET') queueMicrotask(changed);
      return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ error: 'This page’s stand-in does not do that.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }

  return {
    /** For the bar: configure({ base, ...demo.bar }). */
    bar: {
      fetch,
      events(tell) {
        bars.add(tell);
        queueMicrotask(() => tell({ type: 'hello' }));
        return () => bars.delete(tell);
      },
      navigate: switchTo,
      viewing: () => viewing,
    },
    /** For the page: subscribe and read, as useSyncExternalStore wants it. */
    subscribe(tell) {
      pagesListening.add(tell);
      return () => pagesListening.delete(tell);
    },
    read() {
      snapshot ??= {
        doc: pageFor(viewing),
        viewing,
        live: state.live,
        latest: state.latest,
        versions: versions.map((v) => ({ ...v })),
        notes: state.notes.length,
        requests: state.requests.map((r) => ({ id: r.id, status: r.status, has_preview: r.has_preview, base_version: r.base_version, version: r.version, said: work.get(r.id).said, title: r.summary?.items.find((i) => i.include)?.owner_summary ?? '' })),
      };
      return snapshot;
    },
    /** Leave a note as if it had been typed into the bar. */
    say(said, target = null) {
      const note = addNote({ said, target });
      changed();
      return note;
    },
    /** Make a version live, as the arrows in the bar do. */
    show(tag) {
      if (!pages.has(tag)) return;
      const was = viewing;
      goLive(tag);
      changed();
      if (was !== 'live') onView('live');
    },
    stop() {
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
}
