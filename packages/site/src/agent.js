// The stand-in for the agent on this page. It is not an AI: it is a short list
// of rules that turn a note into operations on the page (page.js), so the
// whole loop can be tried with nothing installed and nothing sent anywhere.
// What the rules can't read becomes a question, as it would with a real agent.
import { apply, ask, isHidden, LINES_UP, PARTS, SECTIONS, textOf } from './page.js';

const VERBS = 'make|set|turn|put|move|hide|remove|delete|change|use|go|take|cent(?:re|er)|add|swap|bring|show|replace|let|drop|lose|write|ring|circle|draw|align|shrink|grow|enlarge|get|give|rename';

const COLOUR_WORDS = [
  ['orange', /\borange\b/g], ['yellow', /\b(?:yellow|lime|acid)\b/g], ['red', /\bred\b/g], ['pink', /\b(?:pink|rose)\b/g],
  ['green', /\bgreen\b/g], ['blue', /\b(?:blue|navy)\b/g], ['violet', /\b(?:violet|purple|lilac)\b/g], ['white', /\bwhite\b/g],
  ['paper', /\b(?:paper|cream|beige|warm|warmer)\b/g], ['dark', /\b(?:dark|darker|black|ink|night)\b/g], ['grey', /\bgr[ae]y\b/g],
];

/** Every name a part answers to, longest first, so "install section" wins over "section". */
const NAMES = Object.entries(PARTS)
  .flatMap(([id, part]) => [part.name.replace(/^the /, ''), ...(part.words ?? [])].map((word) => [word, id]))
  .sort((a, b) => b[0].length - a[0].length);

const PAGE = /\b(?:page|background|site|website|whole thing|everything|screen)\b/;

function partsIn(s) {
  const found = [];
  let rest = s;
  for (const [word, id] of NAMES) {
    const at = rest.search(new RegExp(`\\b${word.replace(/[^a-z0-9 ]/g, '.')}\\b`));
    if (at < 0) continue;
    found.push([at, id]);
    rest = rest.slice(0, at) + '#'.repeat(word.length) + rest.slice(at + word.length);
  }
  // `rest` is the clause with the names covered up, so "the links at the top" isn't also a place.
  return { ids: found.sort((a, b) => a[0] - b[0]).map(([, id]) => id), rest };
}

/** "The headline bigger and the button blue" is two requests with one verb. */
function halves(clause) {
  const at = clause.search(/\s+and\s+the\s/i);
  if (at < 0) return [clause];
  const pair = [clause.slice(0, at), clause.slice(at).replace(/^\s+and\s+/i, '')];
  return pair.every((half) => partsIn(half.toLowerCase()).ids.length && stylesIn(` ${half.toLowerCase()} `, null).length) ? pair : [clause];
}

