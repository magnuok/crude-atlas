/**
 * Checks of the built data as a whole (scripts/check-data.mjs runs them before a data version is published):
 * production per country and for the world against an independent reference (EIA, countries.json), and
 * look-alike producing fields that may be the same production listed twice. Known deviations are accepted in
 * scripts/data-check-baseline.json, each with its reason, so a check fails only on something new.
 *
 * Findings: { level: 'error' | 'review' | 'warning' | 'known', code, country?, text }.
 */
import { distinctive, groupOf } from '../shared/companyGroups.ts';
import { OLDER_YEARS } from './basins.mjs';
import { IDLE_REVIEWED } from './idleFields.mjs';
import { overlapOf } from './overlaps.mjs';
import { iso3Of } from '../shared/iso3166.mjs';

const SM3_TO_BBL = 6.2898;
/** 1 barrel of oil equivalent ≈ 5.8 MMBtu = 1.6994 MWh */
const MWH_PER_BOE = 1.6994;

/** MSm³ o.e. a year → million barrels of oil equivalent a day */
export const mboed = (msm3) => (msm3 * SM3_TO_BBL) / 365;
/** TWh a year → million barrels of oil equivalent a day */
export const twhToMboed = (twh) => (twh * 1e6) / MWH_PER_BOE / 365 / 1e6;
const fmt = (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(2));

/** Producing fields per country (ISO3): {code (as the data names it), fields, mboed}. */
export function countryTotals(rows) {
  const out = new Map();
  for (const r of rows) {
    const oe = Number(r.oe12) || 0;
    if (oe <= 0 || !r.country) continue;
    const key = iso3Of(r.country) ?? r.country;
    const t = out.get(key) ?? { code: r.country, fields: 0, mboed: 0 };
    t.fields++;
    t.mboed += mboed(oe);
    out.set(key, t);
  }
  return out;
}

/** The reference (EIA countries.json rows): ISO3 → {name, mboed, years}. */
export function referenceTotals(countries) {
  const out = new Map();
  for (const c of countries) {
    const twh = (Number(c.oilProductionTwh) || 0) + (Number(c.gasProductionTwh) || 0);
    out.set(c.code, { name: c.name, mboed: twhToMboed(twh), years: [c.oilProductionYear, c.gasProductionYear].filter(Boolean).join('/') });
  }
  return out;
}

/** Every country producing at least `minMboed` (in the data or the reference) against the reference. */
export function checkCountries(ours, ref, baseline) {
  const { tolerance: [lo, hi], minMboed, countries: accepted = {}, missing = {} } = baseline;
  const out = [];
  const keys = new Set([...ref.keys(), ...ours.keys()]);
  for (const key of [...keys].sort()) {
    const o = ours.get(key), r = ref.get(key);
    const have = o?.mboed ?? 0, want = r?.mboed ?? 0;
    if (Math.max(have, want) < minMboed) continue;
    const name = r?.name ?? o?.code ?? key;
    if (!o) {
      out.push(missing[key]
        ? { level: 'known', code: 'country-missing', country: key, text: `${name}: no producing fields (reference ${fmt(want)} Mboe/d) – ${missing[key]}` }
        : { level: 'error', code: 'country-missing', country: key, text: `${name}: no producing fields in the data, the reference has ${fmt(want)} Mboe/d` });
      continue;
    }
    if (!r || want === 0) {
      const why = baseline.noReference?.[key];
      out.push(why
        ? { level: 'known', code: 'no-reference', country: key, text: `${name}: ${fmt(have)} Mboe/d in the data, none in the reference – ${why}` }
        : { level: 'warning', code: 'no-reference', country: key, text: `${name}: ${fmt(have)} Mboe/d in the data, none in the reference` });
      continue;
    }
    const ratio = have / want;
    const line = `${name}: ${fmt(have)} Mboe/d against ${fmt(want)} (${r.years}) – ${ratio.toFixed(2)}×`;
    const known = accepted[key];
    if (ratio >= lo && ratio <= hi) {
      if (known) out.push({ level: 'warning', code: 'baseline-stale', country: key, text: `${line}, now within tolerance: remove it from the baseline` });
      continue;
    }
    if (known && ratio >= known.min && ratio <= known.max) out.push({ level: 'known', code: 'country-off', country: key, ratio, text: `${line} – ${known.why}` });
    else out.push({ level: 'error', code: 'country-off', country: key, ratio, text: known ? `${line}, outside its accepted ${known.min}–${known.max}× (${known.why})` : line });
  }
  return out;
}

