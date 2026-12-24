import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Same as production, where Vercel proxies /api, so the browser sees one origin.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' },
  },
});
