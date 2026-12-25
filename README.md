# livedit

Voice-to-change editing for websites. Someone browsing a site records or types
what they'd like changed, points at the thing they mean or sketches it straight
onto the page (circles, arrows, crossings-out), reviews a plain-English
checklist, and a few minutes later sees the change on a preview. Every change
is made by an agent you choose (`claude -p`, `codex exec` or a model on your
own machine, see [Models](#models)) in its own git worktree, committed with an
audit trail, and can be published and stepped back from like browser history.

It started as the editor for a single site and is now a standalone,
multi-project daemon. A browser extension that brings the same editor to any
locally developed site comes next.

## Packages

| Package | What |
|---|---|
| `packages/daemon` | The local server: notes, whisper transcription, the summarizer and implementer (`claude -p`, `codex exec` or a local model), worktrees, previews, landing, per-project SQLite, live events |
| `packages/bar` | The edit bar: one self-contained shadow-DOM script a host injects into the page |
| `packages/docs` | The documentation site, with the edit bar running on a simulated daemon |
| `packages/site` | [livedit.dhaakon.com](https://livedit.dhaakon.com): a page that visitors change with the real edit bar, read by a short list of rules instead of an agent |
| `packages/example` | An example site ("Middle management for your creative vision"), with the edit bar running on a simulated daemon |

## Design

The edit bar and the docs are built on [`@dhaakon/ui`](https://ui.dhaakon.com)
(paper and ink, hairlines, sharp corners, IBM Plex) and
[`@dhaakon/motion`](https://motion.dhaakon.com). Both are build-time
dependencies only: the bar still ships as one script. `@dhaakon/ui` 1.0.0 is
installed from `vendor/`, because it is not on npm yet.

- **Components.** Controls are the kit's (`Button`, `Input`, `Textarea`,
  `Checkbox`, `RadioGroup`, `Badge`, `Alert`, `Spinner`, toasts,
  `ProgressSteps`); `packages/bar/src/styles.css` only lays them out, using
  the kit's `--dhk-*` tokens. Orange is a signal, never a surface: the record
  dot, a dot on "changes need you", the current step and status badges.
- **Inside a shadow root.** `packages/bar/kit-css.js` rewrites the kit's
  stylesheet at build time so it works there: `:root` becomes `:host`, and
  `rem` becomes `px` so a site's root font size can't resize the bar. The
  bar's six IBM Plex faces are copied to `dist/fonts`, served by the daemon,
  and declared on the document under their own names (`Live Edits Plex …`).
- **Motion.** Surfaces use `cssMotion` with the kit's timing tokens: the bar
  slides up, the sheet rises in and is kept (inert) for a short exit, list
  rows stagger. The record dot follows the microphone through a
  `MotionValue`, with no re-render per audio frame. The docs' walkthrough is
  a looping 24fps `<Transport>`. Reduced-motion is honoured throughout.
- **Theme.** Light by default; a host can ask for `theme: 'dark'` or `'auto'`.
- **Draw mode.** The Draw tool turns the page into paper: pen, highlighter,
  stroke eraser, three inks, three sizes, undo and redo. Ink is in page
  coordinates, so it scrolls with the content. Fingers draw and two fingers
  scroll; once a stylus touches the screen, fingers only scroll. Input comes
  from `@dhaakon/motion`'s pointer session (coalesced, predicted and raw
  pointer samples), strokes are shaped by `perfect-freehand`, the stroke in
  progress is painted on a low-latency canvas and finished strokes are SVG
  paths. On save, each marked area becomes a picture of the page with the ink
  on top, plus the elements the ink crosses or circles; the summarizer and
  implementer open those pictures (the summarizer's `Read` is confined to a
  folder holding only them). Code: `packages/bar/src/ink/`.

```sh
npm run dev:docs     # the docs and the bar demo, with hot reload, on :5176
npm run dev:example  # the example site, on :5177
npm run dev:site     # livedit.dhaakon.com, on :5179
npm run dev:ink      # the brush lab: tune the pen's feel, see latency numbers, on :5178
```

`deploy/site.sh` tests, builds and publishes `packages/site`. Where it goes is
in `.env`; the script says what it needs. `deploy/preview.Dockerfile`
serves the same build on the network first, to look at.

## Install

```sh
npm install -g @dhaakon/livedit
livedit              # the daemon; reads ~/.config/live-edits/daemon.json
```

The npm package carries the daemon, the built edit bar and the built example
site (served at `/example/`). Its tools live in the installed package under
`packages/daemon/bin/`. To work on livedit itself, clone the repository and
follow Setup below.

## Setup

```sh
npm install
npm run build        # the edit bar (build:bar), the docs (build:docs) and the example (build:example)
```

Requirements: a site built with Vite (releases and previews are made with the
site's own `vite build`), Node ≥ 22.13, git, an agent (the `claude` or `codex`
CLI, logged in, or a local model server: see [Models](#models)), and for voice
notes a [whisper.cpp](https://github.com/ggml-org/whisper.cpp) server
(`whisper-server --convert`).

### Daemon config

`~/.config/live-edits/daemon.json` (or `$LIVE_EDITS_CONFIG`):

```json
{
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
}
```

For the pictures in History, the daemon opens each version at `previewSiteUrl`
with Chrome (`/usr/bin/google-chrome`, or the path in `"chrome"` next to
`"port"`). Without either, History works without pictures.

Each project keeps its data in `<repo>/.live-edits/` (gitignore it) and its
secrets in its own `.env`, which the daemon reads per project (it is never
loaded into the daemon's environment):

| Variable | |
|---|---|
| `LIVE_EDITS_TOKEN` | Access code the bar must send for this project. Without one, anyone who can open the address you edit at can change the site |
| `LIVE_EDITS_AGENT`, `LIVE_EDITS_SUMMARIZER_AGENT`, `LIVE_EDITS_IMPLEMENTER_AGENT` | Which agent this project uses: `claude`, `codex` or `local` (see [Models](#models)) |
| `LIVE_EDITS_IMPLEMENTER_MODEL`, `LIVE_EDITS_SUMMARIZER_MODEL`, `LIVE_EDITS_IMPLEMENTER_BUDGET` | Per-project overrides of the daemon defaults |
| `LIVE_EDITS_NOTIFY_CMD` | Command run with one argument (a message) on publishes, switches and failures |
| `LIVE_EDITS_OWNER`, `LIVE_EDITS_DEV`, `LIVE_EDITS_PREVIEW_URL`, `LIVE_EDITS_SITE_BRANCH` | Override the registry entry |

## Models

Two jobs are handed to a model. The **summarizer** turns notes into the
checklist. The **implementer** edits the site in a worktree (and resolves
merge conflicts at publish time). Each runs on one of three agents:

| `agent` | Runs | You need |
|---|---|---|
| `claude` (default) | `claude -p` | The [Claude Code](https://claude.com/claude-code) CLI, logged in |
| `codex` | `codex exec` | The [Codex](https://github.com/openai/codex) CLI, logged in |
| `local` | One of those two CLIs, pointed at a model server on your machine | Ollama or LM Studio (through Codex), or any Anthropic-compatible endpoint (through Claude Code) |

Set it in `daemon.json`, then restart the daemon. `GET /healthz` lists the
agent and model each project is on.

**Claude Code**, the default. Nothing to set; these are the defaults:

```json
{
  "agent": "claude",
  "summarizerModel": "claude-sonnet-5",
  "implementerModel": "claude-opus-5-5",
  "implementerBudgetUsd": 5
}
```

**Codex.** Leave the models out to use the default from `~/.codex/config.toml`,
or name them with `summarizerModel` and `implementerModel`. `codexArgs` adds
arguments to every `codex exec` (a profile, for instance):

```json
{
  "agent": "codex",
  "codexArgs": ["--profile", "work"]
}
```

**A local model, through Codex.** Runs `codex exec --oss --local-provider
<provider>`; the provider is `ollama` (default) or `lmstudio`:

```json
{
  "agent": "local",
  "local": { "via": "codex", "provider": "ollama" },
  "summarizerModel": "gpt-oss:20b",
  "implementerModel": "gpt-oss:20b"
}
```

**A local model, through Claude Code.** Runs `claude -p` with
`ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN` set for that one process, so
any server that speaks the Anthropic API works (Ollama does). The models are
required here:

```json
{
  "agent": "local",
  "local": { "via": "claude", "baseUrl": "http://127.0.0.1:11434", "authToken": "ollama" },
  "summarizerModel": "<a model your server has pulled>",
  "implementerModel": "<a model your server has pulled>"
}
```

A local model has to call tools reliably and needs a context window of 64k or
more. Small models often manage the checklist and not the build, so the two
jobs can be set separately, and any project can differ from the daemon:

```json
{
  "summarizerAgent": "local",
  "summarizerModel": "gpt-oss:20b",
  "implementerAgent": "claude",
  "projects": {
    "client-site": { "repo": "/home/me/client-site", "agent": "codex" }
  }
}
```

| Setting | |
|---|---|
| `agent` | `claude`, `codex` or `local`, for both jobs. In the daemon config or in one project's entry |
| `summarizerAgent`, `implementerAgent` | The agent for one job only |
| `summarizerModel`, `implementerModel` | The model each job asks for. Without one, `claude` uses the defaults above and the others use the CLI's own default. A model set for the whole daemon only carries over to projects on the same agent |
| `implementerBudgetUsd` | Spending limit for one change. Enforced by `claude` only |
| `local.via` | Which CLI drives a local model: `codex` (default) or `claude` |
| `local.provider` | With `via: codex`: `ollama` (default) or `lmstudio` |
| `local.baseUrl`, `local.authToken` | With `via: claude`: the endpoint (default `http://127.0.0.1:11434`) and the token it expects (default `ollama`) |
| `claude`, `codex` | The two commands, if they are not on the daemon's `PATH` |
| `codexArgs` | Extra arguments for every `codex exec` |

The most specific setting wins: a project's `.env` (`LIVE_EDITS_AGENT` and
friends, in the table above), then its entry in `projects`, then the daemon's defaults.

What changes with the agent:

- **Permissions.** `claude` gets a fixed list of allowed tools. `codex` runs in
  its `workspace-write` sandbox: it can write only inside the worktree and has
  no network.
- **Commits.** `claude` commits each checklist item itself. Codex's sandbox
  keeps `.git` read-only, so the daemon commits for it: one commit per pass,
  naming the checklist items (or the follow-up), with the same
  `Live-Edit-Request` trailer.
- **Spending.** Codex and local models report tokens, not dollars, so
  `implementerBudgetUsd` is not enforced and their requests record no cost.
- **Project guidance.** Codex loads `AGENTS.md`; the daemon also tells it to
  read the project's `CLAUDE.md`.
- **Switching.** A change already in progress stays with the CLI that started
  it, so its follow-ups and its merge still find their session. New changes use
  the new setting.

## Landing modes

Only `release` exists so far: published versions are tags on a `site` branch,
built into `.live-edits/releases/<version>/`, and a `current` symlink (served
by the site's nginx) makes one live. `patch` and `commit` arrive with the
browser extension.

```sh
cd packages/daemon
node bin/init-site.mjs --project example-site        # first version (release landing)
node server.mjs                                   # the daemon
node bin/release-site.mjs --project example-site --bump minor --line "What changed"
node bin/rebuild-release.mjs --project example-site v1.3.0
```

## URLs

The daemon serves every project at `/p/<project>/…`, and the default project
at `/…` as well, so a site whose nginx proxies `/_live-edits/` to the daemon
keeps working unchanged:

| | |
|---|---|
| `/healthz` | Liveness, the project list, and the agent and model each project runs on (no paths or secrets) |
| `/docs/` | The documentation site, once built |
| `/example/` | The example site, once built |
| `/p/<project>/bar.js` | The edit bar, scoped to that project (it takes its API base from its own URL) |
| `/p/<project>/fonts/…` | The bar's typefaces |
| `/p/<project>/api/state`, `/api/events`, `/api/notes`, `/api/requests/…`, `/api/live` | The bar's API (token required) |
| `/p/<project>/view?target=…` | Pick what a hosted preview shows (live / a version / a pending request) |

A host that injects the bar some other way sets
`window.__LIVE_EDITS_CONFIG__ = { base: '…/p/<project>/', theme: 'light' }`
before the script loads (`theme` is optional: `light`, `dark` or `auto`), or
calls `LiveEditsBar.configure()`. The bar's buttons say "Send to Claude"; where
something else does the work, `agent: 'Codex'` changes the name.

## License

[MIT](LICENSE). The bar's typefaces are IBM Plex, under the SIL Open Font
License 1.1 (`packages/bar/dist/fonts/OFL.txt`). Third-party dependencies keep
their own licenses.
