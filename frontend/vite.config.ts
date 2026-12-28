import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import cesium from 'vite-plugin-cesium';

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/nasa-lunar-landing-site-explorer/' : '/',
  plugins: [react(), cesium()],
  server: {
    port: 5173,
    host: true,
    allowedHosts: ['unenumerative-transsensual-elia.ngrok-free.dev'],
    proxy: {
      '/api/planner': 'http://127.0.0.1:8000',
    },
  },
});

