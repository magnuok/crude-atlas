/**
 * Link previews for shared links (functions/index.js, a Cloudflare Pages Function): what a chat app or social
 * network shows when someone pastes crudeatlas.app/?id=… – the field, platform, company, country, basin or tanker
 * instead of the generic card. Without DOM or Workers APIs, so node --test can run it
 * (scripts/preview.test.mjs).
 */
import { oeText as rate, productionPeriod } from './placeCore.ts';
import { co2Text } from './siteEmissionsCore.ts';

/** Link-preview fetchers and search engines. Everyone else gets the page untouched, without any data lookup. */
const BOTS =
  /bot\b|bot\/|crawler|spider|preview|facebookexternalhit|facebot|slack|linkedin|whatsapp|telegram|discord|skypeuri|teams|embedly|iframely|vkshare|pinterest|mastodon|bluesky|cardyb|snapchat|line\/|kakaotalk|viber|tumblr|quora|outbrain|flipboard|nuzzel|google-inspectiontool|google-structured|chrome-lighthouse|yandex|baiduspider|petalbot|applebot|duckduckgo|qwantify|ia_archiver|mattermost|rocket\.chat|zulip|synapse|element\/|signal/i;

export function isPreviewBot(ua) {
  return !!ua && BOTS.test(ua);
}

/** What a shared URL points at, or null for the plain app. Same parameters as shareCore.ts writes. */
export function previewTarget(params) {
  const id = params.get('id');
  if (id && id.length < 200) return id.startsWith('ais-') ? { kind: 'vessel', mmsi: Number(id.slice(4)) || 0, id } : { kind: 'feature', id };
  const company = params.get('company');
  if (company && company.length < 200) return { kind: 'company', id: company };
  const report = params.get('report') ?? '';
  if (/^[A-Z]{2}$/.test(report)) return { kind: 'report', country: report };
  if (/^b:[a-z0-9-]+$/.test(report)) return { kind: 'basin', id: report.slice(2) };
  const where = params.get('where') ?? '';
  if (/^c:[A-Z]{2}$/.test(where)) return { kind: 'country', country: where.slice(2) };
  if (/^b:[a-z0-9-]+$/.test(where)) return { kind: 'basin', id: where.slice(2) };
  return null;
}

