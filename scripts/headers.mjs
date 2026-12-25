/**
 * The response headers of the site (dist/_headers, read by Cloudflare Pages), written after `vite build`
 * (vite.config.ts): what the page may load and from where (Content-Security-Policy), https only, and no other
 * site may show it in a frame. A new outside address in the app – a map, photos, an API – has to be added here,
 * or browsers block it on the live site; scripts/headers.test.mjs checks the ones in the map and photo code.
 */
import { createHash } from 'node:crypto';
import { DEFAULT_DATA } from '../shared/previewData.mjs';

/** Background maps: CARTO, the public Protomaps fonts and sprites, Esri's satellite pictures */
const MAPS = ['https://basemaps.cartocdn.com', 'https://*.basemaps.cartocdn.com', 'https://protomaps.github.io', 'https://server.arcgisonline.com', 'https://ibasemaps-api.arcgis.com'];
/** Field photos: Wikimedia Commons (search and files) and the ones Sodir lists */
const PHOTOS = ['https://commons.wikimedia.org', 'https://upload.wikimedia.org', 'https://factpages.sodir.no'];

const origins = (urls) => urls.filter(Boolean).map((u) => new URL(u).origin);

export function contentSecurityPolicy({ html, dataUrl, basemapUrl }) {
  // the page's inline scripts, by their content: any other inline script is not run
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return Object.entries({
    'default-src': ["'self'"],
    // Cloudflare Web Analytics: the script, and where it reports to
    'script-src': ["'self'", ...inline, 'https://static.cloudflareinsights.com'],
    'connect-src': ["'self'", ...new Set(origins([dataUrl || DEFAULT_DATA, basemapUrl])), ...MAPS, ...PHOTOS, 'https://cloudflareinsights.com'],
    'img-src': ["'self'", 'data:', 'blob:', ...MAPS, ...PHOTOS],
    // styles set by the map and the charts while the app runs
    'style-src': ["'self'", "'unsafe-inline'"],
    'font-src': ["'self'", 'data:'],
    // MapLibre's worker is a file of our own; from a blob only if it ever comes from another address
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }).map(([name, values]) => `${name} ${values.join(' ')}`).join('; ');
}

export const headersFile = (options) => `# written by scripts/headers.mjs
/*
  Content-Security-Policy: ${contentSecurityPolicy(options)}
  Strict-Transport-Security: max-age=31536000
  X-Frame-Options: DENY
`;
