import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    host: true,
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:4101',
        changeOrigin: true,
      },
      '/fhir/metadata': {
        target: process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:4101',
        changeOrigin: true,
      },
    },
  },
});