const tidy = (s) => s.trim().replace(/^[“"'‘\s]+|[”"'’\s]+$/g, '').replace(/\s+/g, ' ').trim();
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Pull out quoted words first: what is inside quotes is text, never an instruction. */
function unquote(text) {
  const quotes = [];
  const keep = (_, lead, a, b, c) => {
    quotes.push(tidy(a ?? b ?? c));
    return `${lead}\u0001${quotes.length - 1}\u0001`;
  };
  const plain = text.replace(/(^|[^\w])(?:[“"]([^”"]+)[”"]|‘([^’]+)’(?!\w)|'([^']+)'(?!\w))/g, keep);
  return { plain, quotes };
}

/**
 * Read one note. Returns `[{ op }]` and `[{ ask, options, … }]` in the order
 * they were said. `target` is what was pointed at or drawn on, `last` the
 * operation a reply is about, `photo` a picture that came with the note.
 */
export function read(text, doc, { target = null, last = null, photo = null, mark = null } = {}) {
  const { plain, quotes } = unquote(text ?? '');
  const out = [];
  const context = { doc, quotes, target, last, photo };
  const clauses = plain
    .split(new RegExp(`(?<=[a-z0-9\u0001)])[.;!?]+(?=\\s|$)|\\n|,?\\s+(?:and then|then|and also|and|but)\\s+(?=(?:${VERBS})\\b)|,\\s+(?=(?:${VERBS})\\b)`, 'i'))
    .flatMap(halves)
    .map((s) => s.trim())
    .filter((s) => /[a-z0-9\u0001]/i.test(s));

  for (const [i, clause] of clauses.entries()) {
    const found = clauseOps(clause, context);
    const [about] = partsIn(clause.toLowerCase()).ids;
    if (about) context.target = about;
    // "The chart is boring, remove it": the first half only says what the second is about.
    if (about && found[0].vague && i < clauses.length - 1) continue;
    for (const entry of found) {
      out.push(entry);
      if (entry.op?.part) context.target = entry.op.part;
      if (entry.op?.do === 'photo') context.photo = null;
    }
  }
  // Nothing said, but something was added or drawn.
  if (!clauses.length && photo) out.push({ op: { do: 'photo', src: photo.src, name: photo.name } });
  else if (!clauses.length && target && mark === 'strike') out.push({ op: { do: 'hide', part: target } });
  else if (!clauses.length && target) out.push(whatAbout(target, doc));
  else if (!clauses.length) out.push(beyond(target));
  return out;
}

const whatAbout = (part, doc) => ({
  ask: `What should happen to ${PARTS[part].name}?`,
  options: PARTS[part].section || part === 'ring' ? ['Make it blue', 'Take it out'] : ['Make it bigger', doc?.parts[part]?.colour === 'orange' ? 'Make it blue' : 'Make it orange', 'Take it out'],
  target: part,
  vague: true,
});

/** Too vague, or more than a list of rules can do. Ask, and offer something that works. */
const beyond = (target) => ({
  ask: 'That one needs a real agent. This page only follows a few fixed rules. Try one of these here?',
  options: target
    ? [`Make ${PARTS[target].name} bigger`, `Make ${PARTS[target].name} orange`, 'Turn the page dark']
    : ['Turn the page dark', 'Set the headline in the typewriter face', 'Move the install section to the top'],
  target,
  vague: true,
});

function clauseOps(raw, { doc, quotes, target, last, photo }) {
  const quoted = [...raw.matchAll(/\u0001(\d+)\u0001/g)].map((m) => quotes[Number(m[1])]);
  // What the clause says, without its quotes and without the things it says *not* to do.
  let s = ` ${raw.toLowerCase().replace(/[“”"]/g, '').replace(/’/g, "'")} `;
  const spoken = s;
  s = s
    .replace(/\u0001\d+\u0001/g, ' ~ ')
    .replace(/\b(?:instead of|rather than|not the)\s+(?:the\s+|a\s+)?\w+/g, ' ')
    .replace(/\b(?:please|can you|could you|would you|i'd like|i would like|i want|i think|let's|maybe|just|to be|should be)\b/g, ' ')
    .replace(/\s+/g, ' ');

  const { ids: named, rest } = partsIn(s);
  const onPage = PAGE.test(s);
  const part = named[0] ?? (onPage ? 'page' : target);
  const without = (op) => ({ op });
  const aboutText = /\b(?:text|letters|lettering|fonts?|type|writing)\b/.test(rest);

  // "Make it pop": the oldest note there is.
  if (/\b(?:pop|sexier|wow|jazz|punch(?:y|ier)?|sparkle|spice)\b/.test(s)) {
    return [{ ask: 'What would make it pop?', options: ['Make the headline much bigger', 'Turn the page orange', 'Set the headline in capitals'], target }];
  }

  if (/\b(?:undo|revert|step back|go back|previous version)\b/.test(s) && !quoted.length) {
    return [{ ask: 'Stepping back takes no note: press ◀ in the bar, or a version on the page. Anything else to change?', options: ['Turn the page dark', 'Make the headline orange'], target }];
  }
  // Disliking something doesn't say what to do about it.
  if (/\b(?:hate|dislike|don't (?:really )?(?:like|love)|not a fan|can't stand|ugly|boring|awful|horrible|terrible|dull|bland)\b/.test(s) && !quoted.length) {
    return [part && part !== 'page' ? whatAbout(part, doc) : beyond(target)];
  }

  // ---- a photo that came with the note
  if (photo && (/\b(?:photo|picture|image|this|it|here|use)\b/.test(s))) return [without({ do: 'photo', src: photo.src, name: photo.name })];
  if (/\b(?:add|use|put)\b/.test(s) && /\b(?:photo|picture|image)\b/.test(s) && !named.some((id) => PARTS[id].section)) {
    return [{ ask: 'Which photo? Add one to a note with the Photo button. Something else for now?', options: ['Turn the page dark', 'Make the headline bigger'], target }];
  }

  // ---- words
  const changed = /\b(?:change|replace|swap)\b/.test(s) && quoted.length === 2 ? swapWords(doc, quoted) : null;
  if (changed) return [without(changed)];
  const words = quoted.at(-1) ?? saidWords(raw, named);
  const top = /\b(?:banner|announcement|across the top|along the top|at the (?:very )?top|on top|top of the page|ribbon)\b/.test(rest) || named.includes('banner');
  if (words && top && named.every((id) => id === 'banner')) return [without({ do: 'banner', text: limit(words, 90) })];
  if (words && !named.includes('banner') && /\b(?:say|says|saying|read|reads|reading|change|rename|replace|write|call|called|to|word|words|text|with)\b/.test(spoken)) {
    const where = named.find((id) => !PARTS[id].section && id !== 'ring') ?? (target && target !== 'page' && !PARTS[target]?.section ? target : 'headline');
    return [without({ do: 'text', part: where, text: limit(words, where === 'lead' ? 280 : 90) })];
  }
  if (/\b(?:banner|announcement)\b/.test(s) && /\b(?:add|put|make|want|need|show|give)\b/.test(s) && !doc.banner) {
    return [{ ask: 'What should the banner say?', options: ['Open late on Thursdays', 'The new collection is here'], pending: { do: 'banner' } }];
  }

  // ---- the ring round the last word
  const removing = /\b(?:hide|remove|delete|drop|lose|get rid of|without|cut|scrap|ditch|go away|gone|disappear)\b|\btake\b.*\b(?:out|away|off|down)\b|\bno (?:more )?(?:ring|circle)\b/.test(s)
    || /\bdon't (?:need|want) (?:the |that |this |any )?#+ *(?:any ?more|at all|there|here)? *$/.test(rest);
  if (named.includes('ring') && !removing) {
    const colour = stylesIn(s, null).find((style) => style.do === 'colour');
    const draw = isHidden(doc, 'ring') || /\b(?:put|draw|add|show|bring|round|around|circle)\b/.test(s.replace(/\bthe (?:ring|circle|loop)\b/g, ''));
    const asked = [draw && { do: 'show', part: 'ring' }, colour && { ...colour, part: 'ring' }].filter(Boolean);
    return asked.length ? asked.map(without) : [whatAbout('ring', doc)];
  }

  // ---- out, back in, somewhere else
  if (removing) {
    if (!part || part === 'page') return [{ ask: 'Take out which part?', options: ['The recording', 'The chart', 'The banner'].filter((o) => o !== 'The banner' || doc.banner), pending: { do: 'hide' } }];
    return (named.length ? named : [part]).map((id) => without({ do: 'hide', part: id }));
  }
  if (/\b(?:bring|put)\b.*\bback\b|\b(?:restore|unhide)\b|^ ?show\b/.test(s) && part && part !== 'page') return [without({ do: 'show', part })];
  if (/\bswap\b/.test(s) && named.length === 2 && named.every((id) => PARTS[id].section)) return swapPlaces(doc.order, named).map(without);
  const place = whereTo(s, named);
  if (place && part && PARTS[part]?.section) return [without({ do: 'move', part, ...place })];
  if (/\bmove\b/.test(s)) {
    return [{ ask: 'Only whole sections move on this page. Which one should go to the top?', options: ['The install section', 'The agents', 'The chart'], pending: { do: 'move', to: 'top' } }];
  }

  // ---- how it looks: one clause can ask for several things at once
  if (/\b(?:comic sans|papyrus|arial|helvetica|times new roman|roboto|futura|garamond|georgia|verdana|courier)\b/.test(s)) {
    return [{ ask: 'This page only has IBM Plex, in four cuts. One of these?', options: ['Set the headline in the typewriter face', 'Set the headline in the serif italic', 'Set the headline in the condensed face'], target }];
  }
  // "Black text on a white background" is about the background; the ink follows by itself.
  const behind = /\b(\w+) (?:background|page)\b/.exec(s);
  const backdrop = behind && stylesIn(` ${behind[1]} `, null).find((style) => style.do === 'colour');
  if (aboutText && backdrop) return [without({ do: 'page', colour: backdrop.colour })];
  const styles = stylesIn(s, last);
  if (!styles.length) return [beyond(target)];
  return styles.map((style) => {
    // "Go dark" and "make the background blue" are about the page.
    if (style.do === 'colour' && !aboutText && (part === 'page' || (!part && (style.colour === 'dark' || style.colour === 'paper' || style.colour === 'white')))) return without({ do: 'page', colour: style.colour });
    if (style.do === 'weight' && part === 'page') return without({ do: 'page', colour: style.weight === 'light' ? 'paper' : 'dark' });
    if (!part || part === 'page' || (part === 'banner' && !doc.banner)) {
      return { ask: `${ask({ ...style, part: 'headline' }).replace('the headline', 'what').replace(/\.$/, '')}?`, options: placesFor(style, doc), pending: style };
    }
    if (style.do === 'align' && !LINES_UP(part)) {
      return { ask: 'Only text lines up left, right or centre on this page. Which text?', options: ['The headline', 'The introduction'], pending: style };
    }
    return without({ ...style, part });
  });
}

/** The parts a style could go on, leaving out any that already look like that. */
function placesFor(style, doc) {
  const parts = ['headline', 'lead', 'button', 'second-line'].filter((part) => apply(doc, { ...style, part }) !== doc);
  const page = style.do === 'colour' && doc.page !== style.colour ? ['The page'] : [];
  return [...page, ...parts.map((part) => capital(PARTS[part].name))].slice(0, 3);
}

const limit = (text, n) => (text.length <= n ? text : `${text.slice(0, n - 1).trimEnd()}…`);

/** Words given without quotes: "make the headline say good morning", "put open late across the top". */
function saidWords(raw, named) {
  const s = raw.trim();
  const after = /\b(?:to say|says?|saying|to read|reads?|reading|with the words)\b\s*:?\s+(.+)$/i.exec(s) ?? /\b(?:change|rename)\b.+?\bto\b\s*:?\s+(.+)$/i.exec(s);
  if (after && !(/\bchange\b/i.test(after[0]) && isStyle(after[1]))) return sentence(after[1]);
  const across = /^(?:please\s+)?(?:put|add|write|run)\s+(.+?)\s+(?:across|along|at|on)\s+(?:the\s+)?(?:very\s+)?top\b/i.exec(s);
  if (across && !named.length) return sentence(across[1]);
  return null;
}
const sentence = (s) => capital(tidy(s.replace(/\b(?:please|across the top|at the top|along the top)\b.*$/i, '').replace(/^(?:that|the words)\s+/i, '')));
const isStyle = (s) => stylesIn(` ${s.toLowerCase()} `, null).length > 0 && s.trim().split(/\s+/).length <= 5;

/** "Change “Say it” to “Shout it”": find the part that says the first and rewrite it. */
function swapWords(doc, [from, to]) {
  const id = ['first-line', 'second-line', ...Object.keys(PARTS)].find((p) => textOf(doc, p).toLowerCase().includes(from.toLowerCase()));
  if (!id) return null;
  const now = textOf(doc, id);
  const at = now.toLowerCase().indexOf(from.toLowerCase());
  return { do: 'text', part: id, text: limit(now.slice(0, at) + to + now.slice(at + from.length), 280) };
}

/** Two sections change places: one move if they are neighbours, two if not. */
function swapPlaces(order, pair) {
  const [a, b] = [...pair].sort((x, y) => order.indexOf(x) - order.indexOf(y));
  const beforeB = order[order.indexOf(b) - 1];
  const first = { do: 'move', part: b, to: 'above', by: a };
  return beforeB === a ? [first] : [first, { do: 'move', part: a, to: 'below', by: beforeB }];
}

function whereTo(s, named) {
  if (!/\b(?:move|put|bring|place|swap|send|want)\b|\b(?:higher|further|lower) (?:up|down)\b|\b(?:to|at) the (?:very )?(?:top|bottom)\b/.test(s)) return null;
  const relative = /\b(above|over|before|below|under|beneath|after)\b/.exec(s);
  const other = named[1];
  if (relative && other && PARTS[other].section) return { to: /above|over|before/.test(relative[1]) ? 'above' : 'below', by: other };
  if (/\b(?:top|first|beginning|start)\b/.test(s)) return { to: 'top' };
  if (/\b(?:bottom|last|end)\b/.test(s)) return { to: 'bottom' };
  if (/\b(?:up|higher|earlier)\b/.test(s)) return { to: 'up' };
  if (/\b(?:down|lower|later)\b/.test(s)) return { to: 'down' };
  return null;
}

function stylesIn(s, last) {
  const styles = [];
  const says = (re) => re.test(s);
  // Size. "Too big" and "not so big" ask for smaller.
  const tooBig = /\b(?:too (?:big|large|huge)|(?:not|less) (?:so |that |quite so |quite that |as )?(?:big|large|huge))\b/;
  const tooSmall = /\b(?:too (?:small|tiny)|not (?:so |that |as )?small)\b/;
  const down = says(tooBig) || (!says(tooSmall) && says(/\b(?:smaller|small|tiny|shrink|reduce|half)\b/));
  const up = says(tooSmall) || (!down && says(/\b(?:bigger|larger|big|large|huge|enormous|giant|gigantic|massive|grow|enlarge|increase|twice|double|louder)\b/));
  if (up || down) {
    const by = says(/\b(?:a (?:little|bit|touch|tad)|slightly|somewhat)\b/) ? 0.5 : says(/\b(?:much|way|a lot|really|far|very|twice|double|half|tiny)\b/) ? 2 : 1;
    if (up && !says(tooSmall) && says(/\b(?:huge|enormous|giant|gigantic|massive)\b/)) styles.push({ do: 'size', by: 2, least: 0 });
    else styles.push({ do: 'size', by: up ? by : -by });
  }
  // Colour: the last one named is the new one ("make the orange button blue").
  const colours = COLOUR_WORDS.flatMap(([colour, re]) => [...s.matchAll(re)].map((m) => [m.index, colour])).sort((a, b) => a[0] - b[0]);
  if (colours.length) styles.push({ do: 'colour', colour: colours.at(-1)[1] });
  else if (says(/\b(?:light mode|light theme|brighter|lighter page)\b/)) styles.push({ do: 'colour', colour: 'white' });
  // Typeface.
  if (says(/\b(?:sans|plain (?:type|face|font))\b/)) styles.push({ do: 'face', face: 'sans' });
  else if (says(/\b(?:handwrit\w*|script|cursive)\b/)) styles.push({ do: 'face', face: 'serif', hint: 'This page has no handwriting face, so that is the closest it has.' });
  else if (says(/\b(?:serif|italics?|like a quote)\b/)) styles.push({ do: 'face', face: 'serif' });
  else if (says(/\b(?:mono|monospaced?|typewriter|code|terminal)\b/)) styles.push({ do: 'face', face: 'mono' });
  else if (says(/\b(?:condensed|narrow|narrower)\b/)) styles.push({ do: 'face', face: 'condensed' });
  // Weight, case, side.
  if (says(/\b(?:bold|bolder|heavy|heavier|thick|thicker|stronger)\b/)) styles.push({ do: 'weight', weight: 'bold' });
  else if (says(/\b(?:light|lighter|thin|thinner|softer)\b/) && !says(/\blight (?:mode|theme)\b/) && !colours.length) styles.push({ do: 'weight', weight: 'light' });
  if (says(/\b(?:capitals?|caps|upper ?case)\b/)) styles.push({ do: 'caps', on: true });
  else if (says(/\blower ?case\b/)) styles.push({ do: 'caps', on: false });
  if (says(/\b(?:cent(?:re|er)(?:ed|d)?|middle)\b/)) styles.push({ do: 'align', align: 'center' });
  else if (says(/\b(?:to the|on the|align\w*|flush) (?:left|right)\b|\b(?:left|right)[- ]align/)) styles.push({ do: 'align', align: says(/\bleft\b/) ? 'left' : 'right' });
  // A reply that only says "more" or "again" repeats the last thing.
  if (!styles.length && last && !['text', 'banner', 'photo', 'move'].includes(last.do) && says(/\b(?:more|again|further|even|same)\b/)) {
    const { part, ...rest } = last;
    if (rest.do !== 'page') styles.push(rest);
  }
  return styles;
}

/** An answer to one of the questions above: fills in what was missing. */
export function answer(question, text, doc) {
  const { pending, target } = question;
  if (!pending) return read(text, doc, { target });
  if (pending.do === 'banner') return [{ op: { do: 'banner', text: limit(capital(tidy(text)), 90) } }];
  const s = ` ${text.toLowerCase()} `;
  const [named] = partsIn(s).ids;
  if (pending.do === 'move') return named && SECTIONS.includes(named) ? [{ op: { ...pending, part: named } }] : read(text, doc, { target });
  if (pending.do === 'colour' && !named && PAGE.test(s)) return [{ op: { do: 'page', colour: pending.colour } }];
  if (named && pending.do === 'align' && !LINES_UP(named)) return [question];
  if (named) return [{ op: { ...pending, part: named } }];
  return read(text, doc, { target });
}
