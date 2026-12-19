// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

/** @type {Record<string, string | undefined>} */
const env = /** @type {any} */ (globalThis).process.env;

// https://astro.build/config
export default defineConfig({
  // Set to the real domain at go-live (enables og:image link previews).
  // site: 'https://harrysslices.com',
  // The GitHub Pages workflow sets SITE_URL / BASE_PATH so the preview works under /harrys-slices/.
  site: env.SITE_URL,
  base: env.BASE_PATH ?? '/',
  integrations: [react()],

  vite: {
    plugins: [tailwindcss()],
    // The lazy-loaded 3D hero (three.js) is one big chunk by design.
    build: { chunkSizeWarningLimit: 1400 },
  },
});