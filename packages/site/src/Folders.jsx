import { Part, Section, Title, usePage } from './Part.jsx';

const pad = (n) => String(n).padStart(4, '0');
const WORKING = ['implementing', 'building', 'needs_answers', 'ready_for_preview', 'publishing'];

/** What livedit keeps in the site's repository, at this moment of the demo. */
export function Folders() {
  const { snap } = usePage();
  const underway = snap.requests.filter((r) => WORKING.includes(r.status));
  const previews = underway.filter((r) => r.has_preview);
  const newest = snap.versions.at(-1);
  return (
    <Section id="folders">
      <div className="split">
        <Title id="folders-title" />
        <Part id="folders-text" as="p" className="prose" />
      </div>
      <div className="disk dhk-dark">
        <div className="disk__tree">
          <h3>your-site/.live-edits/</h3>
          <ul>
            <li>
              <span className="disk__dir">releases/</span>
              <ul>
                {snap.versions.map((v) => <li key={v.tag} className={v.tag === snap.live ? 'is-live' : ''}><span className="disk__dir">{v.tag}/</span></li>)}
                <li className="disk__link" key={snap.live}><span className="disk__dir">current</span> <span className="disk__arrow">→</span> <b>{snap.live}</b><small>what visitors get</small></li>
              </ul>
            </li>
            <li data-empty={!previews.length || undefined}>
              <span className="disk__dir">previews/</span>
              {previews.length > 0 && <ul>{previews.map((r) => <li key={r.id} className="is-new"><span className="disk__dir">req-{r.id}/</span><small>only you see this</small></li>)}</ul>}
            </li>
            <li data-empty={!underway.length || undefined}>
              <span className="disk__dir">worktrees/</span>
              {underway.length > 0 && <ul>{underway.map((r) => <li key={r.id} className="is-new"><span className="disk__dir">{pad(r.id)}/</span><small>the agent works here</small></li>)}</ul>}
            </li>
          </ul>
        </div>
        <div className="disk__commit" key={newest.tag}>
          <h3>git log -1 --format=%B {newest.tag}</h3>
          <pre>{`Live edit #${pad(newest.request)} → ${newest.tag}: ${newest.title}

Live-Edit-Request: ${pad(newest.request)}`}</pre>
          <p>A change is an ordinary commit in your own repository. It names the request it came from, and its version is a tag.</p>
        </div>
      </div>
    </Section>
  );
}
