import { Badge, DhaakonProvider, Table } from '@dhaakon/ui';
import { CodeSnippet, HeaderNav } from '@dhaakon/ui/app';
import { CtaLink, DisplayHeading, FieldNote, ProcessStep, SectionIntro, SectionMarker, StatusBar } from '@dhaakon/ui/site';
import { Reveal } from '@dhaakon/motion/react';
import { Run } from './Run.jsx';

const NAV = [
  { label: 'How it works', href: '#how' },
  { label: 'Setup', href: '#setup' },
  { label: 'Models', href: '#models' },
  { label: 'Landing', href: '#landing' },
  { label: 'URLs', href: '#urls' },
  { label: 'Embedding', href: '#embed' },
];

const DAEMON_JSON = `{
  "host": "127.0.0.1",
  "port": 21784,
  "whisperUrl": "http://127.0.0.1:21782/inference",
  "defaultProject": "example-site",
  "projects": {
    "example-site": {
      "name": "Example Site",
      "repo": "/home/me/Development/example-site",
      "landing": "release",
      "previewSiteUrl": "http://127.0.0.1:21783",
      "owner": "Alex",
      "dev": "Sam"
    }
  }
}`;

// Who does the work: one block of daemon.json per choice.
const AGENT_CLAUDE = `{
  "agent": "claude",
  "summarizerModel": "claude-sonnet-5",
  "implementerModel": "claude-opus-5-5",
  "implementerBudgetUsd": 5
}`;

const AGENT_CODEX = `{
  "agent": "codex",
  "implementerModel": "<a model your Codex account offers>"
}`;

const AGENT_LOCAL = `{
  "agent": "local",
  "local": { "via": "codex", "provider": "ollama" },
  "summarizerModel": "gpt-oss:20b",
  "implementerModel": "gpt-oss:20b"
}`;

const AGENT_LOCAL_CLAUDE = `{
  "agent": "local",
  "local": { "via": "claude", "baseUrl": "http://127.0.0.1:11434", "authToken": "ollama" },
  "summarizerModel": "<a model your server has pulled>",
  "implementerModel": "<a model your server has pulled>"
}`;

const AGENT_MIXED = `{
  "summarizerAgent": "local",
  "summarizerModel": "gpt-oss:20b",
  "implementerAgent": "claude",
  "projects": {
    "client-site": { "repo": "/home/me/client-site", "agent": "codex" }
  }
}`;

const AGENT_SETTINGS = [
  { name: 'agent', what: 'claude (the default), codex or local. Sets both jobs. In the daemon config or in one project’s entry.' },
  { name: 'summarizerAgent · implementerAgent', what: 'The agent for one job only: the checklist, or the build.' },
  { name: 'summarizerModel · implementerModel', what: 'The model each job asks for. For claude the defaults are claude-sonnet-5 and claude-opus-5-5. For codex and local, leaving it out uses the CLI’s own default. A model set for the whole daemon only carries over to projects on the same agent.' },
  { name: 'implementerBudgetUsd', what: 'Spending limit for one change. Enforced by claude only: Codex and local models report no cost.' },
  { name: 'local.via', what: 'Which CLI drives a local model: codex (the default) or claude.' },
  { name: 'local.provider', what: 'With via codex: ollama (the default) or lmstudio.' },
  { name: 'local.baseUrl · local.authToken', what: 'With via claude: the Anthropic-compatible endpoint (default http://127.0.0.1:11434) and the token it expects.' },
  { name: 'claude · codex', what: 'The two commands, if they are not on the daemon’s PATH.' },
  { name: 'codexArgs', what: 'Extra arguments for every codex exec, for example ["--profile", "work"].' },
];

const AGENT_DIFFERENCES = [
  { what: 'Runs as', claude: 'claude -p', codex: 'codex exec', local: 'either CLI, pointed at your model server' },
  { what: 'Kept in bounds by', claude: 'A fixed list of allowed tools', codex: 'Its sandbox: writes only in the worktree, no network', local: 'Whichever CLI drives it' },
  { what: 'Commits', claude: 'One per checklist item, made by the agent', codex: 'One per pass, made by the daemon (the sandbox keeps .git read-only)', local: 'As the CLI driving it' },
  { what: 'Spending limit', claude: 'implementerBudgetUsd', codex: 'Not enforced', local: 'Not needed' },
  { what: 'Project guidance', claude: 'CLAUDE.md, loaded by the CLI', codex: 'AGENTS.md, plus CLAUDE.md because the daemon tells it to read it', local: 'As the CLI driving it' },
];

