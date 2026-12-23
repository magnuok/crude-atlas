/**
 * Texas: monthly production per lease reported to the Railroad Commission of Texas (RRC), for GEM's Texas units in
 * the United States region. GEM's Texas units are RRC fields split by operator ("Briscoe Ranch (Eagleford) - Javelin
 * Energy Partners Mgmt Oil and Gas Asset") plus three play-wide projects (Spraberry Trend, Barnett Shale, Eagleford),
 * each with a one-year estimate; the RRC's leases give the same split month by month.
 *
 * Source: the RRC's Production Data Query dump (PDQ_DSV.zip, ~3.7 GB, CSV with "}" as separator, refreshed on the
 * last Saturday of each month) from the RRC's GoAnywhere file share. OG_LEASE_CYCLE_DATA_TABLE (~13 GB unzipped,
 * one row per lease and month since 1993) is streamed through `unzip -p` and summed per field, operator and month
 * from FIRST_YEAR; only that sum is cached (.cache/rrc/pdq-<dump date>.json.gz) – the zip is deleted afterwards so
 * the build cache stays small.
 *
 * Units: oil and condensate bbl → MSm³; gas-well gas and casinghead gas mcf → GSm³. The newest months are short
 * while late reports come in (the RRC calls a month substantially complete after about six months); months whose
 * statewide o.e. is under 90 % of the median of the six before are left out.
 *
 * Licence: the RRC publishes the data sets free of charge as public information (Texas Public Information Act);
 * it disclaims warranties and asks that the data not be presented as an official record. Credit: Railroad Commission
 * of Texas (docs/LICENSING.md).
 */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fetchRetry, round } from './lib.mjs';

export const PAGE = 'https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/';
/** The GoAnywhere share link of the PDQ dump on PAGE ("Production Data Query Dump"). */
const SHARE = 'https://mft.rrc.texas.gov/link/1f5ddb8d-329a-4459-b7f8-177b4f5ee60d';
const MFT = 'https://mft.rrc.texas.gov';
const CACHE = path.resolve('.cache/rrc');
const UA = 'Mozilla/5.0 (compatible; crude-atlas data build)';
export const FIRST_YEAR = 2015;
const BBL_PER_SM3 = 6.2898;
const M3_PER_MCF = 28.3168;

const text = (v) => (v == null ? '' : String(v).trim());
const mi = (y, m) => y * 12 + m - 1;
const ym = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

// ---- names ----------------------------------------------------------------------------------

const DIRECTIONS = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
/** An RRC or GEM field name as a key: "NEWARK, EAST (BARNETT SHALE)" = "Newark East (Barnett Shale)", "SUGARKANE (EAGLE FORD)" = "Sugarkane (Eagleford)". */
export const fieldKey = (s) =>
  text(s).toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9]+/g, ' ').trim()
    .replace(/\b(NORTH|SOUTH|EAST|WEST)\b/g, (m) => DIRECTIONS[m]).replace(/ /g, '');

const NOISE = /\b(LLC|L L C|LP|L P|INC|CO|CORP|CORPORATION|COMPANY|LTD|LIMITED|THE|USA|U S A|US|OPERATING|OPERATIONS|OPER|OPERATOR|PRODUCTION|PROD|ENERGY|RESOURCES|OIL|GAS|AND|EXPL|EXPLORATION|PETROLEUM|MGMT|MANAGEMENT|PARTNERS|HOLDINGS|TEXAS|TX|O|G|E|P)\b/g;
/** An operator name reduced to what tells companies apart: "JAVELIN ENERGY PARTNERS MANAGEMENT, LLC" → "JAVELIN". */
export const operatorKey = (s) => text(s).toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9]+/g, ' ').replace(NOISE, ' ').replace(/\s+/g, ' ').trim();

