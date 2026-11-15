// What every agent CLI is handed: the role prompts, the answer schemas, and
// the owner-friendly wording for what the agent is doing right now.
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DAEMON_DIR } from './config.mjs';

/** The photo tool an agent may run (it works on whatever site is its cwd). */
export const ADD_IMAGE = join(DAEMON_DIR, 'bin', 'add-image.mjs');

export const schemaPath = (name) => join(DAEMON_DIR, 'schemas', `${name}.json`);
export const schema = (name) => readFileSync(schemaPath(name), 'utf8');

/** A prompt's text, with {{ADD_IMAGE}} (this daemon's photo tool), {{OWNER}}
 * and {{SITE}} (from the project's config) filled in. */
export function promptText(project, name) {
  return readFileSync(join(DAEMON_DIR, 'prompts', `${name}.md`), 'utf8')
    .replaceAll('{{ADD_IMAGE}}', ADD_IMAGE)
    .replaceAll('{{OWNER}}', project.ownerName)
    .replaceAll('{{SITE}}', project.name);
}

export function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// --- Owner-friendly progress lines --------------------------------------

const PAGE_NAMES = {
  home: 'Home page', about: 'About page', services: 'Services page', gallery: 'Gallery',
  galleries: 'Gallery albums', blog: 'Blog', 'blog-post': 'Blog posts', contact: 'Contact page',
  'not-found': 'Missing-page screen', site: 'header and footer', testimonials: 'testimonials',
};

export function friendlyFile(file, cwd) {
  const rel = file.startsWith('/') ? relative(cwd, file) : file;
  let m;
  if ((m = /^src\/content\/blog\/(.+)\.md$/.exec(rel))) return `the blog post “${m[1].replace(/-/g, ' ')}”`;
  if ((m = /^src\/content\/galleries\//.exec(rel))) return 'the gallery albums';
  if ((m = /^src\/content\/(\w[\w-]*)\.json$/.exec(rel))) return `the ${PAGE_NAMES[m[1]] ?? m[1]} wording`;
  if ((m = /^src\/routes\/([\w-]+)\/\w+\.module\.scss$/.exec(rel))) return `the ${PAGE_NAMES[m[1]] ?? m[1]} styling`;
  if ((m = /^src\/routes\/([\w-]+)\//.exec(rel))) return `the ${PAGE_NAMES[m[1]] ?? m[1]} layout`;
  if (/^src\/styles\//.test(rel)) return 'the site-wide styles';
  if (/^src\/components\/layout\//.test(rel)) return 'the header and footer';
  if (/^src\/components\//.test(rel)) return 'a shared part of the site';
  if (/^public\/images\//.test(rel)) return 'a photo';
  if (/^TECH_SPEC\.md$|^CLAUDE\.md$|^AGENTS\.md$/.test(rel)) return 'the brand guidelines';
  return null;
}

/** A shell command the agent ran, in the owner's words (or null to say nothing). */
export function describeCommand(command) {
  const cmd = String(command ?? '');
  if (cmd.includes('npm run build')) return 'Checking the site still builds…';
  if (cmd.includes('git commit')) return 'Saving this change…';
  if (cmd.includes('add-image.mjs')) return 'Preparing your photo…';
  return null;
}