const DIFFERENCE_COLUMNS = [
  { key: 'what', header: '', width: '20%' },
  { key: 'claude', header: 'claude' },
  { key: 'codex', header: 'codex' },
  { key: 'local', header: 'local' },
];

const SETUP = `npm install
npm run build        # the edit bar and these docs`;

const COMMANDS = `cd packages/daemon
node bin/init-site.mjs --project example-site        # first version (release landing)
node server.mjs                                       # the daemon
node bin/release-site.mjs --project example-site --bump minor --line "What changed"
node bin/rebuild-release.mjs --project example-site v1.3.0`;

const EMBED = `<script>
  window.__LIVE_EDITS_CONFIG__ = {
    base: '/_live-edits/p/example-site/',
    theme: 'light', // or 'dark', or 'auto' to follow the OS
    agent: 'Codex' // what the bar calls whoever does the work; 'Claude' if left out
  };
</script>
<script src="/_live-edits/p/example-site/bar.js" defer></script>`;

const PACKAGES = [
  { name: 'packages/daemon', what: 'The local server: notes, whisper transcription, the summarizer and implementer (claude -p, codex exec or a local model), worktrees, previews, landing, per-project SQLite, live events.' },
  { name: 'packages/bar', what: 'The edit bar: one self-contained shadow-DOM script a host injects into the page. Built on @dhaakon/ui and @dhaakon/motion.' },
  { name: 'packages/docs', what: 'This site, with the edit bar running on a simulated daemon.' },
];

const ENV = [
  { name: 'LIVE_EDITS_TOKEN', what: 'Access code the bar must send for this project. Without one, anyone who can open the address you edit at can change the site.' },
  { name: 'LIVE_EDITS_AGENT · LIVE_EDITS_SUMMARIZER_AGENT · LIVE_EDITS_IMPLEMENTER_AGENT', what: 'Which agent this project uses: claude, codex or local. See Models.' },
  { name: 'LIVE_EDITS_IMPLEMENTER_MODEL · LIVE_EDITS_SUMMARIZER_MODEL · LIVE_EDITS_IMPLEMENTER_BUDGET', what: 'Per-project overrides of the daemon defaults.' },
  { name: 'LIVE_EDITS_NOTIFY_CMD', what: 'Command run with one argument (a message) on publishes, switches and failures.' },
  { name: 'LIVE_EDITS_OWNER · LIVE_EDITS_DEV · LIVE_EDITS_PREVIEW_URL · LIVE_EDITS_SITE_BRANCH', what: 'Override the registry entry.' },
];

const URLS = [
  { name: '/healthz', what: 'Liveness, the project list, and the agent and model each project runs on. No paths or secrets.' },
  { name: '/p/<project>/bar.js', what: 'The edit bar, scoped to that project. It takes its API base from its own URL.' },
  { name: '/p/<project>/fonts/…', what: 'The bar’s IBM Plex faces, loaded only when the bar first sets type in them.' },
  { name: '/p/<project>/api/state · /api/events · /api/notes · /api/requests/… · /api/live', what: 'The bar’s API (token required).' },
  { name: '/p/<project>/view?target=…', what: 'Pick what a hosted preview shows: live, a version, or a pending request.' },
  { name: '/docs/', what: 'These docs, once built.' },
];

const twoColumns = (first) => [
  { key: 'name', header: first, width: '38%', cell: (row) => <code className="dhk-mono docs-code">{row.name}</code> },
  { key: 'what', header: 'What' },
];

const Section = ({ id, index, label, children }) => (
  <Reveal as="section" id={id} className="docs-section" from={{ y: 28, opacity: 0 }} amount={0.12} once>
    <SectionMarker index={index} label={label} />
    {children}
  </Reveal>
);

