import { useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Checkbox, Input, Radio, RadioGroup, Spinner, Textarea } from '@dhaakon/ui';
import { ProgressSteps } from '@dhaakon/ui/app';
import { agentName, api, BASE, sketchUrl, view } from './api.js';
import { canRecord } from './recorder.js';
import { StaggerItem } from './motion.jsx';
import { ArrowRightIcon, CheckIcon, DrawIcon, PhotoIcon, TargetIcon } from './icons.jsx';
import { ACTIVE, STATUS_TEXT, STATUS_TONE, STEP_OF, STEPS } from './status.js';

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const Empty = ({ children }) => <p className="le-empty">{children}</p>;

/** Thumbnails of sketch images; each opens full size in a new tab. */
function Sketches({ images, label, small = false }) {
  return (
    <div className={small ? 'le-sketches le-sketches--small' : 'le-sketches'} role="group" aria-label={label}>
      {images.map((src, i) => (
        <a key={src} href={sketchUrl(src)} target="_blank" rel="noreferrer">
          <img src={sketchUrl(src)} alt={`${label}, part ${i + 1}`} loading="lazy" />
        </a>
      ))}
    </div>
  );
}

function OlderNote({ live, latest, versions }) {
  if (live === latest) return null;
  const liveV = versions.find((v) => v.tag === live);
  const later = versions.filter((v) => v.tag !== live && versions.indexOf(v) > versions.indexOf(liveV));
  return (
    <Alert tone="info" title={`Building on ${live}`} className="le-older">
      You're on {live}{liveV ? ` from ${fmtShort(liveV.date)}` : ''}. Your change will build on this version. Later
      versions ({later.length > 1 ? `${later[0].tag}–${later.at(-1).tag}` : later[0]?.tag}) stay in History, and you can
      switch back to them any time.
    </Alert>
  );
}

export function NotesPanel({ notes, call, onDone, onOlder, live, latest, versions }) {
  return (
    <>
      {notes.length === 0 && <Empty>No notes yet. Record or type what you'd like changed.</Empty>}
      <ul className="le-list">
        {notes.map((n, i) => (
          <StaggerItem key={n.id} index={i} className="dhk-card le-card">
            <div className="le-meta">
              <span>On <span className="dhk-mono">{n.route}</span></span>
              {n.pointed?.edit_id && <Badge><TargetIcon /> {n.pointed.text || n.pointed.edit_id}</Badge>}
              {n.attachments.map((a) => <Badge key={a}><PhotoIcon /> {a}</Badge>)}
              {n.sketch && <Badge><DrawIcon /> Sketch</Badge>}
            </div>
            {n.sketch && <Sketches images={n.sketch.marks.map((m) => m.image)} label="Your sketch" />}
            <p className="le-said">
              {n.status === 'transcribing' ? <span className="le-muted le-inline"><Spinner size="sm" label={null} /> Writing down what you said…</span>
                : n.status === 'failed' ? <span className="le-muted">Couldn't hear that one — try again?</span>
                  : n.said}
            </p>
            <div className="le-actions">
              {n.audio && <audio controls preload="none" src={BASE + n.audio} />}
              <Button variant="link" onClick={() => call(() => api(`notes/${n.id}`, { method: 'DELETE' }))}>Remove</Button>
            </div>
          </StaggerItem>
        ))}
      </ul>
      {notes.length > 0 && (
        <>
          {onOlder && <OlderNote live={live} latest={latest} versions={versions} />}
          <Button variant="primary" size="lg" block className="le-cta" onClick={onDone} iconEnd={<ArrowRightIcon />}>
            Done: turn these into changes
          </Button>
        </>
      )}
    </>
  );
}

export function TypePanel({ followup, saving, files, sketched, onAddPhoto, onSave, onCancel, onRecordInstead }) {
  const [text, setText] = useState('');
  const ready = Boolean(text.trim()) || sketched;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ready) onSave(text.trim()).then(() => setText('')); }}>
      <Textarea
        rows={4}
        autoFocus
        aria-label={followup ? 'Your reply' : 'Your note'}
        placeholder={followup ? 'e.g. "Use this photo instead" or "Closer, but make the heading a bit smaller"' : 'e.g. "Make the Services heading softer, like the logo"'}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {files.length > 0 && (
        <p className="le-muted le-small le-inline"><PhotoIcon /> {files.map((f) => f.name).join(', ')} will go with this.</p>
      )}
      {sketched && <p className="le-muted le-small le-inline"><DrawIcon /> Your sketch goes with this.</p>}
      <div className="le-actions">
        <Button type="submit" variant="primary" disabled={saving || !ready}>{followup ? `Send to ${agentName}` : 'Save note'}</Button>
        <Button variant="outline" onClick={onAddPhoto} iconStart={<PhotoIcon />}>{files.length ? 'Add another' : 'Add photo'}</Button>
        {canRecord() && <Button variant="outline" onClick={onRecordInstead} iconStart={<span className="le-dot" aria-hidden="true" />}>Record instead</Button>}
        <Button variant="link" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function ChangesPanel({ requests, data, call, viewing, onNotQuite }) {
  if (!requests.length) return <Empty>No changes yet.</Empty>;
  return (
    <ul className="le-list">
      {requests.map((r, i) => (
        <StaggerItem key={r.id} index={i} className="dhk-card le-card" data-status={r.status}>
          <div className="le-meta">
            <span className="le-card__title">Change #{r.id}</span>
            <span>{fmtShort(r.created_at)}</span>
            <Badge tone={STATUS_TONE[r.status] ?? 'neutral'} dot={ACTIVE.includes(r.status)}>{STATUS_TEXT[r.status] ?? r.status}</Badge>
            {r.version && <Badge className="dhk-mono">{r.version}</Badge>}
          </div>
          {r.status !== 'published' && (
            <ProgressSteps className="le-steps" steps={STEPS} current={STEP_OF[r.status] ?? 0} label={`Change #${r.id} progress`} />
          )}
          <RequestBody r={r} data={data} call={call} viewing={viewing} onNotQuite={onNotQuite} />
        </StaggerItem>
      ))}
    </ul>
  );
}

