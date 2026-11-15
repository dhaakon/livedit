import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { kitCss } from '../bar/kit-css.js';

// A static site with relative asset URLs, so it works from the daemon's
// /docs/ as well as from any static host or a file server.
// kitCss() gives the embedded edit bar its shadow-root stylesheet.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [react(), kitCss({ copyFonts: false })],
  server: { port: 5176 },
  build: { outDir: 'dist', emptyOutDir: true },
});
