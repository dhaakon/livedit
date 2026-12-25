// The rules behind the demo: `node --test packages/site/test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, read } from '../src/agent.js';
import { apply, applyAll, ask, COLOURS, LINES_UP, PARTS, report, SECTIONS, START } from '../src/page.js';
import { HISTORY } from '../src/demo.js';

const LATEST = HISTORY.reduce((doc, said) => applyAll(doc, read(said, doc).map((e) => e.op)), START);
const ops = (text, context) => read(text, LATEST, context).map((e) => e.op ?? { asks: e.ask });

test('the built-in history reads completely and ends in the finished page', () => {
  for (const said of HISTORY) assert.ok(read(said, START).every((e) => e.op), said);
  assert.equal(LATEST.page, 'paper');
  assert.equal(LATEST.parts.headline.size, 0);
  assert.equal(LATEST.parts.headline.weight, 'light');
  assert.equal(LATEST.parts['second-line'].face, 'serif');
  assert.equal(LATEST.parts.button.colour, 'orange');
  assert.equal(LATEST.parts.ring.hidden, false);
});

// [note, expected operations, context]
const NOTES = [
  ['Make the headline bigger', [{ do: 'size', part: 'headline', by: 1 }]],
  ['Could you make the headline a little smaller, please?', [{ do: 'size', part: 'headline', by: -0.5 }]],
  ['headline twice as big', [{ do: 'size', part: 'headline', by: 2 }]],
  ['The headline is too big', [{ do: 'size', part: 'headline', by: -1 }]],
  ['Make the headline orange', [{ do: 'colour', part: 'headline', colour: 'orange' }]],
  ['make the orange button blue', [{ do: 'colour', part: 'button', colour: 'blue' }]],
  ['Make the button blue instead of orange', [{ do: 'colour', part: 'button', colour: 'blue' }]],
  ['Go dark', [{ do: 'page', colour: 'dark' }]],
  ['Turn the page dark.', [{ do: 'page', colour: 'dark' }]],
  ['dark mode please', [{ do: 'page', colour: 'dark' }]],
  ['Make the background blue', [{ do: 'page', colour: 'blue' }]],
  ['White background', [{ do: 'page', colour: 'white' }]],
  ['Put “Open late” across the top', [{ do: 'banner', text: 'Open late' }]],
  ['put open late on thursdays across the top', [{ do: 'banner', text: 'Open late on thursdays' }]],
  ['Add a banner saying we are open late', [{ do: 'banner', text: 'We are open late' }]],
  ['Change the headline to “Good morning.”', [{ do: 'text', part: 'headline', text: 'Good morning.' }]],
  ['make the headline say good morning', [{ do: 'text', part: 'headline', text: 'Good morning' }]],
  ['Make the headline say "Hello and welcome"', [{ do: 'text', part: 'headline', text: 'Hello and welcome' }]],
  ['Change “Say it” to “Shout it”', [{ do: 'text', part: 'first-line', text: 'Shout it.' }]],
  ['Change the button to “Try it”', [{ do: 'text', part: 'button', text: 'Try it' }]],
  ['Set the headline in a typewriter face', [{ do: 'face', part: 'headline', face: 'mono' }]],
  ['Set the introduction in italics', [{ do: 'face', part: 'lead', face: 'serif' }]],
  ['headline in capitals', [{ do: 'caps', part: 'headline', on: true }]],
  ['Centre the headline', [{ do: 'align', part: 'headline', align: 'center' }]],
  ['center the headline and make it orange', [{ do: 'align', part: 'headline', align: 'center' }, { do: 'colour', part: 'headline', colour: 'orange' }]],
  ['Make the headline bigger and orange', [{ do: 'size', part: 'headline', by: 1 }, { do: 'colour', part: 'headline', colour: 'orange' }]],
  ['Go dark and make the headline orange. Take out the chart.', [{ do: 'page', colour: 'dark' }, { do: 'colour', part: 'headline', colour: 'orange' }, { do: 'hide', part: 'numbers' }]],
  ['Remove the recording', [{ do: 'hide', part: 'recording' }]],
  ['take the chart out', [{ do: 'hide', part: 'numbers' }]],
  ['get rid of the ring', [{ do: 'hide', part: 'ring' }]],
  ['Bring back the chart', [{ do: 'show', part: 'numbers' }]],
  ['Put a ring round “change”.', [{ do: 'show', part: 'ring' }]],
  ['Move the install section to the top', [{ do: 'move', part: 'install', to: 'top' }]],
  ['move the chart above the recording', [{ do: 'move', part: 'numbers', to: 'above', by: 'recording' }]],
  ['Put the agents below the install section', [{ do: 'move', part: 'agents', to: 'below', by: 'install' }]],
  ['the headline bigger and the button blue', [{ do: 'size', part: 'headline', by: 1 }, { do: 'colour', part: 'button', colour: 'blue' }]],
  ['The numbers section is boring, remove it', [{ do: 'hide', part: 'numbers' }]],
  ['The headline is ugly. Set it in the serif italic.', [{ do: 'face', part: 'headline', face: 'serif' }]],
  ['I would like the ring to go away', [{ do: 'hide', part: 'ring' }]],
  ["I don't want the chart", [{ do: 'hide', part: 'numbers' }]],
  ['Make the ring blue', [{ do: 'colour', part: 'ring', colour: 'blue' }]],
  ['Draw a blue ring round the last word', [{ do: 'show', part: 'ring' }, { do: 'colour', part: 'ring', colour: 'blue' }]],
  ['Rename the button to Try it', [{ do: 'text', part: 'button', text: 'Try it' }]],
  ['Can we have the install steps higher up?', [{ do: 'move', part: 'install', to: 'up' }]],
  ['The chart should be at the bottom', [{ do: 'move', part: 'numbers', to: 'bottom' }]],
  ['Swap the recording and the chart', [{ do: 'move', part: 'numbers', to: 'above', by: 'recording' }]],
  ['Black text on a white background', [{ do: 'page', colour: 'white' }]],
  ['Make this bigger', [{ do: 'size', part: 'lead', by: 1 }], { target: 'lead' }],
  ['Take this out', [{ do: 'hide', part: 'numbers' }], { target: 'numbers' }],
  ['bolder', [{ do: 'weight', part: 'first-line', weight: 'bold' }], { target: 'first-line' }],
  ['', [{ do: 'hide', part: 'lead' }], { target: 'lead', mark: 'strike' }],
  ['Use this photo', [{ do: 'photo', src: 'blob:x', name: 'a.jpg' }], { photo: { src: 'blob:x', name: 'a.jpg' } }],
  ['', [{ do: 'photo', src: 'blob:x', name: 'a.jpg' }], { photo: { src: 'blob:x', name: 'a.jpg' } }],
  ['too big', [{ do: 'size', part: 'headline', by: -1 }], { target: 'headline', last: { do: 'size', part: 'headline', by: 1 } }],
  ['even more', [{ do: 'size', part: 'headline', by: 1 }], { target: 'headline', last: { do: 'size', part: 'headline', by: 1 } }],
];
for (const [text, expected, context] of NOTES) {
  test(`reads “${text}”${context ? ` (${Object.keys(context).join(', ')})` : ''}`, () => {
    const got = ops(text, context).map((op) => { const { hint, ...rest } = op; return rest; });
    assert.deepEqual(got, expected);
  });
}

