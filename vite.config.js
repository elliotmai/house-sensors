import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Development only: on a fresh start, prepare Home and the libraries it uses
 * before answering the first request, so a first visit never lands on a
 * half-started server. If preparing fails, requests go through as usual.
 */
const readyBeforeFirstVisit = () => ({
  name: 'ready-before-first-visit',
  apply: 'serve',
  configureServer(server) {
    let ready;
    const prepare = async () => {
      const client = server.environments.client;
      const seen = new Set();
      const visit = async (url) => {
        if (seen.has(url)) return;
        seen.add(url);
        await client.transformRequest(url);
        const mod = await client.moduleGraph.getModuleByUrl(url);
        await Promise.all([...(mod?.importedModules || [])].map((m) => visit(m.url)));
      };
      await visit('/src/index.jsx');
    };
    server.middlewares.use((req, res, next) => {
      ready ??= prepare().catch((err) => server.config.logger.warn(`Preparing Home failed: ${err.message}`));
      ready.then(() => next());
    });
  },
});

export default defineConfig({
  plugins: [react(), readyBeforeFirstVisit()],
  server: {
    port: 3000,
    open: true,
    host: true,
    // Prepare the screens at startup, so the first visit doesn't wait for them.
    warmup: { clientFiles: ['./src/index.jsx', './src/components/Overview.jsx'] },
  },
  build: {
    outDir: 'build',
  },
});
