import { NETWORK } from '../shared/src/config.ts';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Accessible depuis les autres PC du réseau local.
    host: true,
    port: 5173,
    proxy: {
      [NETWORK.path]: { target: `ws://localhost:${NETWORK.port}`, ws: true },
    },
  },
  build: { chunkSizeWarningLimit: 1500 },
});
