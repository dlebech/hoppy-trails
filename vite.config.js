import { defineConfig } from 'vite';
export default defineConfig({ base: './', server: { hmr: false, host: true }, build: { target: 'es2022', chunkSizeWarningLimit: 2000 } });
