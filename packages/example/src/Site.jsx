import { useState } from 'react';
import { Badge, DhaakonProvider, Table } from '@dhaakon/ui';
import { CodeSnippet, HeaderNav } from '@dhaakon/ui/app';
import { CtaLink, FieldNote, LogoMarquee, SectionIntro, SectionMarker, Segmented, StatusBar } from '@dhaakon/ui/site';
import { cssMotion, Reveal } from '@dhaakon/motion/react';

const NAV = [
  { label: 'How it works', href: '#how' },
  { label: 'Models', href: '#models' },
  { label: 'Not a builder', href: '#versus' },
  { label: 'The org chart', href: '#org' },
  { label: 'Run it', href: '#run' },
];

const SAID = [
  '“Make the headline huge”',
  '“Use this photo instead”',
  '“Go dark and warm, like the logo”',
  '“Show the work, three across”',
  '“Closer, but soften the heading”',
  '“Put the launch across the top”',
  '“Not quite. Try again”',
];

// The five handoffs, with the real artefact each one produces.
const STAGES = [
  {
    value: 'note',
    label: 'The note',
    title: 'You talk. It takes the note.',
    body: 'Record or type while you look at the page. Point at the thing you mean and the bar captures the element and a screenshot of it. Draw on the page like marking up paper: circle it, cross it out, arrow it somewhere else. Attach a photo if words won’t do. A note is what you said, what you pointed at or drew, and the page you were on.',
    file: 'POST /p/<project>/api/notes',
    language: 'http',
    code: `route        /services
caption      Make the Services heading softer, like the logo
pointed      { "edit_id": "services-title", "tag": "h2", "text": "Services" }
audio        note.webm
attachments  pointed-element.png`,
  },
  {
    value: 'whisper',
    label: 'Transcription',
    title: 'Your voice becomes text on your machine.',
    body: 'The daemon hands the recording to a whisper.cpp server you run locally. If that fails, it falls back to the caption your browser heard while you were speaking, so a note is never lost to a bad transcription.',
    file: '~/.config/live-edits/daemon.json',
    language: 'json',
    code: `{
  "whisperUrl": "http://127.0.0.1:21782/inference"
}`,
  },
  {
    value: 'summary',
    label: 'The checklist',
    title: 'Notes become a list you approve.',
    body: 'A summarizer (your agent, held to a JSON schema and given no tools) turns your notes into plain-English items, each tied to your own words. You edit them, untick what you didn’t mean, and answer the questions it has. Nothing is built until you say so.',
    file: 'schemas/summary.json',
    language: 'json',
    code: `{
  "items": [{
    "title": "Services: softer script style for heading",
    "owner_summary": "Make the Services heading softer, like the logo.",
    "route": "/services",
    "kind": "style",
    "confidence": "high",
    "source_quote": "make the Services heading softer, like the logo"
  }],
  "questions": []
}`,
  },
  {
    value: 'build',
    label: 'The build',
    title: 'An agent edits your real repository.',
    body: 'The implementer (claude -p unless you choose another agent) works in its own git worktree, branched from the version you were looking at. It reports back item by item and asks rather than guesses. Every commit carries a trailer naming the request, and the daemon builds a preview only you can see.',
    file: 'per change request, with the default agent',
    language: 'sh',
    code: `git worktree add -b edit/0007-softer-services-heading \\
    .live-edits/worktrees/0007 refs/tags/v1.3.0
claude -p --output-format stream-json \\
    --max-budget-usd <budget> --json-schema schemas/implementation.json
git commit   # … Live-Edit-Request: 0007
# built into .live-edits/previews/req-7/`,
  },
  {
    value: 'release',
    label: 'The release',
    title: 'Publishing is a tag and a symlink.',
    body: 'Publish tags a version on the site branch and builds it into its own folder. One symlink says which version is live, so stepping back, or forward again, is instant and loses nothing. Every version stays in History with what changed and why.',
    file: '<repo>/.live-edits/releases/',
    language: 'sh',
    code: `releases/
  v1.2.0/
  v1.3.0/
  v1.4.0/
  current -> v1.4.0        # what your web server serves

POST /p/<project>/api/live  { "step": -1 }   # current -> v1.3.0`,
  },
];

const VERSUS = [
  { what: 'Where your site lives', builder: 'On their platform', prompt: 'In an app they generate and host', livedit: 'In your own git repository' },
  { what: 'How you ask', builder: 'Drag handles and style panels', prompt: 'A prompt box, starting from nothing', livedit: 'Out loud, pointing at the real page' },
  { what: 'What changes', builder: 'Their template’s settings', prompt: 'A project you then have to adopt', livedit: 'The site you already have' },
  { what: 'Undo', builder: 'Varies by plan', prompt: 'Regenerate and hope', livedit: 'Every version kept; step back like a browser' },
  { what: 'Who can read the code', builder: 'It isn’t yours to read', prompt: 'You, once you export it', livedit: 'Anyone with the repo: commits name the request' },
  { what: 'Where it runs', builder: 'Their servers', prompt: 'Their servers', livedit: 'A daemon on your machine' },
];

