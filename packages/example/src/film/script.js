// The film's script: what is said, and when everything moves.
//
// Every continuous quantity (the cursor, how far each edit has landed, the
// sheet, the before/after wipe…) is a keyframed track that a 60fps
// @dhaakon/motion Transport plays. Everything discrete (the letters typed so
// far, which box is ticked) is a pure function of the playhead. So any frame
// can be shown on its own, in any order: that is what makes scrubbing,
// stepping and the offline MP4 render exact.

export const FPS = 60;
export const STAGE = { width: 1920, height: 1080 };

export const TAGLINE = 'Middle management for your creative vision.';

// The four things she asks for. `at` is where the cursor points, in stage pixels.
export const EDITS = [
  {
    key: 'headline',
    say: 'Make the headline huge. And say what we actually do.',
    item: 'Headline: far larger, and say what the studio does',
    target: 'h1 · headline',
    at: { x: 430, y: 262 },
  },
  {
    key: 'colour',
    say: 'It’s so grey. Go dark and warm, like the logo.',
    item: 'Palette: ink background, warm orange accent',
    target: 'body · page',
    at: { x: 1010, y: 470 },
  },
  {
    key: 'work',
    say: 'And show the work. A grid, three across.',
    item: 'Work: a three-column grid of real projects',
    target: 'section · work',
    at: { x: 640, y: 760 },
  },
  {
    key: 'launch',
    say: 'Put the launch across the top. Make it move.',
    item: 'Launch banner: full width, moving',
    target: 'header · banner',
    at: { x: 960, y: 136 },
  },
];

// The second half: what actually happened each time she spoke.
export const STATIONS = [
  { key: 'note', name: 'The note', tech: 'audio · element · route', caption: 'What you said, what you pointed at, and the page you were on.' },
  { key: 'whisper', name: 'Transcription', tech: 'whisper.cpp · on your machine', caption: 'Your voice becomes text locally. It is not sent anywhere to be typed up.' },
  { key: 'summary', name: 'The checklist', tech: 'claude -p --json-schema', caption: 'A summarizer turns notes into items you approve, and asks when it is unsure.' },
  { key: 'build', name: 'The build', tech: 'git worktree · edit/0001', caption: 'An implementer edits your real repository on its own branch, then builds a preview.' },
  { key: 'release', name: 'The release', tech: 'tag · current → v1.1.0', caption: 'Publishing tags a version and moves one symlink. Stepping back moves it again.' },
];

// Before anything else: who made this, and why. The roles hit like the
// loading curtain on dhaakon.com: a drum-roll that speeds up, each word
// snapping in, the last one locking. Its beats start 210ms apart and shorten
// by about 7% each time; here they run at 1.5× that, because these are read.
export const ROLES = ['Illustrator', 'Artist', 'Flash developer', 'Front end', 'Back end', 'Creative technologist', 'Educator', 'Design technologist', 'Professor', 'Builder'];
// The film opens on the dhaakon mark alone; the first role cuts it away.
export const HITS = ROLES;
const BEATS = [210, 195, 180, 165, 150, 136, 122, 109, 97].map((ms) => Math.round(ms * 1.5));
const ROLES_FROM = 1100; // the mark holds the first frame until here
export const INSTALL = 'npm install -g @dhaakon/livedit';
const ROLE_AT = BEATS.reduce((times, beat) => [...times, times.at(-1) + beat], [ROLES_FROM]); // when each role hits
const LOCKED = ROLE_AT.at(-1) + 320; // the last word has settled
const LIVED = LOCKED + 750; // the curtain lifts on a blank screen: "I lived it." … "So I built it."
const CREATED = LIVED + 3300; // then just the word: live-edit, closing up into livedit
const PRESENTS = CREATED + 3400;
const COLD_END = PRESENTS + 5600;
const FIRST_EDIT = COLD_END + 200;
const EDIT_LENGTH = 5600;
const PUBLISH = FIRST_EDIT + EDITS.length * EDIT_LENGTH;
const WIPE = PUBLISH + 2400;
const HOW = WIPE + 3800;
const STATION_LENGTH = 3300;
const OUTRO = HOW + 900 + STATIONS.length * STATION_LENGTH + 600;
const END = OUTRO + 4300; // the last card: how to get it, and whose it is
export const DURATION = Math.ceil((END + 3600) / 50) * 50; // a whole number of frames at 60fps

// Beats inside one edit, relative to its start.
const BEAT = { point: 600, record: 800, typeFrom: 880, typeTo: 2400, stop: 2520, sheet: 2600, tick: 3100, buildFrom: 3250, buildTo: 3950, land: 3850, landed: 4950, close: 4750 };

export const editStart = (index) => FIRST_EDIT + index * EDIT_LENGTH;
export const stationStart = (index) => HOW + 900 + index * STATION_LENGTH;

