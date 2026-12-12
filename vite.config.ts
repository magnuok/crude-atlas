import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dataAdmin } from './scripts/data-admin-plugin.mjs';

// `base` can be overridden for GitHub Pages, e.g. BASE=/crude-atlas/ npm run build
const base = process.env.BASE ?? '/';
/** Public address of the site, e.g. https://crudeatlas.app – link previews need absolute URLs */
const site = process.env.SITE_URL?.replace(/\/$/, '') ?? '';
/** Cloudflare Web Analytics site token (public, cookie-free beacon) – only set for the production deploy */
const beacon = process.env.CF_BEACON_TOKEN?.trim() ?? '';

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
    {
      name: 'cf-web-analytics',
      transformIndexHtml: (html) =>
        beacon
          ? html.replace(
              '</body>',
              `  <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: beacon })}'></script>\n  </body>`,
            )
          : html,
    },
  ],
});
