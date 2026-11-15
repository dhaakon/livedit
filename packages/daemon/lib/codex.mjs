import { existsSync } from 'node:fs';
import { describeCommand, friendlyFile, parseJson, promptText, schemaPath } from './prompts.mjs';
import { run } from './run.mjs';

/**
 * The same two calls as claude.mjs, made with `codex exec`. Each takes a plan:
 * `{ model, local }`. `local` (see config.mjs) runs the model on this machine
 * through Codex's open-source provider (Ollama or LM Studio).
 *
 * Three things differ from `claude -p`, and the workflow allows for them:
 * - Codex names its own sessions, so `implement` returns the id to resume.
 * - Its sandbox keeps `.git` read-only, so it cannot commit. It leaves its
 *   edits in the worktree and the result says `daemonCommits`.
 * - It reports tokens, not dollars, so cost is 0 and the budget is not enforced.
 */
export function createCodex(project, daemon) {
  const provider = ({ local }) => (local ? ['--oss', '--local-provider', local.provider] : []);
  const modelArgs = ({ model }) => (model ? ['--model', model] : []);

  return { summarize, implement };

  /** Run `codex exec --json`, following its events. The prompt goes in on stdin. */
  async function exec(args, { input, cwd, timeoutMs, onItem }) {
    let sessionId = null;
    let answer = null;
    let finished = false;
    let failure = null;
    const res = await run(daemon.codex, ['exec', '--json', ...args, '-'], {
      input, cwd, timeoutMs,
      onStdoutLine: (line) => {
        const event = parseJson(line);
        if (!event) return;
        if (event.type === 'thread.started') sessionId = event.thread_id;
        if (event.type === 'turn.completed') finished = true;
        if (event.type === 'turn.failed') failure = event.error?.message ?? 'the turn failed';
        if (event.type === 'error') failure = event.message ?? 'error';
        if (event.type === 'item.completed' && event.item?.type === 'agent_message') answer = event.item.text;
        if (event.type === 'item.started') onItem?.(event.item);
      },
    });
    // The last message is the answer, shaped by --output-schema.
    const output = finished ? parseJson(answer ?? '') : null;
    const error = failure ?? (res.code !== 0 ? res.stderr.slice(-2000) : !output ? `no structured answer: ${String(answer).slice(0, 500)}` : null);
    return { sessionId, output, ok: res.code === 0 && !failure && Boolean(output), error };
  }

  /**
   * Voice notes -> checklist. Read-only sandbox, schema-enforced, nothing
   * kept. Sketch pictures are attached to the prompt (-i), in the order their
   * marks appear; a local model gets none and is told so.
   */
  async function summarize(input, plan) {
    const marks = input.notes.flatMap((n) => n.sketch?.marks ?? []);
    const images = plan.local ? [] : marks.map((m) => m.path).filter((p) => existsSync(p));
    if (marks.length && !images.length) input = { ...input, sketch_images_unavailable: true };
    const attached = images.length
      ? `The sketch pictures are attached to this message, in this order: ${marks.map((m) => m.image).join(', ')}. Look at each one. Don't run commands or read files.`
      : "Everything you need is in the JSON below. Don't run commands or read files.";
    const res = await exec(
      [...images.flatMap((p) => ['-i', p]),
        '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--output-schema', schemaPath('summary'),
        ...provider(plan), ...daemon.codexArgs, ...modelArgs(plan)],
      {
        input: `${promptText(project, 'summarizer')}\n\n${attached}\n\n${JSON.stringify(input, null, 2)}`,
        cwd: project.data,
        timeoutMs: 5 * 60_000,
      },
    );
    if (!res.ok) throw new Error(`summarizer failed: ${res.error}`.slice(0, 2000));
    return { summary: res.output, cost: 0 };
  }

  /**
   * Run the implementer (or the merge resolver) in a worktree. A new session
   * gets the role's instructions ahead of the message; a resumed one already
   * has them, unless it is being given a different role.
   */
  async function implement({ cwd, sessionId, resume, message, role = 'implementer', onProgress }, plan) {
    const briefed = resume && role === 'implementer';
    const input = briefed ? message : `${promptText(project, role)}\n\n${promptText(project, 'codex')}\n\n---\n\n${message}`;
    // The uploads folder needs no --add-dir: the sandbox can read the whole disk, and writes only in the worktree.
    const res = await exec(
      ['--sandbox', 'workspace-write', '--output-schema', schemaPath('implementation'),
        ...provider(plan), ...daemon.codexArgs, ...(resume ? ['resume'] : []), ...modelArgs(plan), ...(resume ? [sessionId] : [])],
      {
        input, cwd, timeoutMs: 45 * 60_000,
        onItem: (item) => {
          const text = describeItem(item, cwd);
          if (text) onProgress?.(text);
        },
      },
    );
    return {
      ok: res.ok,
      ran: Boolean(res.sessionId),
      sessionId: res.sessionId ?? sessionId,
      daemonCommits: true,
      report: res.output,
      cost: 0,
      error: res.error,
    };
  }
}

function describeItem(item = {}, cwd) {
  if (item.type === 'file_change') {
    const file = (item.changes ?? []).map((change) => friendlyFile(change.path ?? '', cwd)).find(Boolean);
    return file ? `Updating ${file}…` : 'Making a change…';
  }
  if (item.type === 'command_execution') {
    return describeCommand(item.command) ?? (/\b(rg|grep|find)\b/.test(item.command ?? '') ? 'Finding the right place…' : null);
  }
  return null;
}