export const ACTS = [
  { name: 'Background', at: 0 },
  { name: 'livedit', at: CREATED },
  { name: 'Forget', at: PRESENTS },
  ...EDITS.map((edit, i) => ({ name: ['Say it', 'Say more', 'Keep going', 'One more'][i], at: editStart(i) })),
  { name: 'Publish', at: PUBLISH },
  { name: 'Step back', at: WIPE },
  { name: 'How it works', at: HOW },
  { name: 'Sign-off', at: OUTRO },
  { name: 'Install', at: END },
];

// ---------------------------------------------------------------- tracks

const PUBLISH_BUTTON = { x: 1486, y: 894 };

function buildTracks() {
  const tracks = {};
  const track = (name, initial) => (tracks[name] = [{ at: 0, value: initial }]);
  const last = (name) => tracks[name].at(-1);
  /** Hold the current value until `from`, then travel to `value` by `to`. */
  const move = (name, from, to, value, easing = 'dhaakon') => {
    if (last(name).at < from) tracks[name].push({ at: from, value: last(name).value });
    tracks[name].push({ at: to, value, easing });
  };

  track('cx', 1560); track('cy', 1160); // the cursor waits below the frame
  for (const name of ['click', 'rec', 'sheet', 'build', 'pub', 'wipe', 'outro', 'how', 'hw']) track(name, 0);
  for (const name of ['f1', 's1', 'f2', 's2', 'dim', 'era']) track(name, 0); // the cold open
  for (const name of ['pr3', 'pr4', 'roll', 'cur', 'lv', 'lv2', 'ow', 'os', 'end', 'en2']) track(name, 0); // the opening; the end titles
  track('lk', 0.9);
  tracks.roll[0].value = -1;
  track('pres', 1);
  track('intro', 1);
  EDITS.forEach((_, i) => { track(`p${i + 1}`, 0); track(`pick${i + 1}`, 0); });
  STATIONS.forEach((_, i) => track(`h${i + 1}`, 0));

  // The opening. The mark alone is the first frame; the roles drum past (`roll` is which one,
  // linear inside each beat); the last one locks with a small overshoot; the
  // curtain lifts on a blank screen for two lines; then the word alone.
  move('roll', ROLES_FROM - 1, ROLES_FROM, 0, 'linear'); // -1 until the first hit: nothing is up yet
  ROLE_AT.slice(1).forEach((at, i) => move('roll', ROLE_AT[i], at, i + 1, 'linear'));
  move('roll', ROLE_AT.at(-1), LOCKED, HITS.length, 'linear');
  move('lk', ROLE_AT.at(-1), ROLE_AT.at(-1) + 198, 1.035, 'easeOutCubic');
  move('lk', ROLE_AT.at(-1) + 198, LOCKED, 1, 'easeInOutCubic');
  move('cur', LIVED - 100, LIVED + 620, 1);
  move('lv', LIVED + 150, LIVED + 700, 1);
  move('lv2', LIVED + 1250, LIVED + 1800, 1);
  move('lv', CREATED - 450, CREATED, 2, 'easeInOutCubic'); // 1 = in, 2 = gone
  move('pr3', CREATED + 100, CREATED + 850, 1);
  move('pr4', CREATED + 1500, CREATED + 2250, 1, 'easeInOutCubic');
  move('pres', PRESENTS - 500, PRESENTS, 0, 'easeInOutCubic');

  // Cold open: two names, struck through, and what replaces them.
  const c = PRESENTS;
  move('f1', c + 200, c + 800, 1);
  move('s1', c + 1000, c + 1400, 1, 'easeInOutCubic');
  move('f2', c + 1300, c + 1900, 1);
  move('s2', c + 2100, c + 2500, 1, 'easeInOutCubic');
  move('dim', c + 2800, c + 3300, 1, 'easeInOutCubic');
  move('era', c + 3000, c + 3900, 1);
  move('intro', c + 5000, COLD_END, 0, 'easeInOutCubic');

  EDITS.forEach((edit, i) => {
    const t = editStart(i);
    const n = i + 1;
    move('cx', t, t + BEAT.point, edit.at.x, 'easeInOutCubic');
    move('cy', t, t + BEAT.point, edit.at.y, 'easeInOutCubic');
    move('click', t + BEAT.point, t + BEAT.point + 60, 1, 'linear');
    move('click', t + BEAT.point + 60, t + BEAT.point + 480, 0, 'easeOutCubic');
    move(`pick${n}`, t + BEAT.point, t + BEAT.point + 220, 1);
    move('rec', t + BEAT.record, t + BEAT.record + 120, 1);
    move('rec', t + BEAT.stop, t + BEAT.stop + 160, 0);
    move('build', t + BEAT.sheet - 10, t + BEAT.sheet, 0, 'linear'); // reset between edits
    move('sheet', t + BEAT.sheet, t + BEAT.sheet + 420, 1);
    move('build', t + BEAT.buildFrom, t + BEAT.buildTo, 1, 'easeInOutCubic');
    move(`pick${n}`, t + BEAT.land, t + BEAT.land + 240, 0);
    move(`p${n}`, t + BEAT.land, t + BEAT.landed, 1);
    move('sheet', t + BEAT.close, t + BEAT.close + 300, 0, 'easeInOutCubic');
  });

  // Publish: the sheet comes back with one button, and she presses it.
  move('sheet', PUBLISH, PUBLISH + 420, 1);
  move('cx', PUBLISH + 250, PUBLISH + 1000, PUBLISH_BUTTON.x, 'easeInOutCubic');
  move('cy', PUBLISH + 250, PUBLISH + 1000, PUBLISH_BUTTON.y, 'easeInOutCubic');
  move('click', PUBLISH + 1100, PUBLISH + 1160, 1, 'linear');
  move('click', PUBLISH + 1160, PUBLISH + 1580, 0, 'easeOutCubic');
  move('pub', PUBLISH + 1100, PUBLISH + 1700, 1);
  move('sheet', PUBLISH + 1850, PUBLISH + 2150, 0, 'easeInOutCubic');

  // Step back: drag the old version across, then let the new one return.
  move('cx', WIPE, WIPE + 600, 96, 'easeInOutCubic');
  move('cy', WIPE, WIPE + 600, 540, 'easeInOutCubic');
  move('wipe', WIPE + 600, WIPE + 1700, 0.58, 'easeInOutCubic');
  move('cx', WIPE + 600, WIPE + 1700, 60 + 1800 * 0.58, 'easeInOutCubic');
  move('wipe', WIPE + 2300, WIPE + 3400, 0, 'easeInOutCubic');
  move('cx', WIPE + 2300, WIPE + 3400, 60, 'easeInOutCubic');
  move('cx', WIPE + 3400, WIPE + 3800, -80, 'easeInOutCubic');

  // How it works: five stations light up in turn, a pulse travelling between them.
  move('how', HOW, HOW + 600, 1, 'easeInOutCubic');
  STATIONS.forEach((_, i) => {
    const t = stationStart(i);
    move('hw', t, t + 600, (i + 0.5) / STATIONS.length, 'easeInOutCubic');
    move(`h${i + 1}`, t + 300, t + 2300, 1, 'easeOutCubic');
  });
  move('hw', OUTRO - 500, OUTRO, 1, 'easeInOutCubic');

  // End titles: the card, then its words one after another, then the sign-off.
  move('outro', OUTRO, OUTRO + 600, 1, 'easeInOutCubic');
  move('ow', OUTRO + 350, OUTRO + 2150, 1, 'linear');
  move('os', OUTRO + 2000, OUTRO + 2800, 1);
  // The end frame: the mark, and the one line that installs it.
  move('end', END, END + 600, 1, 'easeInOutCubic');
  move('en2', END + 500, END + 1200, 1);

  // Every track ends on the last frame, so the composition has one length.
  for (const name of Object.keys(tracks)) if (last(name).at < DURATION) tracks[name].push({ at: DURATION, value: last(name).value });
  return tracks;
}

