import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button, ButtonGroup, DhaakonProvider, Input, Spinner, useToast } from '@dhaakon/ui';
import { CssMotionConfig, cssMotion, useMotionValue } from '@dhaakon/motion/react';
import { agentName, api, ApiError, currentView, setToken, subscribe, view } from './api.js';
import { canRecord, startRecording } from './recorder.js';
import { pickElement } from './picker.js';
import { createInkSurface } from './ink/surface.js';
import { captureSketch } from './ink/capture.js';
import { DrawToolbar } from './ink/DrawToolbar.jsx';
import { LevelDot, motionTokens, POP, Presence, SLIDE_UP } from './motion.jsx';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DrawIcon,
  PencilIcon,
  PhotoIcon,
  TargetIcon,
} from './icons.jsx';
import { ChangesPanel, HistoryPanel, NotesPanel, TypePanel } from './panels.jsx';
import { ACTIVE, NEEDS_YOU } from './status.js';

const HIDDEN_KEY = 'live-edits-hidden';

const REST = { opacity: 1, transform: 'none' };
const TOAST_LABEL = { neutral: 'Live edits', success: 'Got it', danger: 'That didn’t work', accent: 'Your turn' };

export function App({ host, theme }) {
  // The bar is in English on every site. Without a locale the kit takes the
  // page's, and would lay the bar out right to left on an Arabic one. The label
  // tells its messages from those of a site that is built on the kit itself.
  return (
    <DhaakonProvider theme={theme} locale="en" toasts={{ label: 'Edit bar messages' }} className="le">
      <CssMotionConfig tokens={motionTokens}>
        <Bar host={host} />
      </CssMotionConfig>
    </DhaakonProvider>
  );
}

