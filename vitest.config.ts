import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    environmentMatchGlobs: [['**/*.test.tsx', 'jsdom']],
    setupFiles: ['./src/test/setup.ts'],
  },
  // This machine may not resolve `localhost`; bind vitest API to loopback IP.
  server: { host: '127.0.0.1' },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
});
