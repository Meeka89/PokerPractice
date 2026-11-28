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
});