function Bar({ host }) {
  const [data, setData] = useState(null);
  const [needToken, setNeedToken] = useState(false);
  const [panel, setPanel] = useState(null); // notes | changes | history | type
  const [rec, setRec] = useState(null); // { caption } while recording
  const level = useMotionValue(0); // microphone level, 0–1, written per audio frame
  const recorder = useRef(null);
  const [pointed, setPointed] = useState(null); // { info, screenshot }
  const [files, setFiles] = useState([]);
  const [followupFor, setFollowupFor] = useState(null);
  // Draw mode. The surface (ink/surface.js) is made on first use and keeps
  // the sketch until it is saved with a note or cleared; React only hears
  // about finished strokes, never the drawing itself.
  const ink = useRef(null);
  const [draw, setDraw] = useState(false);
  const [sketch, setSketch] = useState({ count: 0, canUndo: false, canRedo: false });
  const [brush, setBrushState] = useState({ tool: 'pen', color: 0, size: 1 });
  // Collapsed to a small tab by default, so the site can be looked at as
  // visitors see it; remembered per browser.
  const [hidden, setHiddenState] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const setHidden = (value) => {
    setHiddenState(value);
    try {
      localStorage.setItem(HIDDEN_KEY, String(value));
    } catch {
      /* private mode: just this page */
    }
  };
  // Hiding always works when asked for, even over a preview; that choice
  // lasts for this page view only, so the next page shows the banner again.
  const [tucked, setTucked] = useState(false);
  const hiddenAt = useRef(0);
  const hide = () => {
    hiddenAt.current = Date.now();
    stopDrawing(false);
    // On a phone a message spans the bottom of the screen, right where the tab appears.
    hush();
    setPanel(null);
    setTucked(true);
    setHidden(true);
  };
  const show = () => {
    // The tab appears right where the hide button was: ignore the tail of
    // the same tap (some touch browsers deliver a second click there).
    if (Date.now() - hiddenAt.current < 500) return;
    setTucked(false);
    setHidden(false);
  };
  const [saving, setSaving] = useState(false);
  const fileInput = useRef(null);
  const viewing = currentView();
  const collapsed = hidden && !rec && (tucked || (!followupFor && viewing === 'live'));

  // The sketch is only on screen while the bar is: tucked away, the page
  // looks the way visitors see it.
  useEffect(() => {
    ink.current?.setVisible(!collapsed);
  }, [collapsed]);
  useEffect(() => () => ink.current?.destroy(), []);

  // One message at a time: a new one replaces whatever is still showing.
  const { toast, dismiss } = useToast();
  const lastToast = useRef(null);
  const hush = useCallback(() => {
    if (lastToast.current) dismiss(lastToast.current);
    lastToast.current = null;
  }, [dismiss]);
  const say = useCallback(
    (text, tone = 'neutral') => {
      hush();
      lastToast.current = toast({ title: TOAST_LABEL[tone], description: text, tone, duration: 5000 });
    },
    [toast, hush],
  );
  const fail = useCallback((err) => say(err.message, 'danger'), [say]);

  const refresh = useCallback(async () => {
    try {
      setData(await api('state'));
      setNeedToken(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 401)) setNeedToken(true);
      else fail(err);
    }
  }, [fail]);

  useEffect(() => {
    refresh();
    let t;
    const stop = subscribe((msg) => {
      // 'hello' arrives on every (re)connect, e.g. after a server restart.
      if (msg.type === 'changed' || msg.type === 'event' || msg.type === 'hello') {
        clearTimeout(t);
        t = setTimeout(refresh, 200);
      }
    });
    return () => {
      stop();
      clearTimeout(t);
    };
  }, [refresh]);

  // A preview that no longer exists (published or discarded): back to live.
  useEffect(() => {
    if (!data) return;
    const m = /^req-(\d+)$/.exec(viewing);
    if (m && !data.requests.some((r) => r.id === Number(m[1]) && r.has_preview)) view('live');
  }, [data, viewing]);

  const call = useCallback(
    async (fn, ok) => {
      try {
        const res = await fn();
        if (ok) say(ok, 'success');
        await refresh();
        return res;
      } catch (err) {
        fail(err);
        return null;
      }
    },
    [refresh, say, fail],
  );

  // ------------------------------------------------------------ notes

  async function saveNote({ blob, type, caption, typed }) {
    setSaving(true);
    const form = new FormData();
    const surface = ink.current;
    const sketched = surface?.count > 0;
    if (sketched) {
      try {
        const { sketch: data, images } = await captureSketch(surface.strokes, { host });
        form.append('sketch', JSON.stringify(data));
        for (const [image, name] of images) form.append('sketch_images', image, name);
      } catch (err) {
        setSaving(false);
        return fail(new Error(`I couldn't save the sketch (${err.message}). Try again?`));
      }
    }
    form.append('route', location.pathname);
    if (caption) form.append('caption', caption);
    if (typed) form.append('typed', typed);
    if (pointed) form.append('pointed', JSON.stringify(pointed.info));
    if (blob) form.append('audio', blob, type.includes('mp4') ? 'note.mp4' : 'note.webm');
    for (const f of files) form.append('attachments', f, f.name);
    if (pointed?.screenshot) form.append('attachments', pointed.screenshot, 'pointed-element.png');
    try {
      const { id } = await api('notes', { method: 'POST', form });
      setPointed(null);
      setFiles([]);
      if (sketched) {
        surface.reset();
        stopDrawing(false);
      }
      if (followupFor) {
        await api(`requests/${followupFor}/followup`, { method: 'POST', body: { noteIds: [id] } });
        setFollowupFor(null);
        setPanel('changes');
        say(`${agentName[0].toUpperCase()}${agentName.slice(1)} is adjusting the change.`, 'success');
      } else {
        say(sketched ? 'Sketch saved. Add more, or tap Done.' : 'Note saved. Add more, or tap Done.', 'success');
      }
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  }

  async function toggleRecord() {
    if (recorder.current) {
      const r = recorder.current;
      recorder.current = null;
      setRec(null);
      level.set(0);
      const result = await r.stop();
      if (result.blob.size < 2000 && !result.caption) return say("That was very short — I didn't catch anything.", 'danger');
      await saveNote(result);
      return;
    }
    try {
      setRec({ caption: '' });
      recorder.current = await startRecording({
        onCaption: (caption) => setRec((s) => s && { ...s, caption }),
        onLevel: (value) => level.set(value),
      });
    } catch {
      setRec(null);
      say("I couldn't use the microphone. Check the browser's permission, or type instead.", 'danger');
    }
  }

  async function point() {
    setPanel(null);
    say('Tap the part of the page you mean. Esc to cancel.', 'accent');
    const picked = await pickElement(host);
    if (picked) {
      setPointed(picked);
      say('Got it. Now record or type what to change about it.', 'accent');
    } else hush();
  }

  // ------------------------------------------------------------ drawing

  function surfaceFor() {
    if (!ink.current) {
      ink.current = createInkSurface({ root: host.shadowRoot, host, onChange: setSketch });
      ink.current.setTool(brush.tool);
      ink.current.setColor(brush.color);
      ink.current.setSize(brush.size);
    }
    return ink.current;
  }

  function startDrawing() {
    setPanel(null);
    const surface = surfaceFor();
    surface.setVisible(true);
    surface.setActive(true);
    setDraw(true);
    const touch = matchMedia('(pointer: coarse)').matches;
    say(touch ? 'Draw on the page. Scroll with two fingers.' : 'Draw on the page. Scroll as usual.', 'accent');
  }

  function stopDrawing(announce = true) {
    if (!ink.current?.active) return;
    ink.current.setActive(false);
    setDraw(false);
    if (announce && ink.current.count) say('Your sketch goes with your next note.', 'accent');
    else hush();
  }

  // Small, medium or large carries over between tools; each tool has its own sizes.
  const brushNow = useRef(brush);
  const setBrush = (change) => {
    const next = { ...brushNow.current, ...change };
    brushNow.current = next;
    const surface = surfaceFor();
    surface.setTool(next.tool);
    surface.setColor(next.color);
    surface.setSize(next.size);
    setBrushState(next);
  };

  // Keys while drawing: Esc stops, Ctrl/Cmd+Z undoes, P/H/E pick a tool.
  useEffect(() => {
    if (!draw) return undefined;
    const onKey = (e) => {
      const typing = e.composedPath().some((n) => n instanceof HTMLElement && (n.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)));
      if (typing) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (e.key === 'Escape' && !panel && !recorder.current) stopDrawing();
      else if (mod && key === 'z') ink.current[e.shiftKey ? 'redo' : 'undo']();
      else if (mod && key === 'y') ink.current.redo();
      else if (!mod && !e.altKey && { p: 'pen', h: 'highlighter', e: 'eraser' }[key]) setBrush({ tool: { p: 'pen', h: 'highlighter', e: 'eraser' }[key] });
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [draw, panel]); // eslint-disable-line react-hooks/exhaustive-deps

  async function done() {
    const id = await call(() => api('requests', { method: 'POST', body: {} }).then((r) => r.id));
    if (id) openPanel('changes');
  }

  // Opening a panel is what the last message asked for, and on a phone that
  // message would lie over the panel's buttons.
  function openPanel(name) {
    hush();
    setPanel(name);
  }
  const toggle = (name) => (panel === name ? setPanel(null) : openPanel(name));

  if (!data && !needToken) {
    return (
      <div className="le-bar le-bar--quiet">
        <Spinner size="sm" label={null} />
        <span className="le-muted">Loading the edit bar…</span>
      </div>
    );
  }

  if (needToken) return <TokenBar onSave={(v) => { setToken(v); refresh(); }} />;

  const { versions, live, latest, notes, requests } = data;
  const liveIdx = versions.findIndex((v) => v.tag === live);
  const attention = requests.filter((r) => NEEDS_YOU.includes(r.status)).length;
  const working = requests.some((r) => ACTIVE.includes(r.status));
  const onOlder = live !== latest;
  const step = (by) => call(() => api('live', { method: 'POST', body: { step: by } })).then((r) => r && location.reload());

  // Open by default while recording, replying, or looking at a preview/older
  // version — that banner is context she shouldn't lose. If she hides the bar
  // anyway, the tab carries the context instead.
  if (collapsed) {
    const previewing = /^req-(\d+)$/.exec(viewing);
    return (
      <cssMotion.button
        key="tab"
        className="le-tab"
        initial={POP}
        animate={REST}
        transition="surface.enter"
        onClick={show}
        aria-label="Show the edit bar"
      >
        <PencilIcon />
        {viewing === 'live' ? 'Edit' : previewing ? `Preview #${previewing[1]}` : viewing}
        {(attention > 0 || working) && (
          <Badge tone={attention ? 'accent' : 'neutral'} solid={attention > 0}>
            {working && !attention ? '…' : attention}
          </Badge>
        )}
      </cssMotion.button>
    );
  }

  const sheetTitle = {
    notes: 'Your notes',
    changes: 'Changes',
    history: 'History',
    type: followupFor ? `Reply to change #${followupFor}` : 'Type a note',
  }[panel];

  return (
    <>
      <Presence show={Boolean(panel)} className="le-sheet" role="dialog" aria-label={sheetTitle}>
        <header className="le-sheet__head">
          <div>
            <div className="dhk-eyebrow">{data.name}</div>
            <h2 className="le-sheet__title">{sheetTitle}</h2>
          </div>
          <Button variant="ghost" className="le-icon-btn" onClick={() => setPanel(null)} aria-label="Close">
            <CloseIcon />
          </Button>
        </header>
        <div className="le-sheet__body">
          {panel === 'notes' && <NotesPanel notes={notes} call={call} onDone={done} onOlder={onOlder} live={live} latest={latest} versions={versions} />}
          {panel === 'changes' && (
            <ChangesPanel
              requests={requests}
              data={data}
              call={call}
              viewing={viewing}
              onNotQuite={(id) => {
                setFollowupFor(id);
                openPanel('type');
              }}
            />
          )}
          {panel === 'history' && <HistoryPanel versions={versions} live={live} latest={latest} call={call} viewing={viewing} />}
          {panel === 'type' && (
            <TypePanel
              followup={followupFor}
              saving={saving}
              files={files}
              sketched={sketch.count > 0}
              onAddPhoto={() => fileInput.current.click()}
              onRecordInstead={() => {
                setPanel(null);
                toggleRecord();
              }}
              onSave={async (text) => {
                await saveNote({ typed: text });
                if (!followupFor) setPanel(null);
              }}
              onCancel={() => {
                setFollowupFor(null);
                setPanel(null);
              }}
            />
          )}
        </div>
      </Presence>

      <cssMotion.div
        key="bar"
        className="le-bar"
        role="toolbar"
        aria-label="Edit the website"
        initial={SLIDE_UP}
        animate={REST}
        transition="surface.enter"
      >
        <ViewingBanner viewing={viewing} live={live} call={call} />

        {followupFor && !panel && (
          <div className="le-banner">
            <span className="dhk-eyebrow">Reply · change #{followupFor}</span>
            <span>
              Add a photo if you like, then record or{' '}
              <Button variant="link" onClick={() => openPanel('type')}>type it</Button>.
            </span>
            <Button variant="link" onClick={() => setFollowupFor(null)}>Cancel</Button>
          </div>
        )}

        {draw && rec && <div className="le-caption le-caption--draw" aria-live="polite">{rec.caption || 'Listening… say what you’re drawing.'}</div>}

        {draw ? (
          <DrawToolbar
            brush={brush}
            ink={sketch}
            rec={rec}
            level={level}
            saving={saving}
            canRecord={canRecord()}
            onBrush={setBrush}
            onUndo={() => ink.current.undo()}
            onRedo={() => ink.current.redo()}
            onClear={() => ink.current.clear()}
            onRecord={toggleRecord}
            onType={() => toggle('type')}
            onSave={() => saveNote({})}
            onClose={() => stopDrawing()}
          />
        ) : (
        <div className="le-row">
          <div className="le-group">
            <Button
              variant={rec ? 'primary' : 'outline'}
              className={rec ? 'le-rec is-on' : 'le-rec'}
              onClick={toggleRecord}
              disabled={saving || !canRecord()}
              title={canRecord() ? undefined : 'Recording needs the secure (https) link. You can type instead.'}
              iconStart={<LevelDot level={level} live={Boolean(rec)} />}
            >
              {rec ? 'Stop' : 'Record'}
            </Button>
            {!rec && (
              <ButtonGroup className="le-tools">
                <Button variant="outline" aria-pressed={panel === 'type'} onClick={() => toggle('type')} disabled={saving} aria-label="Type a note" iconStart={<PencilIcon />}>
                  <span className="le-label">Type</span>
                </Button>
                <Button variant="outline" aria-pressed={Boolean(pointed)} onClick={point} disabled={saving} aria-label="Point at something" iconStart={<TargetIcon />}>
                  <span className="le-label">Point</span>
                </Button>
                <Button variant="outline" aria-pressed={files.length > 0} onClick={() => fileInput.current.click()} disabled={saving} aria-label="Add a photo" iconStart={<PhotoIcon />}>
                  <span className="le-label">Photo</span>
                </Button>
                <Button variant="outline" aria-pressed={sketch.count > 0} onClick={startDrawing} disabled={saving} aria-label="Draw on the page" iconStart={<DrawIcon />}>
                  <span className="le-label">Draw</span>
                </Button>
              </ButtonGroup>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                // Copy the files out *before* clearing the input: the state
                // update runs later, when the FileList would already be empty.
                const picked = [...e.target.files];
                e.target.value = '';
                if (!picked.length) return;
                setFiles((f) => [...f, ...picked]);
                const what = picked.length > 1 ? `${picked.length} photos` : 'Photo';
                say(followupFor ? `${what} added. Now record or type what to do with it.` : `${what} added. It goes with your next note.`, 'accent');
              }}
            />
          </div>

          {rec ? (
            <div className="le-caption" aria-live="polite">{rec.caption || 'Listening… say what you’d like changed.'}</div>
          ) : (
            <div className="le-group le-grow">
              {pointed && (
                <span className="le-chip">
                  <TargetIcon />
                  <span className="le-chip__text">
                    {pointed.info.text ? `“${pointed.info.text.slice(0, 28)}${pointed.info.text.length > 28 ? '…' : ''}”` : pointed.info.tag}
                  </span>
                  <button aria-label="Remove what you pointed at" onClick={() => setPointed(null)}><CloseIcon /></button>
                </span>
              )}
              {sketch.count > 0 && (
                <span className="le-chip">
                  <DrawIcon />
                  <button className="le-chip__text le-chip__open" onClick={startDrawing} aria-label="Keep drawing">
                    Sketch · {sketch.count} line{sketch.count > 1 ? 's' : ''}
                  </button>
                  <button aria-label="Throw the sketch away" onClick={() => ink.current?.reset()}><CloseIcon /></button>
                </span>
              )}
              {files.map((f, i) => (
                <span className="le-chip" key={i}>
                  <PhotoIcon />
                  <span className="le-chip__text">{f.name.slice(0, 18)}</span>
                  <button aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}><CloseIcon /></button>
                </span>
              ))}
              {saving && <span className="le-muted le-inline"><Spinner size="sm" label={null} /> Saving…</span>}
              {notes.length > 0 && (
                <>
                  <Button variant="outline" aria-pressed={panel === 'notes'} onClick={() => toggle('notes')}>
                    {notes.length} note{notes.length > 1 ? 's' : ''}
                  </Button>
                  <Button variant="primary" onClick={done} iconEnd={<ArrowRightIcon />}>Done</Button>
                </>
              )}
              {(attention > 0 || working) && (
                <Button
                  variant="outline"
                  aria-pressed={panel === 'changes'}
                  onClick={() => toggle('changes')}
                  iconStart={working ? <Spinner size="sm" label={null} /> : <span className="le-dot le-dot--signal" aria-hidden="true" />}
                >
                  {attention ? `${attention} change${attention > 1 ? 's' : ''} need${attention > 1 ? '' : 's'} you` : 'Working…'}
                </Button>
              )}
              {!attention && !working && requests.length > 0 && (
                <Button variant="ghost" aria-pressed={panel === 'changes'} onClick={() => toggle('changes')}>Changes</Button>
              )}
            </div>
          )}

          <div className="le-group le-versions">
            <ButtonGroup className="le-stepper" label="Published versions">
              <Button variant="outline" className="le-icon-btn" aria-label="Previous version" disabled={liveIdx <= 0} onClick={() => step(-1)}>
                <ChevronLeftIcon />
              </Button>
              <Button variant="outline" className="le-version" aria-pressed={panel === 'history'} onClick={() => toggle('history')} title="History">
                <span className="dhk-mono">{live}</span>
                <span className="le-hint">{live === latest ? 'Latest' : 'Older'}</span>
              </Button>
              <Button variant="outline" className="le-icon-btn" aria-label="Next version" disabled={liveIdx >= versions.length - 1} onClick={() => step(1)}>
                <ChevronRightIcon />
              </Button>
            </ButtonGroup>
            <Button
              variant="ghost"
              className="le-icon-btn"
              aria-label="Hide the edit bar"
              title="Hide"
              disabled={Boolean(rec)}
              onClick={hide}
            >
              <ChevronDownIcon />
            </Button>
          </div>
        </div>
        )}
      </cssMotion.div>
    </>
  );
}