/** The end (exclusive) of the JSON array or object that starts at `start`. */
function jsonEnd(text, start) {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** One value out of a large JSON text without parsing all of it (a lookup file is up to several MB). */
function cut(text, needle, back) {
  let at = text.indexOf(needle);
  while (at >= 0) {
    // a row starts after "[" or ","
    const before = text[at - 1];
    if (at === 0 || before === '[' || before === ',' || before === '\n') {
      const start = at + back;
      const end = jsonEnd(text, start);
      if (end > 0) {
        try {
          return JSON.parse(text.slice(start, end));
        } catch {
          return null;
        }
      }
      return null;
    }
    at = text.indexOf(needle, at + 1);
  }
  return null;
}

/**
 * A row of tiles/lookup/search.json or search-more.json:
 * [id, name, kind, region(s), bbox, country, sub, weight, source?]. Null if the id is not in the text.
 */
export function findSearchRow(text, id) {
  return cut(text, `[${JSON.stringify(id)},`, 0);
}

/** A record { p, b } of tiles/lookup/<region>.json – all the feature's properties. */
export function findLookupRecord(text, id) {
  return cut(text, `{"p":{"id":${JSON.stringify(id)},`, 0);
}

// --- the words ------------------------------------------------------------------------------------------

const SM3_TO_BBL = 6.2898;
/** MSm³ oil equivalent a year → thousand barrels a day */
export const kboed = (msm3) => (msm3 * 1e6 * SM3_TO_BBL) / 365 / 1000;

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    return null;
  }
})();
const NAMES = { UK: 'United Kingdom', GB: 'United Kingdom', CD: 'DR Congo', CG: 'Republic of the Congo', CI: 'Côte d’Ivoire', MM: 'Myanmar' };
const THE = new Set(['US', 'UK', 'GB', 'NL', 'AE', 'PH', 'BS', 'GM', 'CG', 'CF', 'DO', 'KM', 'MV', 'MH', 'SB']);
/** "in Norway", "in the United States" */
export const inCountry = (code) => `in ${THE.has(code) ? 'the ' : ''}${countryName(code)}`;
export function countryName(code) {
  if (!code) return '';
  if (NAMES[code]) return NAMES[code];
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

const KIND = { field: 'field', discovery: 'discovery', facility: 'facility', pipeline: 'pipeline', wellbore: 'wellbore', licence: 'licence', flare: 'gas flaring site', emission: 'emission site', storage: 'CO₂ storage site' };
const HC = { OIL: 'oil', GAS: 'gas', 'OIL/GAS': 'oil & gas', 'GAS/CONDENSATE': 'gas/condensate', CONDENSATE: 'condensate' };
const VESSEL = { shuttle: 'shuttle tanker', crude: 'crude tanker', lng: 'LNG carrier', lpg: 'LPG carrier', product: 'product tanker' };
const TAIL = 'Crude Atlas – the world’s oil & gas on one map.';

/** "Equinor Energy AS" stays; all-caps names from registers ("OSEBERG A") get title case. */
export function niceName(s) {
  if (!s || s !== s.toUpperCase() || !/[A-Z]{3}/.test(s)) return s;
  return s.toLowerCase().replace(/(^|[\s\-/(])([a-zæøå])/g, (_, a, b) => a + b.toUpperCase());
}
const FACILITY = { fixed: 'platform', ship: 'production ship', floater: 'floating platform', subsea: 'subsea installation', onshore: 'onshore plant', landfall: 'landfall', loading: 'loading buoy', refinery: 'refinery', lng: 'LNG terminal', gasplant: 'gas plant', terminal: 'oil & gas terminal', compressor: 'compressor station' };
/** Register words in the case people write them */
const fixCase = (s) => String(s).replace(/\b(lng|lpg|fpso|fso|fpu|ngl|tlp|co₂e?)\b/gi, (w) => w.toUpperCase().replace('₂E', '₂e')).replace(/\bmt\b/g, 'Mt');
/** "North Sea Midstream Partners [100.00%]" → "North Sea Midstream Partners" */
const operatorName = (s) => niceName(String(s).replace(/\s*\[[^\]]*\]/g, '').trim());
const sentence = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const lower = (s) => (s ? String(s).toLowerCase() : '');

/** Where a field is, as people write it: "in Alberta", "in the Norwegian Sea" – some registers have codes instead of names. */
function inArea(area) {
  if (area === 'WoS') return 'west of Shetland';
  if (area === 'LAND') return 'onshore';
  if (area === 'federal offshore') return 'in federal waters';
  if (/^(north|south|east|west|centr)[a-z]+$/i.test(area)) return `in the ${area} region`;
  return `in ${/\b(sea|basin|gulf of)\b/i.test(area) ? 'the ' : ''}${area.replace(/ sea$/, ' Sea')}`;
}

/** Title and description of a feature from its search row and (when found) its lookup properties. */
export function describeFeature(row, p = null) {
  const kind = p?.kind ?? row?.[2] ?? 'feature';
  // the names of CO₂ storage are written as they should be; a licence number (EXL005) stays in capitals
  const rawName = p?.name ?? row?.[1] ?? '';
  const name = kind === 'storage' ? rawName : niceName(rawName);
  const code = p?.country ?? row?.[5] ?? '';
  const country = countryName(code);
  const sub = row?.[6] ?? '';
  const label = KIND[kind] ?? kind;
  if (kind === 'field' || kind === 'discovery') {
    const hc = HC[String(p?.hc ?? '').toUpperCase()] ?? lower(sub.split(' · ')[0]);
    const status = lower(p?.status ?? sub.split(' · ')[1] ?? '');
    const oe = p?.oe12 ?? (kind === 'field' ? row?.[7] : 0);
    const parts = [];
    let first = [status, hc, label].filter(Boolean).join(' ');
    if (p?.area) first += ` ${inArea(p.area)}`;
    if (country) first += p?.area ? `, ${country}` : ` ${inCountry(code)}`;
    if (p?.operator) first += `, operated by ${operatorName(p.operator)}`;
    parts.push(sentence(first) + '.');
    if (oe > 0) parts.push(`${rate(kboed(oe))}${productionPeriod(p ?? {}).sentence}.`);
    const since = [p?.discoveryYear ? `discovered ${p.discoveryYear}` : '', p?.startYear ? `on stream since ${p.startYear}` : ''].filter(Boolean).join(', ');
    if (since) parts.push(sentence(since) + '.');
    const line = [oe > 0 ? `${rate(kboed(oe))}${p?.prodBasis === 'capacity' ? ' capacity' : p?.prodBasis ? ` (${p.prodYear})` : ''}` : sentence(status), p?.operator ? `operator ${operatorName(p.operator)}` : '', p?.startYear ? `on stream ${p.startYear}` : p?.discoveryYear ? `discovered ${p.discoveryYear}` : ''].filter(Boolean).join(' · ');
    const kicker = [sentence(`${hc ? `${hc} ` : ''}${label}`), country].filter(Boolean).join(' · ');
    return { title: `${name} – ${hc ? `${hc} ` : ''}${label}${country ? `, ${country}` : ''}`, description: `${parts.join(' ')} ${TAIL}`, card: { kicker, name, line } };
  }
  const stage = kind === 'storage' ? p?.stage ?? sub : '';
  const what = kind === 'facility' ? FACILITY[p?.category] ?? label
    : stage === 'Exploring' ? 'CO₂ exploration area' : stage === 'Oil recovery' ? 'oil recovery with CO₂' : label;
  // a yearly figure of CO₂ storage, and with it no need to say that it is storing
  const stored = kind === 'storage' && p?.latest != null && p.year ? co2Text(Number(p.latest)) : '';
  const when = p?.typical ? 'a year' : `in ${p?.year}`;
  const about = stored || stage === 'Oil recovery' ? '' : sub;
  const parts = [`${sentence(what)}${country ? ` ${inCountry(code)}` : ''}${about ? ` – ${kind === 'storage' ? lower(about) : fixCase(about)}` : ''}.`];
  if (p?.operator) parts.push(`Operated by ${operatorName(p.operator)}.`);
  if (stored) parts.push(`${stored} of CO₂ ${when}.`);
  const start = p?.startup ?? p?.startYear;
  if (start) parts.push(`Start-up ${String(start).slice(0, 4)}.`);
  if (p?.belongsTo) parts.push(`Part of ${niceName(p.belongsTo)}.`);
  // "Flaring – Sleipner Ost" says what it is already
  const said = name.toLowerCase().includes(what.split(' ')[0].replace('gas', 'flaring'));
  const line = [stored ? `${stored} ${when}` : about ? fixCase(about) : '', p?.operator ? operatorName(p.operator) : '', start ? `start-up ${String(start).slice(0, 4)}` : ''].filter(Boolean).join(' · ');
  return { title: `${name}${said ? '' : ` – ${what}`}${country ? `, ${country}` : ''}`, description: `${parts.join(' ')} ${TAIL}`, card: { kicker: [sentence(what), country].filter(Boolean).join(' · '), name, line } };
}

export function describeCompany(row) {
  const name = row[1];
  const fields = /^(\d+) field/.exec(row[6] ?? '')?.[1];
  const parts = [];
  if (fields) parts.push(`${name} holds shares in ${fields} oil & gas field${fields === '1' ? '' : 's'}`);
  if (row[7] > 0) parts.push(`${parts.length ? 'with' : `${name} has`} equity production of ${rate(kboed(row[7]))} (last 12 months or latest estimates)`);
  const lead = parts.length ? `${parts.join(', ')}.` : `${name} on the map.`;
  const line = [fields ? `${fields} field${fields === '1' ? '' : 's'}` : '', row[7] > 0 ? `${rate(kboed(row[7]))} equity production` : ''].filter(Boolean).join(' · ');
  return { title: `${name} – oil & gas company`, description: `${lead} Its fields, platforms and pipelines, and production by field. ${TAIL}`, card: { kicker: 'Oil & gas company', name, line } };
}

export function describeCountry(code, report = false) {
  const name = countryName(code);
  return report
    ? { title: `${name} – oil & gas country report`, description: `Oil and gas production ${inCountry(code)} since the first year, the largest fields, operators and basins, and records. ${TAIL}`, card: { kicker: 'Country report', name, line: 'Production history · largest fields and operators · records' } }
    : { title: `${name} – oil & gas fields and infrastructure`, description: `Fields, platforms, pipelines, production and companies ${inCountry(code)}. ${TAIL}`, card: { kicker: 'Country', name, line: 'Oil & gas fields, platforms, pipelines and production' } };
}

export function describeBasin(b) {
  const parts = [];
  if (b.kboed > 0) parts.push(`${rate(b.kboed)} of oil & gas from ${b.fields} producing field${b.fields === 1 ? '' : 's'}`);
  if (b.countries?.length) parts.push(b.countries.length === 1 ? inCountry(b.countries[0]) : `in ${b.countries.map(countryName).join(', ')}`);
  const lead = parts.length ? `${sentence(parts.join(' '))}.` : '';
  const top = b.top?.length ? ` Largest: ${b.top.slice(0, 3).join(', ')}.` : '';
  const line = [b.kboed > 0 ? rate(b.kboed) : '', b.fields ? `${b.fields} producing field${b.fields === 1 ? '' : 's'}` : '', (b.countries ?? []).map(countryName).join(', ')].filter(Boolean).join(' · ');
  return { title: `${b.name} – basin report`, description: `${lead}${top} ${TAIL}`.trim(), card: { kicker: 'Basin report', name: b.name, line } };
}

export function describeVessel(v, mmsi) {
  if (!v) return { title: `Tanker MMSI ${mmsi}`, description: `Live AIS position of the tanker with MMSI ${mmsi}. ${TAIL}`, card: { kicker: 'Tanker', name: `MMSI ${mmsi}`, line: 'Live AIS position' } };
  const label = VESSEL[v.c] ?? 'tanker';
  const name = v.n ?? `MMSI ${mmsi}`;
  const bits = [v.imo ? `IMO ${v.imo}` : '', v.len ? `${v.len} m` : ''].filter(Boolean).join(', ');
  const dest = v.dest ? ` Bound for ${v.dest}.` : '';
  return {
    title: `${name} – ${label}`,
    description: `Live AIS position, speed and port calls of the ${label} ${name}${bits ? ` (${bits})` : ''}.${dest} ${TAIL}`,
    card: { kicker: sentence(label), name, line: [bits.replace(', ', ' · '), v.dest ? `bound for ${v.dest}` : 'live AIS position'].filter(Boolean).join(' · ') },
  };
}

// --- the tags -------------------------------------------------------------------------------------------

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The tags that replace the page's generic ones (title is set separately; `image`, when given, replaces og.png). */
export function metaTags({ title, description, url, image }) {
  const t = esc(`${title} · Crude Atlas`);
  const d = esc(description);
  const u = esc(url);
  return [
    ...(image
      ? [
          `<meta property="og:image" content="${esc(image)}" />`,
          `<meta property="og:image:type" content="image/png" />`,
          `<meta property="og:image:alt" content="${esc(`Map: ${title}`)}" />`,
          `<meta name="twitter:image" content="${esc(image)}" />`,
        ]
      : []),
    `<meta name="description" content="${d}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${u}" />`,
    `<meta property="og:site_name" content="Crude Atlas" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<link rel="canonical" href="${u}" />`,
  ].join('\n    ');
}

/** The share parameters of a target (the inverse of previewTarget), for the picture's address. */
export function targetQuery(target) {
  const q = new URLSearchParams();
  if (target.kind === 'feature') q.set('id', target.id);
  else if (target.kind === 'vessel') q.set('id', `ais-${target.mmsi}`);
  else if (target.kind === 'company') q.set('company', target.id);
  else if (target.kind === 'report') q.set('report', target.country);
  else if (target.kind === 'basin') q.set('report', `b:${target.id}`);
  else if (target.kind === 'country') q.set('where', `c:${target.country}`);
  return q.toString().replace(/%3A/gi, ':');
}

/**
 * The address a preview is cached under: only what it shows (and the data version, for the picture). Anything else in
 * the shared address – a tracking parameter, a made-up version – would otherwise have the same picture drawn again.
 */
export const cacheKey = (origin, name, target, version) =>
  `${origin}/__${name}?${targetQuery(target)}${version ? `&v=${encodeURIComponent(version)}` : ''}`;
