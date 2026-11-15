import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// The brush lab: a dev server only (npm run dev:ink). Listens on the network
// so the feel can be tried on a tablet or phone.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  server: { port: 5178, host: true },
});