/** The world total against the reference's. */
export function checkWorld(have, want, tolerance) {
  const ratio = have / want;
  return Math.abs(ratio - 1) <= tolerance ? [] : [{ level: 'error', code: 'world-off', text: `World: ${fmt(have)} Mboe/d against ${fmt(want)} – ${ratio.toFixed(2)}×` }];
}

/** The panel's official world figures (countries.json `world`): present, and within what world production can be. */
export function checkOfficialWorld(world, { oilKbd = [80000, 125000], gasBcm = [3000, 5500] } = {}) {
  const oil = world?.liquids12Kbd ?? world?.liquidsKbd;
  if (!oil || !world?.gasBcm) return [{ level: 'warning', code: 'no-official', text: 'countries.json has no world oil or gas volumes from EIA: the panel shows the sum of the fields instead – check the EIA series in scripts/eiaCore.mjs' }];
  const off = [];
  if (oil < oilKbd[0] || oil > oilKbd[1]) off.push(`oil ${fmt(oil)} kb/d (expected ${oilKbd.join('–')})`);
  if (world.gasBcm < gasBcm[0] || world.gasBcm > gasBcm[1]) off.push(`gas ${fmt(world.gasBcm)} bcm (expected ${gasBcm.join('–')})`);
  return off.length ? [{ level: 'error', code: 'official-off', text: `Official world production from EIA looks wrong: ${off.join(', ')} – a changed series or unit? See scripts/eiaCore.mjs` }] : [];
}

/**
 * Refinery capacity per country (active plants with a capacity, kb/d) against `reference` (about what the
 * country has). More than the upper tolerance is an error – listed twice, closed, wrong unit –; less than the lower
 * one a warning – plants or capacities missing. `countries` accepts known ranges ({min, max, why}).
 */
export function checkRefineries(rows, { reference, tolerance = [0.5, 1.4], countries = {} }) {
  const sum = new Map();
  for (const r of rows) {
    if (r.type !== 'refinery' || r.active === false || r.active === 0 || !(Number(r.cap) > 0)) continue;
    sum.set(r.country, (sum.get(r.country) ?? 0) + Number(r.cap));
  }
  const out = [];
  for (const [code, want] of Object.entries(reference)) {
    const have = sum.get(code) ?? 0, ratio = have / want;
    const text = `Refineries in ${code}: ${Math.round(have)} kb/d of capacity against about ${want} – ${ratio.toFixed(2)}×`;
    const known = countries[code];
    if (known) {
      if (ratio >= known.min && ratio <= known.max) out.push({ level: 'known', code: 'refinery-known', text: `${text} (${known.why})` });
      else out.push({ level: ratio > tolerance[1] ? 'error' : 'warning', code: 'refinery-off', text: `${text}, outside its accepted ${known.min}–${known.max}× (${known.why})` });
    } else if (ratio > tolerance[1]) out.push({ level: 'error', code: 'refinery-off', text: `${text}: refineries listed twice, closed or in the wrong unit? Fix them in scripts/facilityFixes.mjs` });
    else if (ratio < tolerance[0]) out.push({ level: 'warning', code: 'refinery-gap', text: `${text}: refineries or capacities missing` });
  }
  return out;
}

/** Capacities no single plant has: a terminal above 3 000 kb/d (storage read as flow), a refinery above 1 500 kb/d. */
export function checkFacilityCaps(rows, { terminal = 3000, refinery = 1500 } = {}) {
  const max = { terminal, refinery };
  return rows
    .filter((r) => max[r.type] && Number(r.cap) > max[r.type])
    .map((r) => ({ level: 'error', code: 'capacity-off', text: `${r.name} (${r.id}, ${r.type}, ${r.country}): ${Math.round(Number(r.cap))} kb/d – more than any ${r.type} has; a storage volume or the wrong unit?` }));
}

/**
 * A company's equity production in a country (kboe/d) above `max` × the country's official total. Countries in
 * `known` (code → reason: their field data is an accepted deviation) give known findings.
 */