/** "JAVELIN ENERGY PARTNERS MANAGEMENT, LLC" → "Javelin Energy Partners Management". */
export function operatorName(s) {
  const name = text(s).replace(/[\s,]+(L\.?L\.?C|L\.?P|INC|CORP|CORPORATION|CO|LTD|COMPANY)\.?$/i, '').replace(/,$/, '').trim();
  if (!name) return null;
  const keepUpper = new Set(['USA', 'LLC', 'LP', 'EOG', 'XTO', 'BPX', 'SM', 'EP', 'II', 'III', 'IV', 'TX', 'US']);
  return name.toLowerCase().replace(/(^|[\s\-/(&.])([a-z0-9]+)/g, (m, p, w) => p + (keepUpper.has(w.toUpperCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)));
}

const ASSET = /^(.*?) - (.*?) (?:Oil and Gas|Oil|Gas) Asset \(Texas, United States\)$/;
/** A GEM Texas operator unit → { field, operator } ("Briscoe Ranch (Eagleford)", "Javelin Energy Partners Mgmt"), else null. */
export function gemAsset(pipelineName) {
  const m = ASSET.exec(text(pipelineName));
  return m ? { field: m[1], operator: m[2] } : null;
}

/**
 * GEM's play-wide Texas projects. `all`: the project is the whole of the RRC fields matching `fields` (its operator
 * units are parts of it and not counted – scripts/basins.mjs); `rest`: GEM counts the project beside its operator
 * units, so it gets what none of them covers.
 */
export const PLAYS = [
  { project: /^Spraberry Trend Oil and Gas Project \(Texas/, fields: /^SPRABERRY \(TREND AREA\)/, mode: 'all' },
  { project: /^Barnett Shale Oil and Gas Project \(Texas/, fields: /^NEWARK, EAST \(BARNETT SHALE\)/, mode: 'all' },
  { project: /^Eagleford Oil and Gas Project \(Texas/, fields: /EAGLE ?FORD/, mode: 'rest' },
];

// ---- the dump --------------------------------------------------------------------------------

/**
 * Lines of OG_LEASE_CYCLE_DATA_TABLE → { from, fields: {no: name}, operators: {no: name}, pairs: {"field|operator":
 * [[month index − from·12, oil, gas, cond, casinghead], …]} } – summed per field, operator and month from `from`.
 */
export async function aggregateLeases(lines, { from = FIRST_YEAR } = {}) {
  let c = null;
  const pairs = new Map(), fields = new Map(), operators = new Map();
  for await (const line of lines) {
    const r = line.split('}');
    if (!c) {
      const h = r.map(text);
      const col = (n) => {
        const i = h.indexOf(n);
        if (i < 0) throw new Error(`RRC OG_LEASE_CYCLE_DATA_TABLE: no ${n} column – format changed?`);
        return i;
      };
      c = { y: col('CYCLE_YEAR'), m: col('CYCLE_MONTH'), op: col('OPERATOR_NO'), field: col('FIELD_NO'), oil: col('LEASE_OIL_PROD_VOL'), gas: col('LEASE_GAS_PROD_VOL'), cond: col('LEASE_COND_PROD_VOL'), csgd: col('LEASE_CSGD_PROD_VOL'), opName: col('OPERATOR_NAME'), fieldName: col('FIELD_NAME') };
      continue;
    }
    const y = Number(r[c.y]);
    if (!(y >= from)) continue;
    const oil = Number(r[c.oil]) || 0, gas = Number(r[c.gas]) || 0, cond = Number(r[c.cond]) || 0, csgd = Number(r[c.csgd]) || 0;
    if (!(oil || gas || cond || csgd)) continue;
    const i = (y - from) * 12 + Number(r[c.m]) - 1;
    const k = `${r[c.field]}|${r[c.op]}`;
    let m = pairs.get(k);
    if (!m) pairs.set(k, (m = new Map()));
    const v = m.get(i);
    if (v) { v[0] += oil; v[1] += gas; v[2] += cond; v[3] += csgd; } else m.set(i, [oil, gas, cond, csgd]);
    if (!fields.has(r[c.field])) fields.set(r[c.field], text(r[c.fieldName]));
    if (!operators.has(r[c.op])) operators.set(r[c.op], text(r[c.opName]));
  }
  if (!c) throw new Error('RRC OG_LEASE_CYCLE_DATA_TABLE: empty');
  return {
    from,
    fields: Object.fromEntries(fields),
    operators: Object.fromEntries(operators),
    pairs: Object.fromEntries([...pairs].map(([k, m]) => [k, [...m].sort((a, b) => a[0] - b[0]).map(([i, v]) => [i, ...v])])),
  };
}

/** The dump's file name, size and date on the share page ("11/27/26 6:01:24 AM" → "2026-11-27"). */
export function shareListing(html) {
  const m = /<a[^>]*id="(fileTable:\d+:[\w]+)"[^>]*>([^<]+\.zip)<\/a><\/td><td[^>]*>(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(html);
  const vs = /name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/.exec(html)?.[1];
  if (!m || !vs) return null;
  const year = m[5].length === 2 ? 2000 + Number(m[5]) : Number(m[5]);
  return { link: m[1], name: m[2], date: `${year}-${m[3].padStart(2, '0')}-${m[4].padStart(2, '0')}`, viewState: vs };
}

/** Cookies of a response as a Cookie header, added to `jar`. */
function keepCookies(r, jar) {
  for (const c of r.headers.getSetCookie?.() ?? []) {
    const [kv] = c.split(';');
    const [k] = kv.split('=');
    jar.set(k.trim(), kv.trim());
  }
  return [...jar.values()].join('; ');
}

/** Downloads the dump through the share page's form (GoAnywhere: post the file link, then GET /link/godrivedownload). */
async function downloadDump(listing, file, jar, log) {
  const body = new URLSearchParams({ fileList_SUBMIT: '1', 'javax.faces.ViewState': listing.viewState, [listing.link]: listing.link });
  const post = await fetch(`${MFT}/webclient/godrive/PublicGoDrive.xhtml`, { method: 'POST', body, redirect: 'manual', headers: { 'User-Agent': UA, Cookie: [...jar.values()].join('; '), 'Content-Type': 'application/x-www-form-urlencoded' } }); // no retry: it opens a one-time link
  const cookie = keepCookies(post, jar);
  const r = await fetch(`${MFT}/link/godrivedownload`, { headers: { 'User-Agent': UA, Cookie: cookie } }); // no retry: a one-time link
  if (!r.ok || !/zip|force-download|octet/.test(r.headers.get('content-type') ?? '')) throw new Error(`RRC download: HTTP ${r.status} ${r.headers.get('content-type')} – share page changed?`);
  log?.(`downloading ${listing.name} (${Math.round(Number(r.headers.get('content-length')) / 1e9 * 10) / 10} GB, ${listing.date})`);
  await mkdir(path.dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(/** @type {any} */ (r.body)), createWriteStream(file));
}

/** Streams one table of the zip through `unzip -p` (the tables are larger than a Node buffer). */
function zipLines(zip, entry) {
  const p = spawn('unzip', ['-p', zip, entry], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => (err += d));
  const done = new Promise((resolve, reject) => {
    p.on('error', (e) => reject(new Error(`unzip: ${e.message} – is unzip installed?`)));
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`unzip exited ${code}: ${err.trim()}`))));
  });
  return { lines: readline.createInterface({ input: p.stdout, crlfDelay: Infinity }), done };
}

/**
 * The lease production summed per field, operator and month (aggregateLeases), for the dump currently on the share:
 * from the cache when it holds that dump's sum, else downloaded and summed (a few minutes).
 */
export async function rrcProduction({ log = null } = {}) {
  const jar = new Map();
  let page;
  try {
    page = await fetchRetry(SHARE, { headers: { 'User-Agent': UA } });
    if (!page.ok) throw new Error(`${SHARE}: HTTP ${page.status}`);
  } catch (e) {
    // the RRC's file server refuses some networks (GitHub's runners): use the newest sum in the cache, which
    // `node scripts/r2.mjs pull` fills from inputs/rrc/ in the data bucket
    const last = existsSync(CACHE) ? (await readdir(CACHE)).filter((f) => /^pdq-.*\.json\.gz$/.test(f)).sort().at(-1) : null;
    if (!last) throw new Error(`${e.message}${e.cause ? ` (${[e.cause.code, e.cause.message].filter(Boolean).join(' ')})` : ''} – no summed dump in .cache/rrc either: upload one (.cache/rrc/pdq-<date>.json.gz from a build that could reach the RRC) to inputs/rrc/ in the data bucket`, { cause: e.cause });
    log?.(`RRC share not read (${e.message}${e.cause?.code ? ` ${e.cause.code}` : ''}) – using the summed dump ${last}`);
    return { ...JSON.parse(gunzipSync(await readFile(path.join(CACHE, last))).toString()), dump: last.slice(4, 14) };
  }
  keepCookies(page, jar);
  const listing = shareListing(await page.text());
  if (!listing) throw new Error(`${SHARE}: no zip listed – share page changed?`);
  const cached = path.join(CACHE, `pdq-${listing.date}.json.gz`);
  if (existsSync(cached)) return { ...JSON.parse(gunzipSync(await readFile(cached)).toString()), dump: listing.date };

  const zip = path.join(CACHE, listing.name);
  try {
    await downloadDump(listing, zip, jar, log);
    log?.('summing OG_LEASE_CYCLE_DATA_TABLE per field, operator and month (a few minutes)');
    const { lines, done } = zipLines(zip, 'OG_LEASE_CYCLE_DATA_TABLE.dsv');
    const agg = await aggregateLeases(lines);
    await done;
    for (const f of await readdir(CACHE)) if (/^pdq-.*\.json\.gz$/.test(f)) await rm(path.join(CACHE, f));
    await writeFile(cached, gzipSync(JSON.stringify(agg)));
    return { ...agg, dump: listing.date };
  } finally {
    await rm(zip, { force: true });
  }
}

// ---- into GEM's Texas units ---------------------------------------------------------------

/** The newest month whose statewide o.e. is at least 90 % of the median of the six months before it. */
export function lastCompleteMonth(agg) {
  const tot = new Map();
  for (const rows of Object.values(agg.pairs)) for (const [i, oil, gas, cond, csgd] of rows) tot.set(i, (tot.get(i) ?? 0) + (oil + cond) / BBL_PER_SM3 + ((gas + csgd) * M3_PER_MCF) / 1000);
  const idx = [...tot.keys()].sort((a, b) => a - b);
  for (let k = idx.length - 1; k >= 6; k--) {
    const prev = idx.slice(k - 6, k).map((i) => tot.get(i)).sort((a, b) => a - b);
    if (tot.get(idx[k]) >= 0.9 * ((prev[2] + prev[3]) / 2)) return idx[k];
  }
  return idx.at(-1) ?? null;
}

/** Field-operator pairs' monthly rows → monthly production in MSm³ / GSm³ (calendar months, `from` the dump's first year), up to `end`. */
export function monthlyOf(rowsList, from, end) {
  const by = new Map();
  for (const rows of rowsList) for (const [i, oil, gas, cond, csgd] of rows) {
    if (i > end) continue;
    const v = by.get(i) ?? [0, 0, 0, 0];
    v[0] += oil; v[1] += gas; v[2] += cond; v[3] += csgd;
    by.set(i, v);
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([i, [oil, gas, cond, csgd]]) => {
    const o = oil / BBL_PER_SM3 / 1e6, c = cond / BBL_PER_SM3 / 1e6, g = ((gas + csgd) * M3_PER_MCF) / 1e9;
    return { y: from + Math.floor(i / 12), m: (i % 12) + 1, oil: round(o, 6), gas: round(g, 6), ngl: 0, cond: round(c, 6), oe: round(o + c + g, 6), water: null };
  });
}

/**
 * What the RRC's leases do to GEM's Texas units (`units`: GEM feature properties, compared by identity):
 *   reported  unit → { monthly, oil12 (oil + condensate), gas12, last12, to, operator, fields, mode } – operator units get their
 *             field's leases of that operator (each field-operator pair goes to one unit only: the one whose operator name
 *             matches best), the PLAYS projects their play's
 *   unmatched GEM units that name no RRC field or operator
 *   left      production of the pairs no unit covers, as { oil12, gas12 } (MSm³, GSm³)
 *   to        the newest complete month ("2026-08")
 */
export function rrcFields(agg, units) {
  const end = lastCompleteMonth(agg);
  const from = agg.from;
  const fieldsByKey = new Map();
  for (const [no, name] of Object.entries(agg.fields)) fieldsByKey.set(fieldKey(name), [...(fieldsByKey.get(fieldKey(name)) ?? []), no]);
  const pairsOfField = new Map();
  for (const [k, rows] of Object.entries(agg.pairs)) {
    const [f, o] = k.split('|');
    pairsOfField.set(f, [...(pairsOfField.get(f) ?? []), { key: k, op: o, rows }]);
  }

  // operator units: each pair to the unit whose operator key matches it best (equal beats prefix)
  const claims = new Map(); // pair key → { unit, score }
  const unmatched = [];
  const assets = units.map((u) => [u, gemAsset(u.PipelineName)]).filter(([, a]) => a);
  for (const [u, a] of assets) {
    const fnos = fieldsByKey.get(fieldKey(a.field));
    if (!fnos) { unmatched.push({ unit: u, why: 'no RRC field' }); continue; }
    const wants = [operatorKey(a.operator), operatorKey(u.Operator)].filter(Boolean);
    let any = false;
    for (const p of fnos.flatMap((f) => pairsOfField.get(f) ?? [])) {
      const have = operatorKey(agg.operators[p.op]);
      if (!have) continue;
      const score = wants.some((w) => w === have) ? 2 : wants.some((w) => have.startsWith(`${w} `) || w.startsWith(`${have} `)) ? 1 : 0;
      if (!score) continue;
      any = true;
      const prev = claims.get(p.key);
      if (!prev || score > prev.score) claims.set(p.key, { unit: u, score, pair: p });
    }
    if (!any) unmatched.push({ unit: u, why: 'no RRC operator' });
  }
  const byUnit = new Map();
  for (const { unit, pair } of claims.values()) byUnit.set(unit, [...(byUnit.get(unit) ?? []), pair]);
  for (const [u] of assets) if (!byUnit.has(u) && !unmatched.some((x) => x.unit === u)) byUnit.set(u, []); // its pairs went to a better match

  // play projects
  const projects = [];
  for (const play of PLAYS) {
    const u = units.find((x) => play.project.test(text(x.PipelineName)));
    if (!u) continue;
    const pairs = Object.entries(agg.fields).filter(([, name]) => play.fields.test(name)).flatMap(([no]) => pairsOfField.get(no) ?? []);
    byUnit.set(u, play.mode === 'all' ? pairs : pairs.filter((p) => !claims.has(p.key)));
    projects.push([u, play.mode]);
  }

  const reported = new Map();
  const counted = new Set();
  for (const [u, pairs] of byUnit) {
    const mode = projects.find(([x]) => x === u)?.[1] ?? 'unit';
    // a project of mode 'all' holds pairs its operator units hold too – they are its parts, counted once (basins.mjs)
    if (mode !== 'all') for (const p of pairs) counted.add(p.key);
    const monthly = monthlyOf(pairs.map((p) => p.rows), from, end);
    const recent = monthly.filter((x) => mi(x.y, x.m) > mi(from, 1) + end - 12);
    const s = (k) => round(recent.reduce((t, x) => t + x[k], 0), 6);
    // the unit's operator: the one with the most production over the last 12 months
    const opOe = new Map();
    for (const p of pairs) opOe.set(p.op, (opOe.get(p.op) ?? 0) + p.rows.filter(([i]) => i > end - 12 && i <= end).reduce((t, r) => t + r[1] + r[3] + (r[2] + r[4]) / 6, 0));
    const top = [...opOe].sort((a, b) => b[1] - a[1])[0];
    reported.set(u, {
      monthly,
      oil12: round(s('oil') + s('cond'), 6),
      gas12: s('gas'),
      last12: s('oe'),
      to: ym(mi(from, 1) + end),
      operator: top && top[1] > 0 ? agg.operators[top[0]] : null,
      operators: opOe.size,
      fields: [...new Set(pairs.map((p) => agg.fields[p.key.split('|')[0]]))],
      mode,
    });
  }
  for (const p of projects) if (p[1] === 'all') for (const pair of byUnit.get(p[0])) counted.add(pair.key);

  const left = { oil12: 0, gas12: 0 };
  for (const [k, rows] of Object.entries(agg.pairs)) {
    if (counted.has(k)) continue;
    for (const [i, oil, gas, cond, csgd] of rows) if (i > end - 12 && i <= end) {
      left.oil12 += (oil + cond) / BBL_PER_SM3 / 1e6;
      left.gas12 += ((gas + csgd) * M3_PER_MCF) / 1e9;
    }
  }
  return { reported, unmatched, left: { oil12: round(left.oil12, 3), gas12: round(left.gas12, 3) }, to: ym(mi(from, 1) + end), dump: agg.dump ?? null };
}
