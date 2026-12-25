import { useState } from 'react';
import { CodeSnippet } from '@dhaakon/ui/app';
import { Segmented } from '@dhaakon/ui/site';
import { Part, Section, Title } from './Part.jsx';

const CONFIG = '~/.config/live-edits/daemon.json';

// Each of these is what the README documents; the first is what you get with no setting at all.
const AGENTS = [
  {
    value: 'claude',
    label: 'Claude Code',
    text: 'The default. It runs claude -p with a fixed list of allowed tools and a spending limit for each change, and commits every item on the list by itself.',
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
    text: 'It runs codex exec in its sandbox: it can write only in its own copy of the site, and has no network. Codex reports tokens, not dollars, so the spending limit doesn’t apply.',
    code: `{
  "agent": "codex"
}`,
  },
  {
    value: 'local',
    label: 'A local model',
    text: 'It drives a model you run with Ollama or LM Studio, or any server that speaks the Anthropic API. The model has to call tools reliably and needs a context window of 64k or more.',
    code: `{
  "agent": "local",
  "local": { "via": "codex", "provider": "ollama" },
  "summarizerModel": "gpt-oss:20b",
  "implementerModel": "gpt-oss:20b"
}`,
  },
  {
    value: 'mix',
    label: 'A mix',
    text: 'Writing the list and making the change are two jobs, and each can have its own agent. So can each site.',
    code: `{
  "summarizerAgent": "local",
  "summarizerModel": "gpt-oss:20b",
  "implementerAgent": "claude",
  "projects": {
    "client-site": { "repo": "/srv/client-site", "agent": "codex" }
  }
}`,
  },
];

export function Agents() {
  const [chosen, setChosen] = useState('claude');
  const agent = AGENTS.find((a) => a.value === chosen);
  return (
    <Section id="agents">
      <div className="split">
        <Title id="agents-title" />
        <Part id="agents-text" as="p" className="prose" />
      </div>
      <Segmented className="agents__pick" counter={false} options={AGENTS.map(({ value, label }) => ({ value, label }))} value={chosen} onChange={setChosen} aria-label="Agent" />
      <div className="agents__one">
        <p className="prose">{agent.text}</p>
        <CodeSnippet title="daemon.json" language="json" code={agent.code} />
      </div>
    </Section>
  );
}

const STEPS = [
  {
    title: 'Install it',
    text: 'It needs Node 22.13 or later, git, and the claude or codex command, logged in. Voice notes need a whisper.cpp server as well.',
    code: { title: 'Terminal', language: 'sh', code: 'npm install -g @dhaakon/livedit' },
  },
  {
    title: 'Say where the site is',
    text: 'Put an access code in the site’s .env, as LIVE_EDITS_TOKEN. Without one, anyone who can open the address you edit at can change the site. Keep .env and .live-edits/ out of git.',
    code: {
      title: CONFIG,
      language: 'json',
      code: `{
  "defaultProject": "my-site",
  "projects": {
    "my-site": {
      "name": "My site",
      "repo": "/srv/my-site",
      "previewSiteUrl": "http://127.0.0.1:8080"
    }
  }
}`,
    },
  },
  {
    title: 'Make version 1.0.0',
    text: 'This builds the site as it is now. After that, livedit runs beside it and waits for notes.',
    code: {
      title: 'Terminal, again',
      language: 'sh',
      code: `node "$(npm root -g)/@dhaakon/livedit/packages/daemon/bin/init-site.mjs"
livedit`,
    },
  },
  {
    title: 'Serve it with the bar',
    text: 'This is the address you edit at. With Chrome installed, livedit takes the pictures for History there too. For everyone else, point your web server at releases/current, with no bar and no way to change anything.',
    code: {
      title: 'nginx',
      language: 'nginx',
      code: `map $cookie_le_view $version {
  default                     releases/current;
  "~^(?<v>v\\d+\\.\\d+\\.\\d+)$"   releases/$v;
  "~^(?<r>req-\\d+)$"          previews/$r;
}
server {
  listen 8080;
  root /srv/my-site/.live-edits/$version;
  client_max_body_size 100m;

  sub_filter '</head>' '<script src="/_live-edits/bar.js" defer></script></head>';

  location /_live-edits/ {
    proxy_pass http://127.0.0.1:21784/;
    proxy_buffering off;
    proxy_read_timeout 1h;
  }
  location / {
    add_header Cache-Control no-cache;
    try_files $uri $uri/ /index.html;
  }
}`,
    },
  },
];

export function Install() {
  return (
    <Section id="install">
      <div className="split">
        <Title id="install-title" />
        <Part id="install-text" as="p" className="prose" />
      </div>
      <ol className="steps">
        {STEPS.map((s) => (
          <li key={s.title}>
            <div className="steps__say">
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
            <CodeSnippet {...s.code} headingLevel={4} maxHeight="none" />
          </li>
        ))}
      </ol>
      <p className="fine">The rest is in the <a href="./docs/">docs</a>.</p>
    </Section>
  );
}
