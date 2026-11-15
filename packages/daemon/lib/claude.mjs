import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ADD_IMAGE, friendlyFile, parseJson, promptText, schema } from './prompts.mjs';
import { run } from './run.mjs';

export { ADD_IMAGE };

const IMPLEMENTER_TOOLS = [
  'Read', 'Edit', 'Write', 'Glob', 'Grep',
  'Bash(npm run build)', 'Bash(git status)', 'Bash(git status:*)', 'Bash(git diff:*)',
  'Bash(git add:*)', 'Bash(git commit:*)', 'Bash(git log:*)', 'Bash(git show:*)',
  `Bash(node ${ADD_IMAGE}:*)`, 'Bash(node scripts/add-image.mjs:*)', 'Bash(node scripts/site-map.mjs)',
];

/**
 * The two `claude -p` calls (summarize, implement), bound to one project.
 * Each takes a plan: `{ model, local }`. `local` (see config.mjs) points the
 * CLI at an Anthropic-compatible server on this machine instead of the API.
 */
export function createClaude(project, daemon) {
  /** Prompt file path: the filled-in prompt, written where the CLI can read it. */
  function prompt(name) {
    const dir = join(project.paths.tmp, 'prompts');
    mkdirSync(dir, { recursive: true });
    const out = join(dir, `${name}.md`);
    writeFileSync(out, promptText(project, name));
    return out;
  }

  const modelArgs = ({ model }) => (model ? ['--model', model] : []);
  /** Set for the one process only; the daemon's own environment is untouched. */
  const localEnv = ({ local }) =>
    local ? { ANTHROPIC_BASE_URL: local.baseUrl, ANTHROPIC_AUTH_TOKEN: local.authToken, ANTHROPIC_API_KEY: '' } : undefined;

  return { summarize, implement };

  /**
   * Voice notes -> checklist (LIVE-EDITS.md §4.1), schema-enforced. With no
   * sketches it has no tools at all. With sketches it gets Read, confined
   * (--restricted) to a folder holding copies of that request's sketch
   * pictures and nothing else. A local model may not see images, so it gets
   * no tools and is told the pictures are unavailable.
   */
  async function summarize(input, plan) {
    const marks = input.notes.flatMap((n) => n.sketch?.marks ?? []);
    let cwd = project.data;
    let tools = ['--tools', ''];
    let budget = '0.5';
    let runDir = null;
    if (marks.length && plan.local) {
      input = { ...input, sketch_images_unavailable: true };
    } else if (marks.length) {
      runDir = join(project.paths.tmp, 'summarize', randomUUID());
      mkdirSync(runDir, { recursive: true });
      for (const m of marks) {
        const copy = join(runDir, basename(m.image));
        if (existsSync(m.path)) copyFileSync(m.path, copy);
        m.path = copy;
      }
      cwd = runDir;
      tools = ['--tools', 'Read', '--allowedTools', 'Read', '--restricted'];
      budget = '1.0';
    }
    let res;
    try {
      res = await run(
        daemon.claude,
        [
          '-p',
          ...modelArgs(plan),
          '--output-format', 'json',
          ...tools,
          '--max-budget-usd', budget,
          '--json-schema', schema('summary'),
          '--append-system-prompt-file', prompt('summarizer'),
        ],
        { input: JSON.stringify(input, null, 2), cwd, timeoutMs: 5 * 60_000, env: localEnv(plan) },
      );
    } finally {
      if (runDir) rmSync(runDir, { recursive: true, force: true });
    }
    const out = parseJson(res.stdout);
    if (res.code !== 0 || !out || out.is_error || !out.structured_output) {
      throw new Error(`summarizer failed: ${out?.result || res.stderr || res.stdout}`.slice(0, 2000));
    }
    return { summary: out.structured_output, cost: out.total_cost_usd ?? 0 };
  }

  /**
   * Run the implementer (or the merge resolver) in a worktree (§4.2). Streams
   * progress through `onProgress(line)` in owner-friendly words. Starts a new
   * session with `sessionId`, or continues it when `resume` is true.
   */
  async function implement({ cwd, sessionId, resume, message, role = 'implementer', addDirs = [], onProgress }, plan) {
    const args = [
      '-p',
      ...modelArgs(plan),
      resume ? '--resume' : '--session-id', sessionId,
      '--output-format', 'stream-json', '--verbose',
      '--permission-mode', 'acceptEdits',
      '--max-budget-usd', project.implementerBudgetUsd,
      '--json-schema', schema('implementation'),
      '--append-system-prompt-file', prompt(role),
      '--allowedTools', ...IMPLEMENTER_TOOLS,
    ];
    for (const dir of addDirs) args.push('--add-dir', dir);
    // A bare "--" ends the variadic --allowedTools list before the prompt.
    args.push('--', message);

    let result = null;
    const res = await run(daemon.claude, args, {
      cwd,
      timeoutMs: 45 * 60_000,
      env: localEnv(plan),
      onStdoutLine: (line) => {
        const event = parseJson(line);
        if (!event) return;
        if (event.type === 'result') result = event;
        if (event.type === 'assistant') {
          for (const block of event.message?.content ?? []) {
            if (block.type === 'tool_use') {
              const text = describeTool(block.name, block.input, cwd);
              if (text) onProgress?.(text);
            }
          }
        }
      },
    });

    return {
      ok: res.code === 0 && result && !result.is_error,
      // Claude got far enough to create (or continue) the session, so it can be resumed.
      ran: Boolean(result),
      sessionId,
      report: result?.structured_output ?? null,
      cost: result?.total_cost_usd ?? 0,
      error: result?.is_error ? `${result.subtype}: ${result.result ?? ''}` : res.code !== 0 ? res.stderr.slice(-2000) : null,
    };
  }
}

function describeTool(name, input = {}, cwd) {
  const file = input.file_path ? friendlyFile(input.file_path, cwd) : null;
  switch (name) {
    case 'Read':
      return file ? `Looking at ${file}…` : null;
    case 'Edit':
    case 'Write':
      return file ? `Updating ${file}…` : 'Making a change…';
    case 'Grep':
    case 'Glob':
      return 'Finding the right place…';
    case 'Bash': {
      const cmd = String(input.command ?? '');
      if (cmd.startsWith('npm run build')) return 'Checking the site still builds…';
      if (cmd.startsWith('git commit')) return 'Saving this change…';
      if (cmd.includes('add-image.mjs')) return 'Preparing your photo…';
      return null;
    }
    default:
      return null;
  }
}