export function checkCompanyCountries(companies, official, { max = 1.1, known = new Map() } = {}) {
  const out = [];
  for (const c of companies) {
    for (const [code, have] of c.byCountry) {
      const want = official.get(code);
      if (want > 0 && have > want * max) {
        const text = `${c.name}: ${Math.round(have)} kboe/d in ${code}, more than the country’s official ${Math.round(want)} kboe/d`;
        out.push(known.has(code) ? { level: 'known', code: 'company-known', text: `${text} (${known.get(code)})` } : { level: 'warning', code: 'company-over', text: `${text} – the field estimates there are too high` });
      }
    }
  }
  return out;
}

/** Owners' shares of one field adding up to more than 100 %, and (an error) many fields whose shares add up to 1: given as 0–1. */
export function checkShares(companies, { max = 101.5, fractions = 20 } = {}) {
  const by = new Map();
  for (const c of companies) for (const f of c.fields) {
    const t = by.get(f.id) ?? { name: f.name, share: 0 };
    t.share += Number(f.share) || 0;
    by.set(f.id, t);
  }
  const ones = [...by].filter(([, t]) => t.share > 0.99 && t.share < 1.01);
  const wrong = ones.length >= fractions ? [{ level: 'error', code: 'shares-fraction', text: `${ones.length} fields whose owners’ shares add up to 1 % (${ones.slice(0, 3).map(([id]) => id).join(', ')} …): given as 0–1 instead of percent` }] : [];
  return wrong.concat([...by].filter(([, t]) => t.share > max).map(([id, t]) => ({ level: 'warning', code: 'shares-over', text: `${t.name} (${id}): its owners’ shares add up to ${Math.round(t.share)} %` })));
}

/**
 * Recent estimates left out because the source does not list the field as operating (idleFields.mjs), from `minKboed` on and
 * looked up by nobody yet: a field may be marked wrongly, or be back. Not the US, which GEM lists per operator: an idle entry
 * there is an operator that has left, and the wells stand in the next one's. `fields`: {partOf} and {id, name, rawStatus, idleOe, idleYear}.
 */
export function checkIdle(fields, thisYear = new Date().getUTCFullYear(), { minKboed = 5, years = 3 } = {}) {
  return fields.filter((f) => f.idleOe && !f.partOf && !f.id.startsWith('us-') && mboed(f.idleOe) * 1000 >= minKboed && thisYear - f.idleYear <= years && !(f.id in IDLE_REVIEWED))
    .map((f) => ({ level: 'warning', code: 'idle-field', text: `${f.name} (${f.id}) is ${f.rawStatus} at the source, so its estimate of ${Math.round(mboed(f.idleOe) * 1000)} kboe/d (${f.idleYear}) is left out: does it produce? Add it to PRODUCES or IDLE_REVIEWED in scripts/idleFields.mjs` }));
}

const kboedOf = (c) => Math.max(mboed(c.equity12 ?? 0), mboed(c.operated12 ?? 0)) * 1000;

/**
 * Companies (the groups of shared/companyGroups.ts) that may be one: an operator without a share of its own whose
 * fields belong to one company (`owned` % of their production or more), and two names that begin with the same
 * telling word. `operators`: field id → operator. `apart`: { id: why } looked at and left as they are.
 */
