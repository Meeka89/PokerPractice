/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const serverPort = Number(process.env.POKER_PORT ?? 5317);

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5318,
    proxy: { '/api': `http://localhost:${serverPort}` },
  },
  build: { outDir: 'dist' },
  test: {
    // Every new Store runs the migrations that seed the ~900-chart study library (about 0.35 s each).
    // Server tests open several stores, and parallel workers compete for CPU, so 5 s was too tight.
    testTimeout: 20_000,
  },
});
