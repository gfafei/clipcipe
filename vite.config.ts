import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Two MV3 build entries: the background service worker and the side-panel
// React app. `background` is named so entryFileNames below can pin it to a
// flat, predictable filename that public/manifest.json references directly
// (["background.js"]). The side-panel html entry keeps Vite's default
// behavior of mirroring its source path relative to project root, so it lands
// at dist/src/sidepanel/index.html — matching manifest.json's
// side_panel.default_path.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/index.ts'),
        sidepanel: resolve(__dirname, 'src/sidepanel/index.html'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background'
            ? '[name].js'
            : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/chunk-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
