/**
 * GEM's text and shapes made ready for the map: countries, owners, field names, fuels, and simplified outlines.
 */
import { round } from './lib.mjs';

export const splitCountries = (s) => String(s ?? '').split(/;\s*|,\s*/).map((c) => c.trim()).filter(Boolean);

/** GEM's editors mark companies they mean to merge: "Bashneft [TO BE DELETED]", at times misspelt. Taken out of the raw
 * JSON of a feed (scripts/gemFeeds.mjs), so nothing that reads one meets the mark. */
export const withoutEditorsMarks = (text) => text.replace(/ *\[TO BE D[A-Z]*\]/g, '');

/** "Saudi Arabian Oil Co" vs "Saudi Arabian Oil" / "ADNOC Offshore" vs "Abu Dhabi National Oil Company PJSC" */
const companyTokens = (s) =>
  String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !/^(co|ltd|plc|company|corp|corporation|sa|se|pjsc|saog|saoc|inc|llc|nv|bv|holdings?|group|limited|the)$/.test(w));

/** "Saudi Arabian Oil Co [100.0%]; TotalEnergies SE [0.0%]; Chevron Corp" → [{ company, share }], share null where GEM has none */
function ownerList(s) {
  const out = [];
  for (const part of String(s ?? '').split(/;\s*/)) {
    const m = part.match(/^(.*?)\s*\[([\d.]+)%\]\s*$/);
    const company = (m ? m[1] : part).trim().replace(/^small shareholder\(s\)$/i, 'Other shareholders');
    if (company) out.push({ company, share: (m && round(Number(m[2]), 3)) || null });
  }
  return out;
}

const sumShares = (list) => list.reduce((t, o) => t + (o.share ?? 0), 0);

/**
 * The owners of a unit with their shares in percent. `parents`: GEM's "Parent" (or "Owner"); `direct`: its "Owner", the
 * companies that hold the licence. GEM writes 0.0 % for a parent whose share it has not worked out. Where the direct
 * owners' shares are complete and settle it, the parent gets what is its own: the part of the company that bears its
 * name, or, when it is the only one left, what the others leave. Otherwise its share stays null: not known.
 */
export function parseOwners(parents, direct = null) {
  const out = ownerList(parents);
  if (out.length === 1) return [{ ...out[0], share: out[0].share ?? 100 }];
  let left = ownerList(direct).filter((o) => o.share);
  const total = sumShares(left);
  if (total > 98 && total < 102 && out.some((o) => !o.share)) {
    // the direct owners the parents with a share account for
    const partly = out.filter((o) => {
      if (!o.share) return false;
      const i = left.findIndex((d) => Math.abs(d.share - o.share) <= 0.06);
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
    for (const o of out.filter((x) => !x.share)) {
      const name = companyTokens(o.company).join('');
      const own = name ? left.filter((d) => companyTokens(d.company).join('').startsWith(name)) : [];
      // more than all of it: others own part of that company
      if (!own.length || sumShares(out) + sumShares(own) > total + 1) continue;
      o.share = round(sumShares(own), 3);
      left = left.filter((d) => !own.includes(d));
    }
    const open = out.filter((o) => !o.share);
    const rest = round(sumShares(left) - sumShares(partly), 2);
    if (open.length === 1 && rest > 0.1 && (left.length === 1 || !partly.length)) open[0].share = rest;
  }
  return sumShares(out) >= 99 ? out.filter((o) => o.share) : out;
}

/** Use the owner's (parent) name as operator when GEM's operator string clearly refers to the same company. */
export function matchOperator(operator, owners) {
  if (!operator) return owners[0]?.company ?? null;
  const t = companyTokens(operator);
  for (const o of owners) {
    const ot = companyTokens(o.company);
    const k = Math.min(2, t.length, ot.length);
    if (k && t.slice(0, k).join(' ') === ot.slice(0, k).join(' ')) return o.company;
  }
  return operator;
}

function simplifyPath(line, tolerance = 0.004) {
  if (line.length <= 2) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = 1;
  keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop();
    const [ax, ay] = line[start], [bx, by] = line[end];
    const dx = bx - ax, dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    let best = tolerance, bestIndex = -1;
    for (let i = start + 1; i < end; i++) {
      const [x, y] = line[i];
      const t = lengthSq ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSq)) : 0;
      const distance = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      if (distance > best) { best = distance; bestIndex = i; }
    }
    if (bestIndex >= 0) {
      keep[bestIndex] = 1;
      stack.push([start, bestIndex], [bestIndex, end]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

export function simplifyPipelineGeometry(geometry) {
  if (geometry.type === 'LineString') return { ...geometry, coordinates: simplifyPath(geometry.coordinates) };
  if (geometry.type === 'MultiLineString') return { ...geometry, coordinates: geometry.coordinates.map((line) => simplifyPath(line)) };
  return geometry;
}

/** ~50 m tolerance: invisible at the zoom levels where GEM outlines are shown, but 2–3× smaller files. */
export function simplifyFieldGeometry(geometry, tolerance = 0.0005) {
  const ring = (r) => {
    const s = simplifyPath(r, tolerance);
    return s.length >= 4 ? s : r;
  };
  if (geometry.type === 'Polygon') return { ...geometry, coordinates: geometry.coordinates.map(ring) };
  if (geometry.type === 'MultiPolygon') return { ...geometry, coordinates: geometry.coordinates.map((poly) => poly.map(ring)) };
  return geometry;
}

const DIRECTIONAL = /^(north|south|east|west|greater|upper|lower|central|new|big|little)$/i;

/** "Ahvaz-Asmari Oil Field (Khuzestan, Iran)" → "Ahvaz-Asmari"; keeps "North Field" */
export function fieldName(raw) {
  let n = String(raw ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  const stripped = n.replace(/\s+(oil|gas|condensate|oil and gas|gas and condensate|oil & gas)?\s*(field|project|development|complex|unit|cluster)s?$/i, '').trim();
  if (stripped.length >= 3 && !DIRECTIONAL.test(stripped) && stripped !== n) n = stripped;
  return n;
}

export const hcOf = (fuel = '', oil = 0, gas = 0) => {
  const f = fuel.toLowerCase();
  if (/oil/.test(f) && /gas/.test(f)) return 'OIL/GAS';
  if (/condensate/.test(f)) return 'GAS/CONDENSATE';
  if (/oil/.test(f)) return 'OIL';
  if (/gas/.test(f)) return 'GAS';
  return oil > 0 && gas > 0 ? 'OIL/GAS' : oil > 0 ? 'OIL' : gas > 0 ? 'GAS' : null;
};

export const PIPE_MEDIUM = (fuel = '') => (/gas/i.test(fuel) ? 'Gas' : /ngl|condensate/i.test(fuel) ? 'Condensate' : /oil|crude|petroleum/i.test(fuel) ? 'Oil' : fuel || null);

export const PIPE_PHASE = (s = '') => {
  const t = s.toLowerCase();
  if (/operat/.test(t)) return 'IN SERVICE';
  if (/construct/.test(t)) return 'UNDER CONSTRUCTION';
  if (/propos|announc|pre-construct|permit/.test(t)) return 'FUTURE';
  if (/idle|mothball|shelved/.test(t)) return 'NOT IN USE';
  if (/retired|cancel|abandon|decommission/.test(t)) return 'DECOMMISSIONED';
  return s.toUpperCase() || null;
};
