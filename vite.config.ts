import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// GitHub Pages: https://tetetepoke.github.io/element118/
export default defineConfig({
  base: '/element118/',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    // separate pages: the 2D game (index.html), the 3D prototype (3d/), chapter 1 (chapter1/) and chapter 2 (chapter2/)
    rollupOptions: {
      // the one-file 2D build (scripts/build-single-html.py) sets E118_SINGLE and leaves the 3D page out
      input: process.env.E118_SINGLE
        ? { main: resolve(__dirname, 'index.html') }
        : { main: resolve(__dirname, 'index.html'), proto3d: resolve(__dirname, '3d/index.html'), chapter1: resolve(__dirname, 'chapter1/index.html'), chapter2: resolve(__dirname, 'chapter2/index.html'), chapter3: resolve(__dirname, 'chapter3/index.html') },
    },
  },
  server: { host: true },
});
