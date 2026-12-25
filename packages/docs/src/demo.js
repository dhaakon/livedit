// A pretend daemon for the docs demo: the edit bar talks to this through
// configure({ fetch, events, navigate, viewing }) exactly as it would talk to
// the real one. Nothing is sent to a server or stored.

const days = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const STEP = 1600; // ms between simulated stages

export function createDemoDaemon() {
  let listener = null;
  let viewing = 'live';
  let nextNote = 3;
  let nextRequest = 8;
  const changed = () => listener?.({ type: 'changed' });

  const state = {
    project: 'example-site',
    name: 'Example Site',
    owner: 'Alex',
    dev: 'Sam',
    live: 'v1.3.0',
    latest: 'v1.3.0',
    working: false,
    versions: [
      { tag: 'v1.0.0', date: days(41), lines: ['First version of the site'], route: '/', based_on: null, set_aside_by: null, thumbnail: null },
      { tag: 'v1.1.0', date: days(19), lines: ['New photo on the About page', 'Opening hours added to the footer'], route: '/about', based_on: 'v1.0.0', set_aside_by: null, thumbnail: null },
      { tag: 'v1.2.0', date: days(6), lines: ['Services heading set in the lighter weight'], route: '/services', based_on: 'v1.1.0', set_aside_by: null, thumbnail: null },
      { tag: 'v1.3.0', date: days(1), lines: ['Booking button moved above the fold', 'Prices updated for autumn'], route: '/', based_on: 'v1.2.0', set_aside_by: null, thumbnail: null },
    ],
    notes: [
      { id: 1, created_at: days(0), route: '/', status: 'ready', said: 'Make the headline a little shorter, and say “this week” instead of the date.', audio: null, pointed: { edit_id: 'hero-title', text: 'Say it. See it changed.' }, attachments: [] },
      { id: 2, created_at: days(0), route: '/', status: 'ready', said: 'Use this photo for the first step.', audio: null, pointed: null, attachments: ['studio.jpg'] },
    ],
    requests: [
      {
        id: 7, status: 'ready_for_preview', created_at: days(0), base_version: 'v1.3.0', latest_at_creation: 'v1.3.0', version: null, error: null, has_preview: true, progress: [],
        summary: { items: [{ include: true, owner_summary: 'Soften the footer colour', route: '/' }], questions: [] },
        report: { items: [{ item: 1, status: 'done', note: 'Footer background changed to the paper tone used in the header.' }, { item: 2, status: 'skipped', note: 'Left the footer links as they are — they already match.' }] },
      },
      {
        id: 6, status: 'published', created_at: days(1), base_version: 'v1.2.0', latest_at_creation: 'v1.2.0', version: 'v1.3.0', error: null, has_preview: false, progress: [],
        summary: { items: [], questions: [] },
        report: { items: [{ item: 1, status: 'done', note: 'Booking button moved above the fold.' }, { item: 2, status: 'done', note: 'Prices updated for autumn.' }] },
      },
    ],
  };

  const find = (id) => state.requests.find((r) => r.id === Number(id));
  const later = (fn, steps = 1) => setTimeout(() => { fn(); changed(); }, STEP * steps);

  function build(r, lines) {
    r.status = 'implementing';
    r.progress = [lines[0]];
    lines.slice(1).forEach((line, i) => later(() => r.progress.push(line), i + 1));
    later(() => { r.status = 'building'; }, lines.length);
    later(() => { r.status = 'ready_for_preview'; r.has_preview = true; r.progress = []; }, lines.length + 1);
  }

  const routes = [
    ['GET', /^state$/, () => structuredClone(state)],
    ['POST', /^notes$/, (_, { form }) => {
      const pointed = form?.get('pointed');
      // A sketch's pictures stay in this tab, as blob: URLs.
      const sketch = form?.get('sketch') ? JSON.parse(form.get('sketch')) : null;
      const images = new Map((form?.getAll('sketch_images') ?? []).map((f) => [f.name, URL.createObjectURL(f)]));
      state.notes.push({
        id: nextNote, created_at: days(0), route: form?.get('route') ?? '/', status: 'ready',
        said: form?.get('typed') || form?.get('caption') || (sketch && !form?.get('audio') ? '' : '(a voice note — the real daemon transcribes it with whisper)'),
        sketch: sketch && { marks: sketch.marks.map((m) => ({ image: images.get(m.image), touches: m.touches.map((t) => t.text || t.edit_id || t.tag).slice(0, 3) })) },
        audio: null,
        pointed: pointed ? (({ edit_id, text }) => ({ edit_id: edit_id ?? 'element', text: text?.slice(0, 80) }))(JSON.parse(pointed)) : null,
        attachments: (form?.getAll('attachments') ?? []).map((f) => f.name).filter((n) => n !== 'pointed-element.png'),
      });
      return { id: nextNote++ };
    }],
    ['DELETE', /^notes\/(\d+)$/, ([id]) => { state.notes = state.notes.filter((n) => n.id !== Number(id)); return { ok: true }; }],
    ['POST', /^requests$/, () => {
      const notes = state.notes;
      state.notes = [];
      const r = { id: nextRequest++, status: 'summarizing', created_at: days(0), base_version: state.live, latest_at_creation: state.latest, version: null, error: null, has_preview: false, progress: [], summary: null, report: null };
      state.requests.unshift(r);
      later(() => {
        r.status = 'awaiting_review';
        r.summary = {
          items: notes.map((n) => ({
            include: true,
            owner_summary: n.said || `Change what the sketch shows${n.sketch?.marks[0]?.touches[0] ? ` around “${n.sketch.marks[0].touches[0].slice(0, 40)}”` : ''}`,
            route: n.route,
            sketches: n.sketch?.marks.map((m) => m.image) ?? [],
          })),
          questions: [{ item: 0, ask: 'Should the change apply to the phone layout too?', options: ['Yes, everywhere', 'Only on larger screens'], answer: '' }],
        };
      });
      return { id: r.id };
    }],
    ['PATCH', /^requests\/(\d+)$/, ([id], { body }) => {
      const r = find(id);
      r.summary.items = r.summary.items.map((item, i) => ({ ...item, ...body.items?.[i] }));
      r.summary.questions = r.summary.questions.map((q, i) => ({ ...q, answer: body.questions?.[i]?.answer ?? q.answer }));
      return { ok: true };
    }],
    ['POST', /^requests\/(\d+)\/submit$/, ([id]) => {
      const r = find(id);
      const kept = r.summary.items.filter((i) => i.include);
      r.report = { items: kept.map((item, i) => ({ item: i + 1, status: 'done', note: item.owner_summary })) };
      build(r, ['Opened a fresh worktree on the site branch', 'Editing the page…', 'Wrote the change and its audit note']);
      return { ok: true };
    }],
    ['POST', /^requests\/(\d+)\/followup$/, ([id]) => { build(find(id), ['Reading your reply…', 'Adjusting the change…']); return { ok: true }; }],
    ['POST', /^requests\/(\d+)\/publish$/, ([id]) => {
      const r = find(id);
      r.status = 'publishing';
      later(() => {
        const [major, minor] = state.latest.slice(1).split('.').map(Number);
        const tag = `v${major}.${minor + 1}.0`;
        state.versions.push({ tag, date: days(0), lines: (r.report?.items ?? []).map((i) => i.note), route: '/', based_on: state.live, set_aside_by: null, thumbnail: null });
        state.live = state.latest = r.version = tag;
        r.status = 'published';
        r.has_preview = false;
        if (viewing === `req-${r.id}`) viewing = 'live';
      });
      return { ok: true };
    }],
    ['POST', /^requests\/(\d+)\/discard$/, ([id]) => { state.requests = state.requests.filter((r) => r.id !== Number(id)); return { ok: true }; }],
    ['POST', /^live$/, (_, { body }) => {
      const at = state.versions.findIndex((v) => v.tag === state.live);
      const to = body.version ? state.versions.findIndex((v) => v.tag === body.version) : at + (body.step ?? 0);
      if (!state.versions[to]) return { error: 'That version is not available.', status: 404 };
      state.live = state.versions[to].tag;
      viewing = 'live';
      // The real bar reloads the page after this, which would lose the demo:
      // with an empty answer it only refreshes itself.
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
      return new Response(JSON.stringify(result), { status: result?.status ?? 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ error: 'The demo daemon does not do that.' }), { status: 404 });
  }

  return {
    fetch,
    events(onMessage) {
      listener = onMessage;
      queueMicrotask(() => onMessage({ type: 'hello' }));
      return () => { listener = null; };
    },
    // The real bar redirects through the daemon to switch what nginx serves;
    // here there is one page, so just remember the choice and re-render.
    navigate(target) { viewing = target; changed(); },
    viewing: () => viewing,
  };
}
