// The stand-in daemon, spoken to the way the edit bar speaks to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemo } from '../src/demo.js';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function open(options) {
  const views = [];
  const demo = createDemo({ step: 2, onView: (v) => views.push(v), ...options });
  const call = async (path, method = 'GET', body) => {
    const res = await demo.bar.fetch(`./demo/api/${path}`, { method, body: body instanceof FormData ? body : body && JSON.stringify(body) });
    assert.equal(res.ok, true, `${method} ${path}`);
    return res.json();
  };
  const post = (path, body = {}) => call(path, 'POST', body);
  const note = (fields) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) Array.isArray(value) ? form.append(key, ...value) : form.append(key, value);
    return post('notes', form);
  };
  const until = async (status, id) => {
    for (let i = 0; i < 400; i++) {
      const r = (await call('state')).requests.find((x) => id === undefined || x.id === id);
      if (r?.status === status) return r;
      await sleep(2);
    }
    throw new Error(`never reached ${status}`);
  };
  return { demo, views, call, post, note, until };
}

test('starts on the finished page with the whole history behind it', async () => {
  const { demo, call } = open();
  const state = await call('state');
  assert.deepEqual(state.versions.map((v) => v.tag), ['v1.0.0', 'v1.1.0', 'v1.2.0', 'v1.3.0', 'v1.4.0']);
  assert.equal(state.live, 'v1.4.0');
  assert.equal(demo.read().doc.page, 'paper');
  assert.equal(demo.read(), demo.read(), 'the page can read it without a new object each time');
});

test('a note goes round the whole loop, and nothing shows before it should', async () => {
  const { demo, views, call, post, note, until } = open();
  await note({ typed: 'Go dark and make the headline bigger' });
  assert.equal((await call('state')).notes[0].said, 'Go dark and make the headline bigger');
  const { id } = await post('requests');
  const r = await until('awaiting_review');
  assert.deepEqual(r.summary.items.map((i) => i.owner_summary), ['Turn the page dark.', 'Make the headline bigger.']);
  await call(`requests/${id}`, 'PATCH', { items: r.summary.items, questions: [] });
  await post(`requests/${id}/submit`);
  const built = await until('ready_for_preview');
  assert.deepEqual(built.report.items.map((i) => i.note), ['The page is dark now.', 'The headline is bigger now.']);
  assert.equal(demo.read().doc.page, 'paper', 'not live yet');
  demo.bar.navigate(`req-${id}`);
  assert.equal(demo.read().doc.page, 'dark', 'the preview shows it');
  demo.bar.navigate('live');
  assert.equal(demo.read().doc.page, 'paper');
  await post(`requests/${id}/publish`);
  assert.equal((await until('published')).version, 'v1.5.0');
  assert.equal(demo.read().doc.page, 'dark');
  assert.equal(demo.read().doc.parts.headline.size, 1);
  assert.deepEqual(views, [`req-${id}`, 'live']);
  assert.equal(await post('live', { step: -1 }), null, 'an empty answer keeps the bar from reloading the page');
  assert.equal(demo.read().doc.page, 'paper');
  await post('live', { step: 1 });
  assert.equal(demo.read().doc.page, 'dark');
  await post('live', { version: 'v1.0.0' });
  assert.equal(demo.read().doc.page, 'white');
});

test('unticked and rewritten lines are respected', async () => {
  const { demo, call, post, note, until } = open();
  await note({ typed: 'Go dark. Make the button blue. Take out the chart.' });
  const { id } = await post('requests');
  const { summary } = await until('awaiting_review');
  const items = summary.items.map((i) => ({ include: i.include, owner_summary: i.owner_summary }));
  items[0].include = false;
  items[1].owner_summary = 'Make the button green, and bigger.';
  await call(`requests/${id}`, 'PATCH', { items, questions: [] });
  await post(`requests/${id}/submit`);
  await until('ready_for_preview');
  demo.bar.navigate(`req-${id}`);
  const { doc } = demo.read();
  assert.equal(doc.page, 'paper');
  assert.equal(doc.parts.button.colour, 'green');
  assert.equal(doc.parts.button.size, 1);
  assert.equal(doc.parts.numbers.hidden, true);
});

test('a vague note becomes a question, and the answer goes back on the list', async () => {
  const { demo, call, post, note, until } = open();
  await note({ typed: 'Make it pop' });
  const { id } = await post('requests');
  let r = await until('awaiting_review');
  assert.equal(r.summary.items.length, 0);
  assert.equal(r.summary.questions[0].item, null);
  await call(`requests/${id}`, 'PATCH', { items: [], questions: [{ answer: 'Turn the page orange' }] });
  await post(`requests/${id}/submit`);
  await sleep(1);
  r = await until('awaiting_review');
  assert.deepEqual(r.summary.items.map((i) => i.owner_summary), ['Make the page orange.']);
  assert.equal(r.summary.questions.length, 0);
  await call(`requests/${id}`, 'PATCH', { items: r.summary.items, questions: [] });
  await post(`requests/${id}/submit`);
  await until('ready_for_preview');
  demo.bar.navigate(`req-${id}`);
  assert.equal(demo.read().doc.page, 'orange');
});

