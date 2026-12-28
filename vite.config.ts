import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
export default defineConfig({ base: './', plugins: [preact()], build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 200000 } });
