import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development the API runs on localhost:8080; the browser only talks to the Vite origin.
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: { environment: 'jsdom' },
});