test('“not quite” adjusts the change it answers', async () => {
  const { demo, call, post, note, until } = open();
  await note({ typed: 'Make the headline orange' });
  const { id } = await post('requests');
  const r = await until('awaiting_review');
  await call(`requests/${id}`, 'PATCH', { items: r.summary.items, questions: [] });
  await post(`requests/${id}/submit`);
  await until('ready_for_preview');
  const reply = await note({ typed: 'Closer, but blue, and smaller' });
  await post(`requests/${id}/followup`, { noteIds: [reply.id] });
  await until('ready_for_preview');
  assert.equal((await call('state')).notes.length, 0, 'the reply is not left among the notes');
  demo.bar.navigate(`req-${id}`);
  assert.equal(demo.read().doc.parts.headline.colour, 'blue');
  assert.equal(demo.read().doc.parts.headline.size, -1);
  const odd = await note({ typed: 'hmm, no' });
  await post(`requests/${id}/followup`, { noteIds: [odd.id] });
  const asks = await until('needs_answers');
  assert.equal(asks.report.items.at(-1).status, 'needs_clarification');
  await post(`requests/${id}/followup`, { text: `Q: ${asks.report.items.at(-1).question}\nA: take it out` });
  await until('ready_for_preview');
  assert.equal(demo.read().doc.parts.headline.hidden, true);
});

test('changing an older version sets the later ones aside, and a waiting change lands on what is newest', async () => {
  const { demo, call, post, note, until } = open();
  const change = async (typed) => {
    await note({ typed });
    const { id } = await post('requests');
    const r = await until('awaiting_review', id);
    await call(`requests/${id}`, 'PATCH', { items: r.summary.items, questions: [] });
    await post(`requests/${id}/submit`);
    await until('ready_for_preview', id);
    return id;
  };
  const waiting = await change('Make the button blue');
  await post('live', { version: 'v1.1.0' });
  const older = await change('Go dark');
  await post(`requests/${older}/publish`);
  await until('published', older);
  assert.equal(demo.read().doc.page, 'dark');
  assert.equal(demo.read().doc.parts['second-line']?.face, undefined, 'built on v1.1.0, before the italics');
  const { versions } = await call('state');
  assert.deepEqual(versions.filter((v) => v.set_aside_by === 'v1.5.0').map((v) => v.tag), ['v1.2.0', 'v1.3.0', 'v1.4.0']);
  await post(`requests/${waiting}/publish`);
  await until('published', waiting);
  assert.equal(demo.read().doc.page, 'dark', 'the dark page is kept');
  assert.equal(demo.read().doc.parts.button.colour, 'blue');
});

test('pointing, crossing out, photos and unheard recordings', async () => {
  const { demo, call, post, note, until } = open({ measure: () => ({ x: 100, y: 100, w: 600, h: 120 }) });
  const list = async () => {
    const { id } = await post('requests');
    const r = await until('awaiting_review', id);
    return { id, items: r.summary.items.map((i) => i.owner_summary), asks: r.summary.questions.map((q) => q.ask) };
  };
  await note({ typed: 'bigger', pointed: JSON.stringify({ edit_id: 'lead', tag: 'p', text: 'livedit puts' }) });
  assert.deepEqual((await list()).items, ['Make the introduction bigger.']);

  const sketch = (points, loops) => JSON.stringify({ marks: [{ image: 'sketch-1.jpg', loops, touches: [{ edit_id: 'second-line', tag: 'span', text: 'See it change.' }], circled: [], container: null }], vectors: [{ mark: 0, points }] });
  await note({ sketch: sketch([[110, 160, 0.5], [600, 165, 0.5]], 0), sketch_images: [new Blob(['x'], { type: 'image/jpeg' }), 'sketch-1.jpg'] });
  const crossed = await list();
  assert.deepEqual(crossed.items, ['Take out the second line.']);
  await note({ sketch: sketch([[110, 160, 0.5], [600, 165, 0.5]], 1), sketch_images: [new Blob(['x'], { type: 'image/jpeg' }), 'sketch-1.jpg'] });
  assert.deepEqual((await list()).asks, ['What should happen to the second line?']);

  await note({ typed: 'Use this photo', attachments: [new Blob(['x'], { type: 'image/png' }), 'studio.png'] });
  const photo = await list();
  assert.deepEqual(photo.items, ['Put studio.png under the headline.']);

  await note({ audio: [new Blob(['x'], { type: 'audio/webm' }), 'note.webm'] });
  assert.deepEqual((await list()).asks, ['What should change?']);
  await call(`requests/${photo.id}/discard`, 'POST', {});
  assert.equal(demo.read().requests.some((r) => r.id === photo.id), false);
});

test('a line beyond the rules is reported, not faked', async () => {
  const { call, post, note, until } = open();
  await note({ typed: 'Make the headline bigger' });
  const { id } = await post('requests');
  await until('awaiting_review');
  await call(`requests/${id}`, 'PATCH', { items: [{ include: true, owner_summary: 'Add a booking calendar with payments' }], questions: [] });
  await post(`requests/${id}/submit`);
  const r = await until('needs_answers');
  assert.match(r.report.items[0].note, /beyond this page’s few rules/);
  assert.equal(r.has_preview, false);
});
