import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { transform } from 'lightningcss';

const KIT_DIST = dirname(createRequire(import.meta.url).resolve('@dhaakon/ui/styles.css'));

// The parts of @dhaakon/ui the bar uses. The editorial (site) and research
// sheets, and the bundled font files, stay out of the injected script.
const SHEETS = ['dhaakon-ui', 'controls', 'controls-2', 'app'];

// The faces the bar actually sets type in; the daemon serves them next to bar.js.
export const BAR_FONTS = [
  'IBMPlexSans-Light',
  'IBMPlexSans-Regular',
  'IBMPlexSans-SemiBold',
  'IBMPlexSansCondensed-SemiBold',
  'IBMPlexMono-Regular',
  'IBMPlexSerif-LightItalic',
];

/** The kit's stylesheet, rewritten to live inside the bar's shadow root. */
export function shadowKitCss() {
  const css = SHEETS.map((name) => readFileSync(join(KIT_DIST, `${name}.css`), 'utf8'))
    .join('\n')
    // Sheets are concatenated here; fonts are declared on the document instead
    // (@font-face inside a shadow root is ignored).
    .replace(/@import\s+[^;]+;/g, '')
    // Tokens hang off :root, which matches nothing in a shadow tree.
    .replace(/:root((?:\[[^\]]*\]|:not\([^)]*\))*)/g, (_, rest) => (rest ? `:host(${rest})` : ':host'))
    // rem follows the *host page's* root font size; a site that sets
    // html { font-size: 62.5% } must not shrink the bar.
    .replace(/(\d*\.?\d+)rem\b/g, (_, n) => `${+(Number(n) * 16).toFixed(3)}px`);
  return transform({ filename: 'kit.css', code: Buffer.from(css), minify: true }).code.toString();
}

/**
 * Vite plugin: `import css from 'virtual:kit-css'` gives the shadow-ready kit
 * stylesheet as a string, and a build copies the bar's fonts to dist/fonts.
 */
export function kitCss({ copyFonts = true } = {}) {
  let outDir = null;
  return {
    name: 'live-edits:kit-css',
    configResolved(config) {
      outDir = config.build.outDir.startsWith('/') ? config.build.outDir : join(config.root, config.build.outDir);
    },
    resolveId(id) {
      return id === 'virtual:kit-css' ? '\0virtual:kit-css' : null;
    },
    load(id) {
      return id === '\0virtual:kit-css' ? `export default ${JSON.stringify(shadowKitCss())};` : null;
    },
    writeBundle() {
      if (!copyFonts) return;
      const dir = join(outDir, 'fonts');
      mkdirSync(dir, { recursive: true });
      for (const name of [...BAR_FONTS.map((f) => `${f}.woff2`), 'OFL.txt']) {
        copyFileSync(join(KIT_DIST, 'fonts', name), join(dir, name));
      }
    },
  };
}
