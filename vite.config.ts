import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dataAdmin } from './scripts/data-admin-plugin.mjs';
import { TARGET } from './scripts/build-target.mjs';
import { headersFile } from './scripts/headers.mjs';
import { DEFAULT_DATA } from './shared/previewData.mjs';

// `base` can be overridden for GitHub Pages, e.g. BASE=/crude-atlas/ npm run build
const base = process.env.BASE ?? '/';
/** Public address of the site, e.g. https://crudeatlas.app – link previews need absolute URLs */
const site = process.env.SITE_URL?.replace(/\/$/, '') ?? '';
/** Cloudflare Web Analytics site token (public, cookie-free beacon) – only set for the production deploy */
const beacon = process.env.CF_BEACON_TOKEN?.trim() ?? '';

/** Without data of its own (npm run data:pull) the app reads the published data */
if (!process.env.VITE_DATA_URL && !existsSync('public/data/manifest.json')) {
  process.env.VITE_DATA_URL = DEFAULT_DATA;
  console.log(`[data] no snapshots in public/data – using the published data at ${DEFAULT_DATA}`);
}
/** The bucket only answers http://localhost:5173 and :4173. From another port, or a phone, the app takes this way around (src/lib/dataRoot.ts) */
const mirror = process.env.VITE_DATA_URL && { '/mirror/data': { target: process.env.VITE_DATA_URL, changeOrigin: true, rewrite: (p: string) => p.replace('/mirror/data', '') } };

/** What the app needs from the start, but changes far less often than the app: files of their own, which stay in the browser's cache */
const VENDORS = { react: /node_modules\/(react|react-dom|scheduler)\/|commonjsHelpers/, maplibre: /node_modules\/maplibre-gl\/.*\.mjs$/ };

export default defineConfig({
  base,
  server: { proxy: mirror || undefined },
  build: {
    target: TARGET,
    chunkSizeWarningLimit: 1100, // MapLibre alone is about 1 MB
    rollupOptions: { output: { manualChunks: (id) => Object.entries(VENDORS).find(([, files]) => files.test(id))?.[0] } },
  },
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
    {
      // index.html asks for the entry file again under another address when it did not arrive. A file that imports from
      // the entry would then start a second copy of the app, so nothing may.
      name: 'nothing-imports-the-entry',
      generateBundle(_, bundle) {
        const files = Object.values(bundle).flatMap((f) => (f.type === 'chunk' ? [f] : []));
        const entry = files.find((f) => f.isEntry)?.fileName ?? '';
        const wrong = files.find((f) => f.imports.includes(entry) || f.dynamicImports.includes(entry));
        if (wrong) this.error(`${wrong.fileName} imports the entry file: put what they share into a chunk of its own (VENDORS)`);
      },
    },
    {
      // dist/_headers, from the finished page: the policy names its inline script by content
      name: 'security-headers',
      apply: 'build',
      async writeBundle({ dir }) {
        const html = await readFile(path.join(dir!, 'index.html'), 'utf8');
        await writeFile(path.join(dir!, '_headers'), headersFile({ html, dataUrl: process.env.VITE_DATA_URL, basemapUrl: process.env.VITE_BASEMAP_URL }));
      },
    },
  ],
});
