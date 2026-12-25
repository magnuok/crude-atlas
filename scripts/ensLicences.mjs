/**
 * Who owns the Danish licences: the Danish Energy Agency's page "Danish Licences and Licensees", and which licence a
 * field belongs to (fetch-ens.mjs).
 */
import { bboxOf } from './hosts.mjs';
import { pointInGeometry, round } from './lib.mjs';

export const LICENCES_PAGE = 'https://ens.dk/en/energy-sources/danish-licences-and-licensees';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The page → licence → { name, operator, owners: [{ company, share }] }, largest owner first. `company` gives the name to
 * show; units of one company are added up. The key is the licence's number as in the agency's shape file; the Sole
 * Concession of 1962 is "DUC" there.
 */
export function parseLicences(html, company, log = null) {
  const out = new Map();
  for (const part of html.split(/<span\s+class="button__content">/).slice(1)) {
    const name = text(part.slice(0, part.indexOf('</span>')));
    const key = /^sole concession/i.test(name) ? 'DUC' : name.match(/^\d+\/\d+/)?.[0];
    const after = (title) => part.match(new RegExp(`<h4>\\s*${title}[^<]*</h4>\\s*<(p|ul)>([\\s\\S]*?)</\\1>`, 'i'))?.[2] ?? '';
    if (!key) continue;
    const by = new Map();
    for (const [, li] of after('Company Share').matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
      const m = text(li).match(/^(.*?)\s*:\s*([\d.,]+)\s*%?$/);
      if (m) by.set(company(m[1]), (by.get(company(m[1])) ?? 0) + Number(m[2].replace(',', '.')));
    }
    const total = [...by.values()].reduce((t, v) => t + v, 0);
    if (Math.abs(total - 100) > 1) {
      log?.(`WARNING licence ${name}: its shares add up to ${round(total, 1)} % – not used`);
      continue;
    }
    out.set(key, { name, operator: company(text(after('Operator'))), owners: [...by].map(([c, v]) => ({ company: c, share: round(v, 2) })).sort((a, b) => b.share - a.share) });
  }
  if (!out.has('DUC')) throw new Error(`no Sole Concession on ${LICENCES_PAGE} – page changed?`);
  return out;
}

const plain = (s) => String(s ?? '').trim().toUpperCase();

/** Which part (0–1) of `geometry` lies in `other`, on a grid of 40 × 40 points. */
function partIn(geometry, other) {
  const [x0, y0, x1, y1] = bboxOf(geometry);
  let all = 0, inside = 0;
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
    const p = [x0 + ((i + 0.5) / 40) * (x1 - x0), y0 + ((j + 0.5) / 40) * (y1 - y0)];
    if (!pointInGeometry(p, geometry)) continue;
    all++;
    if (pointInGeometry(p, other)) inside++;
  }
  return all ? inside / all : 0;
}

/** The number of a field's licence: of those that bear its name, else of all, the one with the largest part of it (a fifth or more). */
export function licenceOf(name, geometry, shapes) {
  const named = shapes.filter((l) => l.geometry && plain(l.properties.POLYGON_NA).split(/\s+DEL\b/)[0] === plain(name));
  const rank = (list) => list.map((l) => ({ l, part: partIn(geometry, l.geometry) })).sort((a, b) => b.part - a.part)[0];
  const best = named.length ? rank(named) : rank(shapes.filter((l) => l.geometry));
  return best && (named.length || best.part >= 0.2) ? String(best.l.properties.LICENCE).trim() : null;
}