export function splitCompanies(companies, operators, { apart = {}, operatorKboed = 20, nameKboed = 5, owned = 95 } = {}) {
  const groups = new Map();
  const fields = new Map();
  for (const c of companies) {
    const g = groupOf(c.name);
    if (!g.id) continue;
    const t = groups.get(g.id) ?? { ...g, equity12: 0, operated12: 0 };
    t.equity12 += c.equity12 ?? 0;
    t.operated12 += c.operated12 ?? 0;
    groups.set(g.id, t);
    for (const f of c.fields ?? []) {
      const x = fields.get(f.id) ?? { oe12: f.oe12, owners: [] };
      x.owners.push([g.id, Number(f.share) || 0]);
      fields.set(f.id, x);
    }
  }
  const text = (g) => `${g.name} (${g.id}, ${Math.round(kboedOf(g))} kboe/d)`;
  const finding = (t) => ({ level: 'warning', code: 'company-split', text: `${t} – add to NAMED in shared/companyGroups.ts, or to “apart” in scripts/data-check-baseline.json` });
  const operated = new Map();
  for (const [id, name] of operators) {
    const op = name && groups.get(groupOf(name).id);
    const f = fields.get(id);
    if (!op || !f || op.equity12 > 0 || op.id in apart) continue;
    const t = operated.get(op.id) ?? { oe: 0, by: new Map() };
    t.oe += f.oe12;
    for (const [o, share] of f.owners) t.by.set(o, (t.by.get(o) ?? 0) + (f.oe12 * share) / 100);
    operated.set(op.id, t);
  }
  const out = [];
  const units = new Set();
  for (const [id, t] of [...operated].sort((a, b) => b[1].oe - a[1].oe)) {
    const [owner, oe] = [...t.by].sort((a, b) => b[1] - a[1])[0] ?? [];
    const share = Math.round((100 * (oe ?? 0)) / t.oe);
    if (!(share >= owned) || kboedOf(groups.get(id)) < operatorKboed) continue;
    units.add(id);
    out.push(finding(`${text(groups.get(id))} owns nothing, and ${share} % of what it operates belongs to ${text(groups.get(owner))}`));
  }
  const byWord = new Map();
  for (const g of [...groups.values()].sort((a, b) => kboedOf(b) - kboedOf(a))) {
    const word = g.name.toLowerCase().replace(/^pt /, '').split(/[\s,(]+/)[0];
    if (kboedOf(g) < nameKboed || g.id in apart || units.has(g.id) || word.length < 3 || !distinctive(word)) continue;
    const first = byWord.get(word);
    if (first) out.push(finding(`${text(first)} and ${text(g)} share a name`));
    else byWord.set(word, g);
  }
  return out;
}

/**
 * Fields that stand in the totals for parts producing far more than they do (`times`, and `minKboed` more): then a rule
 * took one of the parts for the whole. Left aside: pairs in overlaps.mjs (looked at) and parts whose estimate is years older
 * than the field's (left out for that). `fields`: {id, name, oe12, prodYear, partOf}.
 */
export function checkParts(fields, { times = 2, minKboed = 30 } = {}) {
  const kboed = (oe) => mboed(oe) * 1000;
  const parts = new Map();
  for (const f of fields) if (f.partOf && f.oe12 > 0 && !overlapOf(f.id)) parts.set(f.partOf, [...(parts.get(f.partOf) ?? []), f]);
  return fields.filter((f) => parts.has(f.id)).flatMap((f) => {
    const own = kboed(f.oe12 ?? 0), of = parts.get(f.id).filter((x) => !(f.prodYear - x.prodYear >= OLDER_YEARS)), sum = kboed(of.reduce((s, x) => s + x.oe12, 0));
    if (sum < times * own || sum - own < minKboed) return [];
    return [{ level: 'warning', code: 'parts-over', text: `${f.name} (${f.id}, ${Math.round(own)} kboe/d) stands in the totals for ${of.length} parts with ${Math.round(sum)} kboe/d: is it the whole field? The rules are in scripts/basins.mjs and scripts/overlaps.mjs` }];
  });
}

/** Fields that are not what the app says of their region's figures (`kind`: placeCore dataBasis): a source came or went. */
export function checkBasis(region, fields, kind) {
  const producing = fields.filter((f) => Number(f.oe12) > 0);
  const odd = kind === 'reported' ? producing.filter((f) => f.prodBasis) : kind === 'estimates' ? producing.filter((f) => !f.prodBasis) : [];
  if (!odd.length) return [];
  return [{ level: 'warning', code: 'basis', text: `${region}: ${odd.length} of ${producing.length} producing fields ${kind === 'reported' ? 'have an estimate' : 'have reported production'}, but the app calls the region “${kind}”: change REPORTED_REGIONS or MIXED_REGIONS in shared/placeCore.ts` }];
}

const WORDS = /\b(oil and gas|gas and condensate|oil|gas|condensate|asset|field|fields|project|concession|complex|development|area|block|unit|lng)\b/g;
const normName = (n) => String(n ?? '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(WORDS, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const km = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111;
const contains = (x, y) => new RegExp(`\\b${y.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(x);

/**
 * Producing fields in one country whose names are the same or one inside the other (once words like "field",
 * "project", "asset" are left out), within `maxKm` of each other: possibly one production listed twice.
 * `reviewed`: pairs of ids looked at and found to be different fields. `registers`: regions whose fields come from
 * an authority's own field register (Sodir, ANP …) – two of its fields are different fields by definition.
 * Sorted by the smaller one's production.
 */
export function duplicateCandidates(rows, { reviewed = [], registers = [], maxKm = 60, minKboed = 20 } = {}) {
  const register = new Set(registers);
  const ok = new Set(reviewed.map(([a, b]) => [a, b].sort().join('|')));
  const byCountry = new Map();
  for (const r of rows) {
    if (!(Number(r.oe12) > 0) || mboed(r.oe12) * 1000 < minKboed) continue;
    const n = normName(r.name);
    if (n.length < 4) continue;
    if (!byCountry.has(r.country)) byCountry.set(r.country, []);
    byCountry.get(r.country).push({ r, n });
  }
  const out = [];
  for (const list of byCountry.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [x, y] = [list[i], list[j]];
        if (!(x.n === y.n || contains(x.n, y.n) || contains(y.n, x.n)) || km(x.r, y.r) > maxKm) continue;
        if (ok.has([x.r.id, y.r.id].sort().join('|')) || (register.has(x.r.region) && register.has(y.r.region))) continue;
        out.push({ a: x.r, b: y.r, kboed: Math.min(mboed(x.r.oe12), mboed(y.r.oe12)) * 1000, km: km(x.r, y.r) });
      }
    }
  }
  return out.sort((p, q) => q.kboed - p.kboed);
}

/** Unreviewed candidates: an error from `errorKboed` (the smaller one's production), else a warning. */
export function checkDuplicates(candidates, { errorKboed }) {
  return candidates.map((c) => ({
    level: c.kboed >= errorKboed ? 'error' : 'warning',
    code: 'duplicate-candidate',
    country: c.a.country,
    text: `${c.a.name} (${c.a.id}, ${Math.round(mboed(c.a.oe12) * 1000)} kboe/d) and ${c.b.name} (${c.b.id}, ${Math.round(mboed(c.b.oe12) * 1000)} kboe/d), ${Math.round(c.km)} km apart: the same production twice? Add the pair to scripts/overlaps.mjs, or to "distinct" in the baseline when they are different fields`,
  }));
}

/** GEM's units made of several fields: a project, a complex, a licence block … (the words in brackets are the place). */
const WHOLE = /\b(projects?|complex|block|concession|permit)\b/i;
const isWhole = (r) => WHOLE.test(String(r.fullName ?? '').replace(/\(.*?\)/g, ' '));
const shareProduct = (a, b) => !('oil12' in a && 'oil12' in b) || (a.oil12 > 0 && b.oil12 > 0) || (a.gas12 > 0 && b.gas12 > 0);

/**
 * Producing fields that may be counted inside a project, complex or block GEM lists with a production of its own –
 * under any name: the same operator and country, a product in common, within `maxKm`. GEM's feeds do not say which
 * fields a project consists of, its wiki does. `separate`: { id of the project: { why, fields: [ids] } }, looked at
 * and found not to be in its figure; `reviewed`: the pairs of duplicateCandidates; `allocated`: countries whose official
 * total is spread over the fields, projects included – their sum is right by construction. Rows need fullName, operator, oil12 and gas12 besides the browse columns.
 * Sorted by the smaller one's production; of two projects the larger is the whole.
 */
export function wholeCandidates(rows, { separate = {}, reviewed = [], allocated = [], maxKm = 120, minKboed = 20 } = {}) {
  const seen = [...reviewed, ...Object.entries(separate).flatMap(([id, s]) => s.fields.map((f) => [id, f]))];
  const ok = new Set(seen.map((pair) => [...pair].sort().join('|')));
  const big = rows.filter((r) => r.operator && !allocated.includes(r.country) && mboed(Number(r.oe12) || 0) * 1000 >= minKboed);
  const out = [];
  for (const whole of big.filter(isWhole)) {
    for (const part of big) {
      if (part.id === whole.id || part.operator !== whole.operator || part.country !== whole.country) continue;
      if (isWhole(part) && (Number(part.oe12) > Number(whole.oe12) || (Number(part.oe12) === Number(whole.oe12) && part.id < whole.id))) continue;
      if (!shareProduct(whole, part) || km(whole, part) > maxKm || ok.has([whole.id, part.id].sort().join('|'))) continue;
      out.push({ whole, part, kboed: Math.min(mboed(whole.oe12), mboed(part.oe12)) * 1000, km: km(whole, part) });
    }
  }
  return out.sort((p, q) => q.kboed - p.kboed);
}

/**
 * Unreviewed fields near a project. Most turn out to be fields of their own, so they never stop the publish: from
 * `reviewKboed` the new version goes out and the refresh then ends red asking for a review; below it, a warning.
 */
export function checkWholes(candidates, { reviewKboed }) {
  return candidates.map(({ whole: w, part: p, kboed, km: d }) => ({
    level: kboed >= reviewKboed ? 'review' : 'warning',
    code: 'whole-candidate',
    country: w.country,
    text: `${p.name} (${p.id}, ${Math.round(mboed(p.oe12) * 1000)} kboe/d) lies ${Math.round(d)} km from ${w.name} (${w.id}, ${Math.round(mboed(w.oe12) * 1000)} kboe/d), a project of the same operator (${w.operator}): is it in the project's figure? If so add it to scripts/overlaps.mjs, else to "separate" in the baseline`,
  }));
}

