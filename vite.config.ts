import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
export default defineConfig({ base: './', plugins: [preact()], build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 2000, assetsInlineLimit: 200000 } });