export function App() {
  return (
    <DhaakonProvider as="main" className="docs">
      <StatusBar status="Local-first" items={[`v${__LIVEDIT_VERSION__}`, 'Node ≥ 22.13', 'claude · codex · local']} />
      <HeaderNav className="docs-nav" brand="livedit" mark={null} links={NAV} end={<Badge tone="accent">Demo below ↘</Badge>} />

      <header className="docs-hero">
        <DisplayHeading
          className="docs-hero__title"
          annotations={[
            { text: 'voice', glyph: 'arrow-ne', x: 1, y: -9 },
            { text: 'review', glyph: 'target', x: 36, y: -9 },
            { text: 'publish', glyph: 'arrow-se', x: 71, y: -9 },
          ]}
        >
          Say it. See it changed.
        </DisplayHeading>
        <div className="docs-hero__lead">
          <p className="dhk-prose-serif">
            Voice-to-change editing for websites. Someone browsing a site records or types what they'd like changed,
            points at the thing they mean, reviews a plain-English checklist, and a few minutes later sees the change
            on a preview.
          </p>
          <p className="docs-muted">
            Every change is made by an agent of your choosing (<code className="dhk-mono">claude -p</code>,{' '}
            <code className="dhk-mono">codex exec</code> or a model on your own machine) in its own git worktree,
            committed with an audit trail, and can be published and stepped back from like browser history.
          </p>
          <p className="docs-hero__links">
            <CtaLink href="#setup">Set it up</CtaLink>
            <CtaLink href="#how" glyph="↓">How it works</CtaLink>
          </p>
        </div>
        <Run />
        <FieldNote label="Try it">
          The <strong>Edit</strong> tab in the corner of this page is the real edit bar, talking to a simulated
          daemon. Type a note, tap <em>Done</em>, check the list, preview and publish. It all stays in this tab. If
          you record a note, your browser writes down what it hears, and some browsers send the sound to a web service
          for that.
        </FieldNote>
      </header>

      <Section id="how" index="01" label="How it works">
        <SectionIntro
          markerGlyph={null}
          title="Five stops between a thought and the live site."
          subtitle="The person asking never sees a diff, a branch or a build log."
        />
        <div className="docs-steps">
          <ProcessStep index="01" title="Say it" summary="Record or type what you'd like changed. Point at the element you mean, draw on the page, or attach a photo if it helps." output="A note, transcribed by whisper" />
          <ProcessStep index="02" title="Check the list" summary="The summarizer turns your notes into a checklist you can edit, untick, or answer questions about." output="An agreed list of changes" />
          <ProcessStep index="03" title="The agent builds" summary="The implementer works in its own git worktree and reports back item by item, asking when it is unsure." output="A commit with an audit trail" />
          <ProcessStep index="04" title="Preview" summary="Look at the change on the real pages and flip between before and after. Not quite? Reply with a note or a photo." output="A preview only you can see" />
          <ProcessStep index="05" title="Publish" summary="Make it live with one tap. Every published version stays in History, and you can step back to any of them." output="A tagged, reversible release" />
        </div>
        <Table caption="Packages" columns={twoColumns('Package')} data={PACKAGES} rowKey={(row) => row.name} />
      </Section>

      <Section id="setup" index="02" label="Setup">
        <SectionIntro
          markerGlyph={null}
          title="One daemon, any number of projects."
          lead={
            <>
              Requirements: a site built with Vite, Node ≥ 22.13, git, the <code className="dhk-mono">claude</code> or{' '}
              <code className="dhk-mono">codex</code> CLI (logged in) or a local model server, and for voice notes a <a href="https://github.com/ggml-org/whisper.cpp">whisper.cpp</a> server
              (<code className="dhk-mono">whisper-server --convert</code>).
            </>
          }
        />
        <CodeSnippet title="Install and build" language="sh" code={SETUP} />
        <CodeSnippet title="~/.config/live-edits/daemon.json (or $LIVE_EDITS_CONFIG)" language="json" code={DAEMON_JSON} showLineNumbers />
        <FieldNote label="Per-project data">
          Each project keeps its data in <code className="dhk-mono">&lt;repo&gt;/.live-edits/</code> (gitignore it) and
          its secrets in its own <code className="dhk-mono">.env</code>, which the daemon reads per project. It is
          never loaded into the daemon's environment.
        </FieldNote>
        <FieldNote label="Pictures in History">
          The daemon opens each version at <code className="dhk-mono">previewSiteUrl</code> and takes a picture of it.
          That needs Chrome at <code className="dhk-mono">/usr/bin/google-chrome</code>, or its path in{' '}
          <code className="dhk-mono">"chrome"</code> next to <code className="dhk-mono">"port"</code>. Without either,
          History works without pictures.
        </FieldNote>
        <Table caption="Project .env" columns={twoColumns('Variable')} data={ENV} rowKey={(row) => row.name} />
      </Section>

      <Section id="models" index="03" label="Models">
        <SectionIntro
          markerGlyph={null}
          title="Choose who does the work."
          lead={
            <>
              Two jobs are handed to a model: the <strong>summarizer</strong> turns notes into the checklist, and the{' '}
              <strong>implementer</strong> edits the site. Each runs on one of three agents, set with{' '}
              <code className="dhk-mono">agent</code> in the daemon config, per project, or per job. Change the config
              and restart the daemon to switch; <code className="dhk-mono">/healthz</code> shows what each project is
              on.
            </>
          }
        />
        <div className="docs-agents">
          <CodeSnippet title="Claude Code (the default)" language="json" code={AGENT_CLAUDE} />
          <CodeSnippet title="Codex CLI" language="json" code={AGENT_CODEX} />
          <CodeSnippet title="A local model, through Codex (Ollama or LM Studio)" language="json" code={AGENT_LOCAL} />
          <CodeSnippet title="A local model, through Claude Code" language="json" code={AGENT_LOCAL_CLAUDE} />
        </div>
        <FieldNote label="Local models">
          <code className="dhk-mono">local</code> does not talk to a model directly. It runs one of the two CLIs
          against a server on your machine: <code className="dhk-mono">codex exec --oss</code>, or{' '}
          <code className="dhk-mono">claude</code> with its base URL pointed at an Anthropic-compatible endpoint.
          Either way the model has to call tools reliably and needs a context window of 64k or more. Small models
          often manage the checklist and not the build, which is what the per-job settings are for.
        </FieldNote>
        <CodeSnippet title="A different agent per job, and per project" language="json" code={AGENT_MIXED} />
        <Table caption="Settings (daemon.json, or one project's entry)" columns={twoColumns('Setting')} data={AGENT_SETTINGS} rowKey={(row) => row.name} />
        <Table caption="What changes with the agent" columns={DIFFERENCE_COLUMNS} data={AGENT_DIFFERENCES} rowKey={(row) => row.what} />
        <FieldNote label="Switching mid-flight">
          A change already in progress stays with the CLI that started it, so its follow-ups and its merge still
          find their session. New changes use the new setting.
        </FieldNote>
      </Section>

      <Section id="landing" index="04" label="Landing modes">
        <SectionIntro
          markerGlyph={null}
          title="How a finished change reaches the site."
          lead={
            <>
              Only <code className="dhk-mono">release</code> exists so far: published versions are tags on a{' '}
              <code className="dhk-mono">site</code> branch, built into{' '}
              <code className="dhk-mono">.live-edits/releases/&lt;version&gt;/</code>, and a{' '}
              <code className="dhk-mono">current</code> symlink (served by the site's nginx) makes one live.{' '}
              <code className="dhk-mono">patch</code> and <code className="dhk-mono">commit</code> arrive with the
              browser extension.
            </>
          }
        />
        <CodeSnippet title="Daemon commands" language="sh" code={COMMANDS} />
      </Section>

      <Section id="urls" index="05" label="URLs">
        <SectionIntro
          markerGlyph={null}
          title="Everything lives under /p/<project>/."
          lead={
            <>
              The daemon serves the default project at <code className="dhk-mono">/…</code> as well, so a site whose
              nginx proxies <code className="dhk-mono">/_live-edits/</code> to the daemon keeps working unchanged.
            </>
          }
        />
        <Table caption="Routes" columns={twoColumns('Path')} data={URLS} rowKey={(row) => row.name} />
      </Section>

      <Section id="embed" index="06" label="Embedding the bar">
        <SectionIntro
          markerGlyph={null}
          title="One script tag; the site's build never sees it."
          lead={
            <>
              A hosted preview's nginx injects the script. A host that injects the bar some other way sets{' '}
              <code className="dhk-mono">window.__LIVE_EDITS_CONFIG__</code> before the script loads, or calls{' '}
              <code className="dhk-mono">LiveEditsBar.configure()</code>.
            </>
          }
        />
        <CodeSnippet title="In the page" language="html" code={EMBED} />
        <FieldNote label="What the page gets">
          The bar lives in a shadow root, so its styles and the site's cannot touch each other. It stays collapsed to
          a small tab until asked for, and it honours reduced-motion: surfaces appear in place instead of sliding.
        </FieldNote>
      </Section>

      <footer className="docs-footer">
        <span className="dhk-eyebrow">livedit</span>
        <span>
          Interface: <a href="https://ui.dhaakon.com">@dhaakon/ui</a> · Motion:{' '}
          <a href="https://motion.dhaakon.com">@dhaakon/motion</a> · Type: IBM Plex (OFL 1.1)
        </span>
      </footer>
    </DhaakonProvider>
  );
}