test('asks instead of guessing', () => {
  for (const [text, context] of [['Make it pop'], ['Make it bigger'], ['Make it orange'], ['Add testimonials from customers'], ['Add a photo of a cat'], ['Move the button to the left side'], ['Take it out'], ['Add a banner'], ['', { target: 'lead', mark: 'ring' }], ['asdf']]) {
    const [first] = read(text, LATEST, context);
    assert.ok(first.ask, `${text} should be a question`);
    assert.ok(first.options.length >= 2);
    for (const option of first.options) {
      const entries = answer(first, option, LATEST);
      assert.ok(entries.length && entries.every((e) => e.op), `“${text}” → “${option}” should work, got ${JSON.stringify(entries)}`);
      const [{ op }] = entries;
      assert.notEqual(applyAll(LATEST, entries.map((e) => e.op)), LATEST, `“${option}” should change something: ${JSON.stringify(op)}`);
    }
  }
});

test('every line the checklist can show reads back as the same operation', () => {
  const styles = [
    { do: 'size', by: 1 }, { do: 'size', by: 2 }, { do: 'size', by: 0.5 }, { do: 'size', by: -1 }, { do: 'size', by: -2 }, { do: 'size', by: -0.5 }, { do: 'size', by: 2, least: 0 },
    ...Object.keys(COLOURS).map((colour) => ({ do: 'colour', colour })),
    ...['serif', 'sans', 'mono', 'condensed'].map((face) => ({ do: 'face', face })),
    { do: 'weight', weight: 'bold' }, { do: 'weight', weight: 'light' }, { do: 'caps', on: true }, { do: 'caps', on: false },
    ...['left', 'center', 'right'].map((align) => ({ do: 'align', align })), { do: 'hide' },
  ];
  let count = 0;
  const check = (op) => {
    const line = ask(op);
    const back = read(line, LATEST);
    assert.deepEqual(back, [{ op }], `${line} → ${JSON.stringify(back)}`);
    count += 1;
  };
  for (const part of Object.keys(PARTS)) {
    if (part === 'ring' || part === 'banner' || part === 'photo') { check({ do: 'hide', part }); continue; }
    for (const style of styles) if (style.do !== 'align' || LINES_UP(part)) check({ ...style, part });
    check({ do: 'show', part });
    if (!PARTS[part].section) check({ do: 'text', part, text: 'Hello, “world”'.replace(/[“”]/g, '') });
  }
  check({ do: 'show', part: 'ring' });
  for (const colour of Object.keys(COLOURS)) check({ do: 'page', colour });
  check({ do: 'banner', text: 'Open late' });
  for (const part of SECTIONS) {
    for (const to of ['top', 'bottom', 'up', 'down']) check({ do: 'move', part, to });
    for (const by of SECTIONS) if (by !== part) for (const to of ['above', 'below']) check({ do: 'move', part, to, by });
  }
  assert.ok(count > 1000, `${count} lines`);
});

