import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    host: true,
    // Prepare the screens at startup, so the first visit doesn't wait for them.
    warmup: { clientFiles: ['./src/index.jsx', './src/components/Overview.jsx'] },
  },
  // Quicker first start: only the real app's page is scanned (not mock/), and
  // the libraries are prepared without their source maps. Development only.
  optimizeDeps: {
    entries: ['index.html'],
    esbuildOptions: { sourcemap: false },
  },
  build: {
    outDir: 'build',
  },
});