function RequestBody({ r, data, call, viewing, onNotQuite }) {
  const [items, setItems] = useState(null);
  const [answers, setAnswers] = useState({});
  const summary = r.summary;

  useEffect(() => {
    if (summary) setItems(summary.items.map((i) => ({ include: i.include, owner_summary: i.owner_summary })));
  }, [r.id, r.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const discard = () => window.confirm('Throw this change away?') && call(() => api(`requests/${r.id}/discard`, { method: 'POST' }), 'Discarded.');

  if (ACTIVE.includes(r.status)) {
    return (
      <div className="le-progress">
        <ul>{(r.progress.length ? r.progress : [STATUS_TEXT[r.status]]).map((p, i) => <li key={i}>{p}</li>)}</ul>
        {r.status !== 'publishing' && <p className="le-muted le-small">You can keep browsing; this bar will tell you when it's ready.</p>}
      </div>
    );
  }

  if (r.status === 'awaiting_review' && summary && items) {
    const qs = summary.questions;
    const answerOf = (q, i) => (answers[i] ?? q.answer ?? '').trim();
    // An answered open question can become new checklist items, so the list
    // gets rethought (and comes back here) before anything goes to Claude.
    const rethink = qs.some((q, i) => q.item === null && answerOf(q, i)) || !items.some((i) => i.include);
    const canSend = items.some((i) => i.include) || qs.some((q, i) => answerOf(q, i));
    const submit = async () => {
      await call(() =>
        api(`requests/${r.id}`, {
          method: 'PATCH',
          body: { items, questions: qs.map((q, i) => ({ answer: answerOf(q, i) })) },
        }),
      );
      await call(() => api(`requests/${r.id}/submit`, { method: 'POST' }), rethink ? 'Thanks — updating the list.' : `Sent to ${agentName}.`);
    };
    const patch = (i, change) => setItems((all) => all.map((x, j) => (j === i ? { ...x, ...change } : x)));
    return (
      <>
        {summary.fallback && <p className="le-muted">I couldn't tidy this one up, so here's what you said. Edit it if needed.</p>}
        {summary.items.length === 0 && <p className="le-muted">Answer below and I'll turn it into a list for you to check.</p>}
        <ol className="le-checklist">
          {summary.items.map((item, i) => (
            <li key={i}>
              <Checkbox isSelected={items[i]?.include ?? true} onChange={(include) => patch(i, { include })} aria-label={`Include change ${i + 1}`} />
              <div>
                <Textarea
                  className="le-inline-area"
                  aria-label={`Change ${i + 1}`}
                  rows={Math.min(6, Math.ceil((items[i]?.owner_summary ?? '').length / 52) + 1)}
                  value={items[i]?.owner_summary ?? ''}
                  onChange={(e) => patch(i, { owner_summary: e.target.value })}
                />
                {item.sketches?.length > 0 && <Sketches images={item.sketches} label={`From your sketch, for change ${i + 1}`} small />}
              </div>
            </li>
          ))}
        </ol>
        {qs.map((q, i) => (
          <Question key={i} q={q} value={answers[i] ?? q.answer ?? ''} onChange={(v) => setAnswers((a) => ({ ...a, [i]: v }))} />
        ))}
        {r.base_version !== r.latest_at_creation && (
          <OlderNote live={r.base_version} latest={r.latest_at_creation} versions={data.versions} />
        )}
        <div className="le-actions">
          <Button variant="primary" onClick={submit} disabled={!canSend}>{rethink ? 'Update the list' : `Send to ${agentName}`}</Button>
          <Button variant="link" onClick={discard}>Discard</Button>
        </div>
      </>
    );
  }

  const report = r.report?.items ?? [];
  const asks = report.filter((i) => i.status === 'needs_clarification');
  const sendAnswers = () => {
    const text = asks.map((a, i) => `Q: ${a.question}\nA: ${answers[`r${i}`] ?? ''}`).join('\n\n');
    return call(() => api(`requests/${r.id}/followup`, { method: 'POST', body: { text } }), `Thanks — ${agentName} is on it.`);
  };

  return (
    <>
      {report.length > 0 && (
        <ul className="le-report">
          {report.map((i) => (
            <li key={i.item} data-status={i.status}>
              <span className="le-report__mark" aria-hidden="true">{i.status === 'done' ? <CheckIcon /> : i.status === 'skipped' ? '–' : '?'}</span>
              <span>{i.note}</span>
            </li>
          ))}
        </ul>
      )}
      {asks.length > 0 && r.status !== 'published' && (
        <>
          {asks.map((a, i) => (
            <Question key={i} q={{ ask: a.question, options: [] }} value={answers[`r${i}`] ?? ''} onChange={(v) => setAnswers((x) => ({ ...x, [`r${i}`]: v }))} />
          ))}
          <div className="le-actions">
            <Button variant="primary" onClick={sendAnswers}>Send answers</Button>
            <Button variant="outline" onClick={() => onNotQuite(r.id)}>Reply with a photo or note</Button>
          </div>
        </>
      )}
      {r.error && (
        <Alert tone="danger" className="le-older">
          {r.status === 'failed' ? `This one needs ${data.dev}, who's been told.` : r.error.split('\n')[0]}
        </Alert>
      )}
      {r.status === 'failed' && r.error && <details className="le-details"><summary>Details</summary><pre>{r.error}</pre></details>}
      <div className="le-actions">
        {r.status === 'ready_for_preview' && (
          <>
            {viewing === `req-${r.id}` ? (
              <Button variant="outline" onClick={() => view('live')}>See before</Button>
            ) : (
              <Button variant="outline" onClick={() => view(`req-${r.id}`, routeOf(r))}>Preview</Button>
            )}
            <Button variant="primary" onClick={() => call(() => api(`requests/${r.id}/publish`, { method: 'POST' }), 'Publishing…')}>
              Publish
            </Button>
            <Button variant="outline" onClick={() => onNotQuite(r.id)}>Not quite</Button>
          </>
        )}
        {r.status === 'failed' && (
          <Button variant="outline" onClick={() => call(() => api(`requests/${r.id}/followup`, { method: 'POST', body: { text: 'Please try that again.' } }))}>
            Try again
          </Button>
        )}
        {['ready_for_preview', 'needs_answers', 'failed'].includes(r.status) && <Button variant="link" onClick={discard}>Discard</Button>}
        {r.status === 'published' && r.version === data.live && <span className="le-muted le-small le-inline"><CheckIcon /> Live on the website</span>}
      </div>
    </>
  );
}

const routeOf = (r) => r.summary?.items?.find((i) => i.include && i.route && i.route !== '*' && !i.route.includes(':'))?.route ?? '/';

function Question({ q, value, onChange }) {
  const options = q.options ?? [];
  const chosen = options.includes(value) ? value : null;
  return (
    <div className="le-question">
      <div className="dhk-eyebrow">Question</div>
      <p className="le-ask">{q.ask}</p>
      {options.length > 0 && (
        <RadioGroup aria-label={q.ask} value={chosen} onChange={onChange} className="le-options">
          {options.map((o) => <Radio key={o} value={o}>{o}</Radio>)}
        </RadioGroup>
      )}
      <Input
        aria-label={options.length ? 'Or type your own answer' : q.ask}
        placeholder={options.length ? 'Or type your own answer' : 'Your answer'}
        value={chosen ? '' : value}
        onChange={(e) => onChange(e.target.value)}
      />
      {chosen && <Button variant="link" className="le-small" onClick={() => onChange('')}>Clear my answer</Button>}
    </div>
  );
}

export function HistoryPanel({ versions, live, latest, call, viewing }) {
  const ordered = useMemo(() => [...versions].reverse(), [versions]);
  return (
    <ul className="le-list le-history">
      {ordered.map((v, i) => (
        <StaggerItem key={v.tag} index={i} className="dhk-card le-card" data-live={v.tag === live || undefined}>
          {v.thumbnail ? <img src={BASE + v.thumbnail} alt="" loading="lazy" /> : <div className="le-thumb-empty" />}
          <div>
            <div className="le-meta">
              <span className="le-card__title dhk-mono">{v.tag}</span>
              <span>{fmtDate(v.date)}</span>
              {v.tag === live && <Badge solid>Live</Badge>}
              {v.tag === latest && v.tag !== live && <Badge>Latest</Badge>}
              {viewing === v.tag && <Badge tone="info">Looking at this</Badge>}
            </div>
            <ul className="le-lines">{v.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
            {v.set_aside_by && <p className="le-muted le-small">Set aside when {v.set_aside_by} was built on {versions.find((x) => x.tag === v.set_aside_by)?.based_on ?? 'an earlier version'}</p>}
            {v.tag !== live && (
              <div className="le-actions">
                <Button size="sm" variant="outline" onClick={() => view(v.tag, v.route || '/')}>Preview</Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => call(() => api('live', { method: 'POST', body: { version: v.tag } })).then((r) => r && view('live'))}
                >
                  Make this live
                </Button>
              </div>
            )}
          </div>
        </StaggerItem>
      ))}
    </ul>
  );
}
