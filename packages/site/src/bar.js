// Puts the real edit bar on this page, and lets the page press its buttons.
// The bar is the same source the daemon serves (packages/bar); only what it
// talks to is different: the stand-in in demo.js.
const HIDDEN_KEY = 'live-edits-hidden';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function createBar(demo) {
  let ready = null;
  let unmount = null;

  const load = () => (ready ??= import('./edit-bar.js').then((module) => {
    module.configure({ base: './demo/', agent: 'the demo', ...demo.bar });
    return module;
  }));
  const buttons = () => [...document.getElementById('live-edits-root')?.shadowRoot?.querySelectorAll('button') ?? []];
  const named = (name) => (typeof name === 'string'
    ? buttons().find((b) => b.getAttribute('aria-label') === name) ?? buttons().find((b) => b.textContent.trim() === name)
    : buttons().find((b) => name.test(b.textContent.trim())));
  async function until(find, patience = 3000) {
    for (let waited = 0; waited < patience; waited += 40) {
      const found = find();
      if (found) return found;
      await sleep(40);
    }
    return null;
  }

  async function mount() {
    const module = await load();
    unmount?.();
    unmount = module.mount({ theme: 'dark', fonts: false });
  }
  /** Out of its corner tab, if that is where it is. */
  async function open() {
    if (!unmount) await mount();
    await until(() => buttons().length);
    named('Show the edit bar')?.click();
  }

  return {
    mount,
    /** On the page, open or as a tab, whichever this browser had last. */
    ensure: () => unmount ?? mount(),
    load,
    open,
    /** The real page reloads for a preview, which closes the bar's panel. This does the same. */
    remount: () => unmount && setTimeout(mount),
    /** Close the message that is showing. A real build outlasts its “Sent to Claude”; the demo is quicker, and the message would sit on the buttons that come next. */
    hush: () => document.getElementById('live-edits-root')?.shadowRoot?.querySelector('.dhk-toast button')?.click(),
    /** Start open unless this browser has a preference. */
    prefer(shown) {
      try {
        if (localStorage.getItem(HIDDEN_KEY) === null) localStorage.setItem(HIDDEN_KEY, String(!shown));
      } catch {
        /* private mode: it starts as a tab */
      }
    },
    async press(name) {
      await open();
      const button = await until(() => named(name));
      if (!button) return false;
      // Someone on the keyboard goes along to the bar.
      button.focus({ preventScroll: true });
      if (button.getAttribute('aria-pressed') !== 'true') button.click();
      return true;
    },
  };
}