const VERSUS_COLUMNS = [
  { key: 'what', header: '', width: '22%' },
  { key: 'builder', header: 'A site builder' },
  { key: 'prompt', header: 'A prompt-to-app tool' },
  { key: 'livedit', header: 'livedit', cell: (row) => <strong>{row.livedit}</strong> },
];

// Who does the work. Each is a few lines of ~/.config/live-edits/daemon.json.
const AGENTS = [
  {
    value: 'claude',
    label: 'Claude',
    title: 'claude -p, the default.',
    body: 'Claude Code in print mode, with a fixed list of allowed tools and a spending limit per change. It commits each checklist item on its own, so the history reads item by item. Leave the config alone and this is what you get.',
    runs: 'claude -p --model <model> --allowedTools … --max-budget-usd 5',
    code: `{
  "agent": "claude",
  "summarizerModel": "claude-sonnet-5",
  "implementerModel": "claude-opus-5-5",
  "implementerBudgetUsd": 5
}`,
  },
  {
    value: 'codex',
    label: 'Codex',
    title: 'codex exec, in its sandbox.',
    body: 'The Codex CLI, confined to the worktree with no network. Leave the models out and it uses the default from ~/.codex/config.toml. Its sandbox keeps .git read-only, so the daemon commits for it: one commit per pass, naming the checklist. Codex reports tokens, not dollars, so the spending limit does not apply.',
    runs: 'codex exec --json --sandbox workspace-write --output-schema …',
    code: `{
  "agent": "codex"
}`,
  },
  {
    value: 'local',
    label: 'Local',
    title: 'A model on your own machine.',
    body: 'Nothing leaves the building. "local" drives one of the two CLIs against a model server you run: Codex’s open-source mode (Ollama or LM Studio), or Claude Code pointed at an Anthropic-compatible endpoint ("via": "claude", with a "baseUrl"). Pick a model that can call tools and give it a context window of 64k or more.',
    runs: 'codex exec --oss --local-provider ollama --model gpt-oss:20b …',
    code: `{
  "agent": "local",
  "local": { "via": "codex", "provider": "ollama" },
  "summarizerModel": "gpt-oss:20b",
  "implementerModel": "gpt-oss:20b"
}`,
  },
  {
    value: 'mixed',
    label: 'Mix them',
    title: 'One agent per job, per site.',
    body: 'The summarizer and the implementer are set separately, and any project can override the daemon. Take notes with a local model and build with Claude; keep one client’s site on Codex. A project’s own .env has the last word.',
    runs: 'LIVE_EDITS_AGENT=codex    # in a project’s .env',
    code: `{
  "summarizerAgent": "local",
  "summarizerModel": "gpt-oss:20b",
  "implementerAgent": "claude",
  "projects": {
    "client-site": { "repo": "/home/me/client-site", "agent": "codex" }
  }
}`,
  },
];

const RUN = `npm install -g @dhaakon/livedit
livedit              # the daemon, on 127.0.0.1:21784`;

const EMBED = `<script src="/_live-edits/p/example-site/bar.js" defer></script>`;

