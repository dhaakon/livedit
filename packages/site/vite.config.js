import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { kitCss } from '../bar/kit-css.js';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Relative addresses, so the build works at livedit.dhaakon.com and from any
// folder. kitCss() gives the edit bar on the page its shadow-root stylesheet.
export default defineConfig(({ isSsrBuild }) => ({
  root: here('.'),
  base: './',
  plugins: [react(), kitCss({ copyFonts: false })],
  server: { port: 5179 },
  publicDir: isSsrBuild ? false : 'public',
  build: { outDir: 'dist', emptyOutDir: true },
  // The server build runs once, in scripts/finish.mjs, to write the page into index.html.
  ssr: { noExternal: true },
}));
