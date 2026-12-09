import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dataAdmin } from './scripts/data-admin-plugin.mjs';

// `base` can be overridden for GitHub Pages, e.g. BASE=/crude-atlas/ npm run build
const base = process.env.BASE ?? '/';
/** Public address of the site, e.g. https://crudeatlas.app – link previews need absolute URLs */
const site = process.env.SITE_URL?.replace(/\/$/, '') ?? '';

export default defineConfig({
  base,
  plugins: [
    react(),
    dataAdmin(),
    {
      name: 'site-url',
      transformIndexHtml: (html) =>
        site
          ? html
              .replace('<meta property="og:image" content="/og.png" />', `<meta property="og:image" content="${site}/og.png" />\n    <meta property="og:url" content="${site}/" />\n    <link rel="canonical" href="${site}/" />`)
          : html,
    },
  ],
});