const STRIKE = { backgroundSize: '100% 0.07em' };
const UNSTRUCK = { backgroundSize: '0% 0.07em' };
const strike = (delay) => ({ duration: 520, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

const Section = ({ id, index, label, children }) => (
  <Reveal as="section" id={id} className="ex-section" from={{ y: 28, opacity: 0 }} amount={0.08} once>
    <SectionMarker index={index} label={label} />
    {children}
  </Reveal>
);

export function Site() {
  const [stage, setStage] = useState('note');
  const current = STAGES.find((s) => s.value === stage);
  const [agentName, setAgentName] = useState('claude');
  const agent = AGENTS.find((a) => a.value === agentName);
  return (
    <DhaakonProvider as="main" className="ex">
      {/* The top of the page is always ink, whatever the visitor's theme. */}
      <div className="ex-top dhk-dark">
        <StatusBar status="Taking notes" items={['0 meetings scheduled', 'Runs on your machine', 'Reports to you']} />
        <HeaderNav className="ex-nav" brand="livedit" mark={null} links={NAV} end={<Badge tone="accent">Try the Edit tab ↘</Badge>} />

        <header className="ex-hero">
          <p className="ex-forget" aria-label="Forget Lovable. Forget Squarespace.">
            <cssMotion.span className="ex-strike" initial={UNSTRUCK} animate={STRIKE} transition={strike(500)}>Forget Lovable.</cssMotion.span>{' '}
            <cssMotion.span className="ex-strike" initial={UNSTRUCK} animate={STRIKE} transition={strike(900)}>Forget Squarespace.</cssMotion.span>
          </p>
          <h1 className="ex-hero__title">This is creating in the<br /><em>agentic era.</em></h1>
          <div className="ex-hero__lead">
            <p className="dhk-prose-serif">
              livedit is middle management for your creative vision: the software that carries what you want to product
              development. Look at your site, say what should change, and watch it change.
            </p>
            <p className="ex-muted">
              No templates. No prompt box and a blank canvas. No handing your site to someone else's platform. An agent
              edits the site you already have, in your own repository, and every version is kept.
            </p>
            <p className="ex-hero__links">
              <CtaLink href="#how" glyph="↓">How it works</CtaLink>
              <CtaLink href="#models" glyph="↓">Choose your model</CtaLink>
            </p>
          </div>
        </header>

        <LogoMarquee className="ex-said" logos={SAID} speed={46} arrow={false} aria-label="Things people say to it" />
      </div>

      <Section id="how" index="01" label="How it works">
        <SectionIntro
          markerGlyph={null}
          title="Five handoffs between a sentence and a live site."
          subtitle="Each one leaves something you can read: a note, a checklist, a commit, a preview, a version."
        />
        <Segmented options={STAGES.map(({ value, label }) => ({ value, label }))} value={stage} onChange={setStage} aria-label="Stage" />
        <div className="ex-stage" key={current.value}>
          <cssMotion.div className="ex-stage__copy" initial={{ opacity: 0, transform: 'translateY(14px)' }} animate={{ opacity: 1, transform: 'none' }} transition="surface.enter">
            <h3 className="ex-stage__title">{current.title}</h3>
            <p>{current.body}</p>
          </cssMotion.div>
          <CodeSnippet title={current.file} language={current.language} code={current.code} />
        </div>
      </Section>

      <Section id="models" index="02" label="Models">
        <SectionIntro
          markerGlyph={null}
          title="Bring your own model."
          subtitle="livedit is the manager, not the talent. Claude, Codex, or a model running on your own machine: it is one line of config, and you can change your mind."
        />
        <Segmented options={AGENTS.map(({ value, label }) => ({ value, label }))} value={agentName} onChange={setAgentName} aria-label="Agent" />
        <div className="ex-stage" key={agent.value}>
          <cssMotion.div className="ex-stage__copy" initial={{ opacity: 0, transform: 'translateY(14px)' }} animate={{ opacity: 1, transform: 'none' }} transition="surface.enter">
            <h3 className="ex-stage__title">{agent.title}</h3>
            <p>{agent.body}</p>
            <p className="ex-stage__runs"><code className="dhk-mono">{agent.runs}</code></p>
          </cssMotion.div>
          <CodeSnippet title="~/.config/live-edits/daemon.json" language="json" code={agent.code} />
        </div>
        <FieldNote label="Switching">
          Edit the config and restart the daemon. <code className="dhk-mono">/healthz</code> lists the agent and model
          each project is on. A change already in progress finishes with the agent that started it.
        </FieldNote>
      </Section>

      <Section id="versus" index="03" label="Not a builder">
        <SectionIntro
          markerGlyph={null}
          title="It doesn't build you a site. It changes yours."
          subtitle="Site builders rent you a template. Prompt-to-app tools hand you a stranger's project. Neither starts from the thing you already made."
        />
        <Table aria-label="livedit next to a site builder and a prompt-to-app tool" columns={VERSUS_COLUMNS} data={VERSUS} rowKey={(row) => row.what} />
      </Section>

      <Section id="org" index="04" label="The org chart">
        <SectionIntro markerGlyph={null} title="One box between you and the work." subtitle="Middle management, minus the calendar invites." />
        <ol className="ex-org">
          <li>
            <span className="dhk-eyebrow">Executive</span>
            <strong>You</strong>
            <span>Have the creative vision. Describe it out loud, in your own words, while looking at the site.</span>
          </li>
          <li className="ex-org__middle">
            <span className="dhk-eyebrow">Middle management</span>
            <strong>livedit</strong>
            <span>Translates, itemises, delegates, follows up, and asks before guessing. Never schedules a meeting.</span>
          </li>
          <li>
            <span className="dhk-eyebrow">Product development</span>
            <strong>Your agent</strong>
            <span>claude -p, codex exec or a local model. Does the work in a git worktree, with an audit trail, and builds a preview.</span>
          </li>
        </ol>
      </Section>

      <Section id="run" index="05" label="Run it">
        <SectionIntro
          markerGlyph={null}
          title="A daemon on your machine, one script tag on your site."
          lead="Requirements: Node 22.13 or later, git, the claude or codex CLI (logged in) or a local model server, and a whisper.cpp server for voice notes. The README covers the daemon config and the per-project settings."
        />
        <div className="ex-run">
          <CodeSnippet title="On your machine" language="sh" code={RUN} />
          <CodeSnippet title="In the page" language="html" code={EMBED} />
        </div>
        <FieldNote label="Small print">
          This page is the example site for the livedit repository. The <strong>Edit</strong> tab in the corner is the
          real edit bar on a simulated daemon: leave a note about this page and watch it go through the motions.
          Nothing leaves your browser.
        </FieldNote>
      </Section>

      <footer className="ex-footer">
        <span className="dhk-eyebrow">livedit</span>
        <span>Say something. See something.</span>
        <span>
          Built with <a href="https://ui.dhaakon.com">@dhaakon/ui</a> and <a href="https://motion.dhaakon.com">@dhaakon/motion</a>
        </span>
      </footer>
    </DhaakonProvider>
  );
}