// ------------------------------------------------------------ pieces

function TokenBar({ onSave }) {
  const [value, setValue] = useState('');
  return (
    <div className="le-bar">
      <form className="le-row" onSubmit={(e) => { e.preventDefault(); onSave(value); }}>
        <label className="dhk-eyebrow" htmlFor="le-token">Access code</label>
        <Input id="le-token" mono className="le-token" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Enter the code to make changes" autoFocus />
        <Button type="submit" variant="primary">Unlock</Button>
      </form>
    </div>
  );
}

function ViewingBanner({ viewing, live, call }) {
  if (viewing === 'live') return null;
  const req = /^req-(\d+)$/.exec(viewing);
  if (req) {
    return (
      <div className="le-banner le-banner--signal">
        <span className="dhk-eyebrow">Preview · change #{req[1]}</span>
        <span>Not live yet.</span>
        <ButtonGroup label="Compare">
          <Button size="sm" variant="outline" onClick={() => view('live')}>Before</Button>
          <Button size="sm" variant="primary" aria-pressed="true">After</Button>
        </ButtonGroup>
        <Button variant="link" onClick={() => view('live')}>Back to the live site</Button>
      </div>
    );
  }
  return (
    <div className="le-banner le-banner--signal">
      <span className="dhk-eyebrow">Looking at <span className="dhk-mono">{viewing}</span></span>
      <span>The live site is <span className="dhk-mono">{live}</span>.</span>
      <Button
        size="sm"
        variant="primary"
        onClick={() => call(() => api('live', { method: 'POST', body: { version: viewing } })).then((r) => r && view('live'))}
      >
        Make this live
      </Button>
      <Button variant="link" onClick={() => view('live')}>Back to the live site</Button>
    </div>
  );
}