export const TRACKS = buildTracks();

// ---------------------------------------------------------------- discrete state

const STATUS = ['Reading your notes…', 'Check this list', 'Making the changes…', 'Ready to look at'];

/** Everything on screen that changes in steps rather than smoothly, at `time` ms. */
export function sceneAt(time) {
  const publishing = time >= PUBLISH;
  const index = Math.min(EDITS.length - 1, Math.max(0, Math.floor((time - FIRST_EDIT) / EDIT_LENGTH)));
  const local = time - editStart(index);
  const edit = EDITS[index];
  const typing = Math.min(1, Math.max(0, (local - BEAT.typeFrom) / (BEAT.typeTo - BEAT.typeFrom)));
  const stage = publishing ? 3 : local < BEAT.tick ? 1 : 2;
  const station = Math.min(STATIONS.length - 1, Math.max(0, Math.floor((time - stationStart(0)) / STATION_LENGTH)));
  return {
    edit: index,
    // What the live caption shows: the sentence so far, then nothing once it is a note.
    caption: time < FIRST_EDIT || publishing || local >= BEAT.sheet ? '' : edit.say.slice(0, Math.round(typing * edit.say.length)),
    listening: !publishing && time >= FIRST_EDIT && local >= BEAT.record && local < BEAT.stop,
    ticked: publishing || local >= BEAT.tick,
    status: time >= PUBLISH + 1700 ? 'Published' : STATUS[stage],
    step: time >= PUBLISH + 1700 ? 5 : publishing ? 3 : local < BEAT.tick ? 1 : 2,
    publishing,
    version: time >= PUBLISH + 1400 ? 'v1.1.0' : 'v1.0.0',
    notes: !publishing && time >= FIRST_EDIT && local >= BEAT.stop && local < BEAT.land ? 1 : 0,
    station: time < stationStart(0) ? -1 : station,
  };
}

/** The microphone level while she is talking: a fixed wobble, so every render matches. */
export const levelAt = (time) => 0.3 + 0.7 * Math.abs(Math.sin(time / 83) * Math.sin(time / 31 + 1.3));
