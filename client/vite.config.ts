import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'production') {
    // Vite inlines VITE_* at build time; a build without it calls /api on the frontend host (404).
    const { VITE_API_URL } = loadEnv(mode, '.', 'VITE_');
    if (!VITE_API_URL?.trim()) {
      console.warn(
        '\n[build] WARNING: VITE_API_URL is not set. This bundle will call /api/* on its own origin, ' +
          'which 404s on Vercel. Set VITE_API_URL to the backend origin and rebuild.\n',
      );
    } else {
      console.log(`[build] VITE_API_URL = ${VITE_API_URL.trim()}`);
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // In development the API runs on localhost:8080; the browser only talks to the Vite origin.
      proxy: { '/api': 'http://localhost:8080' },
    },
    test: { environment: 'jsdom' },
  };
});