export const errorsIn = (findings) => findings.filter((f) => f.level === 'error').length;

const HEAD = { error: 'Errors – the data version is not published', review: 'To review – published, but the refresh ends red until someone has looked', warning: 'Warnings', known: 'Known deviations (scripts/data-check-baseline.json)' };

/** Markdown for the workflow summary: the totals, then errors, reviews, warnings and the known deviations. */
export function report(findings, totals) {
  const lines = ['## Data check', '', ...Object.values(totals).map((t) => `- ${t}`), ''];
  for (const level of ['error', 'review', 'warning', 'known']) {
    const f = findings.filter((x) => x.level === level);
    if (!f.length) continue;
    lines.push(`### ${HEAD[level]} (${f.length})`, '', ...f.map((x) => `- ${x.text}`), '');
  }
  if (!errorsIn(findings)) lines.push('No errors.');
  return lines.join('\n');
}

/**
 * Problems with a source's new snapshot against its previous one that most likely mean the upstream source changed
 * or the download was incomplete: far fewer features, an older production cutoff, or total production (MSm³ o.e.
 * a year, `production`) outside `productionRange` × the previous. scripts/build.mjs then keeps the previous snapshot.
 */
export function snapshotProblems(prev, next, { minCountRatio = 0.7, productionRange = [0.6, 1.6] } = {}) {
  const problems = [];
  for (const [k, v] of Object.entries(prev.counts ?? {})) {
    const n = next.counts?.[k] ?? 0;
    if (v >= 20 && n < v * minCountRatio) problems.push(`${k} fell from ${v} to ${n}`);
  }
  if (prev.productionCutoff && next.productionCutoff && next.productionCutoff < prev.productionCutoff) {
    problems.push(`production cutoff went back from ${prev.productionCutoff} to ${next.productionCutoff}`);
  }
  if (prev.production > 1 && next.production != null) {
    const r = next.production / prev.production;
    if (r < productionRange[0]) problems.push(`production fell from ${prev.production} to ${next.production} MSm³ o.e./y`);
    if (r > productionRange[1]) problems.push(`production rose from ${prev.production} to ${next.production} MSm³ o.e./y`);
  }
  return problems;
}

/**
 * One line per source whose last build failed or was rejected (`lastError` goes when a build succeeds), and per
 * part of a source that could not be updated (`problems`, e.g. one country of the CO₂ storage), for the refresh's report.
 */
export function failedSources(manifest) {
  return Object.entries(manifest.sources ?? {}).flatMap(([id, s]) => [
    ...(s.lastError ? [`${id}: ${s.lastError.message.replace(/\s+/g, ' ')} (${s.fetchedAt ? `keeps its data from ${s.fetchedAt.slice(0, 10)}` : 'has no data'})`] : []),
    ...(s.problems ?? []).map((p) => `${id}: ${p}`),
  ]);
}
