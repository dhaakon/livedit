import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { kitCss } from '../bar/kit-css.js';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// `vite build` builds the example site (index.html) into dist/, which is what
// the daemon serves at /example/ and what the npm package carries.
// `vite build --mode film` builds the film on its own at 1920×1080 (film.html)
// into dist-film/, which scripts/render-film.mjs captures frame by frame. The
// film is not part of the site or the package.
// kitCss() gives the embedded edit bar its shadow-root stylesheet.
export default defineConfig(({ mode }) => {
  const film = mode === 'film';
  return {
    root: here('.'),
    base: './',
    plugins: [react(), kitCss({ copyFonts: false })],
    server: { port: 5177 },
    build: {
      outDir: film ? 'dist-film' : 'dist',
      emptyOutDir: true,
      rollupOptions: { input: here(film ? 'film.html' : 'index.html') },
    },
  };
});
