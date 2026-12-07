import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// A interface é compilada para dist/ e carregada pelo Electron através do protocolo interno
// app:// — não existe servidor web, nem mesmo em desenvolvimento (ver scripts/dev.mjs).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
