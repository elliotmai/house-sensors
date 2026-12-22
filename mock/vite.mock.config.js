// Mock harness: runs the real app against mock/api.mock.js, so nothing leaves the machine.
// Usage: npx vite --config mock/vite.mock.config.js --port 3100 --strictPort
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

export default defineConfig({
  root,
  plugins: [
    react(),
    {
      // Swap the two modules that talk to Supabase for the mocks. Returning the file
      // directly avoids alias replacement, which would keep the leading './'.
      name: 'mock-data-layer',
      enforce: 'pre',
      resolveId(source) {
        if (/(^|\/)services\/api$/.test(source)) return path.join(here, 'api.mock.js');
        if (/(^|\/)config\/hive$/.test(source)) return path.join(here, 'hive.mock.js');
        return null;
      },
    },
  ],
  server: { open: false, host: '127.0.0.1' },
});
