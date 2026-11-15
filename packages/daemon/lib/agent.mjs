import { createClaude } from './claude.mjs';
import { createCodex } from './codex.mjs';

/**
 * The summarizer and the implementer for one project, on whichever agent its
 * config names for each: `claude` (claude -p), `codex` (codex exec) or `local`
 * (one of those two CLIs, pointed at a model on this machine).
 */
export function createAgent(project, daemon) {
  const drivers = { claude: createClaude(project, daemon), codex: createCodex(project, daemon) };
  const plan = ({ agent, model }) =>
    agent === 'local' ? { cli: project.local.via, model, local: project.local } : { cli: agent, model, local: null };

  return { summarize, implement };

  function summarize(input) {
    const p = plan(project.summarizer);
    return drivers[p.cli].summarize(input, p);
  }

  /**
   * Session ids are stored as the CLI gave them, Codex's with a `codex:`
   * prefix. A request stays with the CLI that started it: if the config has
   * changed since, a resume still goes to the session's owner, on that CLI's
   * default model.
   */
  async function implement(options) {
    let p = plan(project.implementer);
    if (options.resume) {
      const owner = String(options.sessionId).startsWith('codex:') ? 'codex' : 'claude';
      if (owner !== p.cli) p = { cli: owner, model: '', local: null };
    }
    const sessionId = String(options.sessionId ?? '').replace(/^codex:/, '');
    const result = await drivers[p.cli].implement({ ...options, sessionId }, p);
    return { ...result, sessionId: p.cli === 'codex' ? `codex:${result.sessionId}` : result.sessionId };
  }
}