test('applying changes only what it says, and reports back', () => {
  const bigger = apply(LATEST, { do: 'size', part: 'headline', by: 1 });
  assert.equal(bigger.parts.headline.size, 1);
  assert.equal(LATEST.parts.headline.size, 0, 'the old version is untouched');
  assert.deepEqual(report({ do: 'size', part: 'headline', by: 1 }, LATEST, bigger), { status: 'done', note: 'The headline is bigger now.' });
  const most = applyAll(LATEST, Array(9).fill({ do: 'size', part: 'headline', by: 1 }));
  assert.equal(apply(most, { do: 'size', part: 'headline', by: 1 }), most);
  assert.match(report({ do: 'size', part: 'headline', by: 1 }, most, most).note, /already as big as it fits/);
  const white = apply(LATEST, { do: 'colour', part: 'headline', colour: 'white' });
  assert.match(report({ do: 'colour', part: 'headline', colour: 'white' }, LATEST, white).note, /hard to read/);
  assert.equal(apply(LATEST, { do: 'face', part: 'headline', face: 'mono' }).parts['second-line'].face, undefined, 'a face for the headline covers both lines');
  assert.deepEqual(apply(LATEST, { do: 'move', part: 'install', to: 'top' }).order[0], 'install');
  assert.deepEqual(apply(LATEST, { do: 'move', part: 'numbers', to: 'above', by: 'recording' }).order.slice(0, 2), ['numbers', 'recording']);
  assert.equal(apply(LATEST, { do: 'move', part: 'recording', to: 'top' }), LATEST);
});

test('a complaint is a question, never the opposite of what was meant', () => {
  for (const said of ['I hate the orange button', 'The headline is ugly', "I don't like the chart", 'white text', 'Make all the text on the page white', 'use Comic Sans', 'undo that', 'make the ring bigger']) {
    const found = read(said, LATEST);
    assert.ok(found.every((e) => e.ask), `${said} → ${JSON.stringify(found)}`);
    // Every option offered does something.
    for (const e of found) for (const option of e.options) assert.notEqual(applyAll(LATEST, answer(e, option, LATEST).map((a) => a.op)), LATEST, `${said}: ${option}`);
  }
});

test('two sections change places wherever they are', () => {
  for (const a of SECTIONS) for (const b of SECTIONS) {
    if (a === b) continue;
    const after = applyAll(LATEST, ops(`Swap ${PARTS[a].name} and ${PARTS[b].name}`)).order;
    assert.deepEqual(after, LATEST.order.map((id) => (id === a ? b : id === b ? a : id)), `${a} and ${b}`);
  }
});

test('a banner can be changed once there is one', () => {
  const doc = apply(LATEST, { do: 'banner', text: 'Open late' });
  assert.deepEqual(read('Make the banner orange', doc), [{ op: { do: 'colour', part: 'banner', colour: 'orange' } }]);
  assert.deepEqual(read('make the banner bigger', doc), [{ op: { do: 'size', part: 'banner', by: 1 } }]);
  assert.ok(read('Make the banner orange', LATEST)[0].ask);
});

test('nothing is claimed that would not show', () => {
  // Already so before anyone asked: the page says that instead of “done”.
  for (const said of ['Make the introduction lighter', 'Set the introduction in the plain sans', 'Make the headline black', 'Set the install command in the typewriter face', 'Set the logo in capitals', 'Make the second line lighter', 'Make the ring orange', 'Make the recording black']) {
    const [{ op }] = read(said, LATEST);
    assert.equal(apply(LATEST, op), LATEST, said);
    assert.match(report(op, LATEST, LATEST).note, /already/, said);
  }
  // The same request does something where the page looks different.
  assert.notEqual(apply({ ...LATEST, page: 'dark' }, { do: 'colour', part: 'headline', colour: 'dark' }), { ...LATEST, page: 'dark' });
  // The headline is only “in the plain sans” when both of its lines are.
  assert.notEqual(apply(LATEST, { do: 'face', part: 'headline', face: 'sans' }), LATEST);
  // Buttons and logos don't line up like text does.
  for (const said of ['Centre the button', 'Align the logo to the right']) {
    const [question] = read(said, LATEST);
    assert.ok(question.ask, said);
    assert.equal(answer(question, 'The button', LATEST)[0], question);
    assert.deepEqual(answer(question, 'The headline', LATEST), [{ op: { ...question.pending, part: 'headline' } }]);
  }
});
