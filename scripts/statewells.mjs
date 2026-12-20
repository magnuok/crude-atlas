/**
 * Production per well reported to a US state regulator, put into GEM's units for that state (scripts/fetch-gem.mjs,
 * region "us"). Used for North Dakota (scripts/ndic.mjs) and New Mexico (scripts/gotech.mjs); Texas has its own
 * lease-based matching (scripts/rrc.mjs).
 *
 * GEM's units there are a field (North Dakota) or a formation (New Mexico, "Bone Spring", "Wolfcamp, South") split by
 * operator: "Alexander - Grayson Mill Operating, Llc Oil and Gas Asset (North Dakota, United States)". The wells are
 * summed per field and operator; each field-operator pair goes to the unit of that field whose operator matches it
 * (the operator in the unit's name before GEM's current operator, exact before prefix, as in rrc.mjs). Then:
 *   - a unit whose field the regulator reports but whose operator reports nothing there gets no production – the
 *     field's wells are all counted elsewhere (operators change: Grayson Mill's wells are Devon's now), so GEM's
 *     estimate would count them twice;
 *   - a unit whose field the regulator does not know keeps GEM's estimate;
 *   - the pairs no unit takes become points of their own per field or pool (`group`), at the middle of their wells,
 *     when they produce at least `minBoed`; the rest is left out and logged.
 */
import { round } from './lib.mjs';
import { operatorKey } from './rrc.mjs';

export const BBL_PER_SM3 = 6.2898;
const M3_PER_MCF = 28.3168;
const BOE_PER_MCF = 1 / 6;

export const mi = (y, m) => y * 12 + m - 1;
export const ym = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

const ASSET = /^(.*?) - (.*?) (?:Oil and Gas|Oil|Gas) Asset \(([^,()]+), United States\)$/;
/** A GEM operator unit in a US state → { field, operator, state }, else null. */
export function stateAsset(pipelineName) {
  const m = ASSET.exec(String(pipelineName ?? '').trim());
  return m ? { field: m[1], operator: m[2], state: m[3] } : null;
}

/** The newest month whose total (boe) is at least 90 % of the median of the six months before it (late reports). */
export function lastCompleteMonth(totals) {
  const idx = [...totals.keys()].filter((i) => totals.get(i) > 0).sort((a, b) => a - b);
  for (let k = idx.length - 1; k >= 6; k--) {
    const prev = idx.slice(k - 6, k).map((i) => totals.get(i)).sort((a, b) => a - b);
    if (totals.get(idx[k]) >= 0.9 * ((prev[2] + prev[3]) / 2)) return idx[k];
  }
  return idx.at(-1) ?? null;
}

/** [[i, oil bbl, gas mcf]] summed over wells → monthly rows in MSm³ / GSm³ up to `end`. */
function monthlyOf(wells, end) {
  const by = new Map();
  for (const w of wells) for (const [i, oil, gas] of w.prod) {
    if (i > end) continue;
    const v = by.get(i) ?? [0, 0];
    v[0] += oil; v[1] += gas;
    by.set(i, v);
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([i, [oil, gas]]) => {
    const o = oil / BBL_PER_SM3 / 1e6, g = (gas * M3_PER_MCF) / 1e9;
    return { y: Math.floor(i / 12), m: (i % 12) + 1, oil: round(o, 6), gas: round(g, 6), ngl: 0, cond: 0, oe: round(o + g, 6), water: null };
  });
}
/** A well's boe over the 12 months to `end`. */
const boe12 = (w, end) => w.prod.reduce((t, [i, oil, gas]) => (i > end - 12 && i <= end ? t + oil + gas * BOE_PER_MCF : t), 0);

/** Wells → { monthly, oil12, gas12, last12, to, operator, operators: [{ company, share }], wells }. */
function report(wells, end) {
  const monthly = monthlyOf(wells, end);
  const recent = monthly.filter((x) => mi(x.y, x.m) > end - 12);
  const s = (k) => round(recent.reduce((t, x) => t + x[k], 0), 6);
  // one operator under several spellings ("… WILLISTON, L.L.C" and "… WILLISTON, L.L.C.") is one: its most used name
  const ops = new Map(); // operator key → { names: Map name → boe, boe }
  for (const w of wells) {
    const k = operatorKey(w.operator) || w.operator, v = boe12(w, end);
    if (!ops.has(k)) ops.set(k, { names: new Map(), boe: 0 });
    const o = ops.get(k);
    o.boe += v;
    o.names.set(w.operator, (o.names.get(w.operator) ?? 0) + v);
  }
  const total = [...ops.values()].reduce((t, o) => t + o.boe, 0);
  const operators = [...ops.values()].filter((o) => o.boe > 0).sort((a, b) => b.boe - a.boe)
    .map((o) => ({ company: [...o.names].sort((a, b) => b[1] - a[1])[0][0], share: round(o.boe / total, 4) }));
  return { monthly, oil12: s('oil'), gas12: s('gas'), last12: s('oe'), to: ym(end), operator: operators[0]?.company ?? null, operators, wells: wells.filter((w) => boe12(w, end) > 0).length };
}

/**
 * `wells`: [{ field, group, operator, point: [lon, lat] | null, prod: [[month index (y·12 + m − 1), oil bbl, gas mcf]] }]
 * `units`: GEM feature properties of the state's units (compared by identity)
 * `fieldKey`: a field name (the regulator's or GEM's) → comparable key
 * Returns
 *   reported  unit → report(): the unit's wells, or none (`idle`: its field's wells are all counted elsewhere)
 *   unmatched GEM units whose field the regulator does not report – they keep GEM's estimate
 *   groups    [{ group, field, hasUnits, point, ...report() }] – the wells no unit takes, per group, ≥ minBoed
 *   left      { oil12, gas12, groups } – the smaller groups, left out
 *   total     { oil12, gas12 } – all the state's wells
 *   to        the newest complete month ("2026-10")
 */
export function wellFields(wells, units, { fieldKey, minBoed = 100 }) {
  const totals = new Map();
  for (const w of wells) for (const [i, oil, gas] of w.prod) totals.set(i, (totals.get(i) ?? 0) + oil + gas * BOE_PER_MCF);
  const end = lastCompleteMonth(totals);
  if (end == null) throw new Error('no production');

  const pairs = new Map(); // field key|operator key → { fk, ok, wells }
  for (const w of wells) {
    const fk = fieldKey(w.field), ok = operatorKey(w.operator);
    const k = `${fk}|${ok}`;
    if (!pairs.has(k)) pairs.set(k, { fk, ok, wells: [] });
    pairs.get(k).wells.push(w);
  }
  const knownFields = new Set([...pairs.values()].map((p) => p.fk));

  const assets = units.map((u) => [u, stateAsset(u.PipelineName)]).filter(([, a]) => a);
  const unitsOfField = new Map();
  for (const [u, a] of assets) {
    const fk = fieldKey(a.field);
    if (!unitsOfField.has(fk)) unitsOfField.set(fk, []);
    unitsOfField.get(fk).push({ u, named: operatorKey(a.operator), wants: [operatorKey(a.operator), operatorKey(u.Operator)].filter(Boolean) });
  }

  const byUnit = new Map();
  const rest = [];
  for (const p of pairs.values()) {
    let best = null;
    for (const c of unitsOfField.get(p.fk) ?? []) {
      // the operator in the unit's name before GEM's current operator (two units can share one: Cimarex's and Coterra's)
      const score = c.named === p.ok ? 3 : c.wants.some((w) => w === p.ok) ? 2 : p.ok && c.wants.some((w) => p.ok.startsWith(`${w} `) || w.startsWith(`${p.ok} `)) ? 1 : 0;
      if (score && (!best || score > best.score)) best = { u: c.u, score };
    }
    if (best) {
      if (!byUnit.has(best.u)) byUnit.set(best.u, []);
      byUnit.get(best.u).push(...p.wells);
    } else rest.push(p);
  }

  const reported = new Map();
  const unmatched = [];
  for (const [u, a] of assets) {
    const own = byUnit.get(u);
    if (own) reported.set(u, report(own, end));
    else if (knownFields.has(fieldKey(a.field))) reported.set(u, { ...report([], end), idle: true });
    else unmatched.push(u);
  }

  const byGroup = new Map();
  for (const p of rest) for (const w of p.wells) {
    if (!byGroup.has(w.group)) byGroup.set(w.group, []);
    byGroup.get(w.group).push(w);
  }
  const groups = [];
  const left = { oil12: 0, gas12: 0, groups: 0 };
  for (const [group, ws] of byGroup) {
    const r = report(ws, end);
    const boed = ws.reduce((t, w) => t + boe12(w, end), 0) / 365;
    if (boed < minBoed) {
      left.oil12 += r.oil12; left.gas12 += r.gas12; left.groups += r.last12 > 0 ? 1 : 0;
      continue;
    }
    // the middle of the wells, weighted by their production
    let sx = 0, sy = 0, sw = 0;
    for (const w of ws) if (w.point) { const k = boe12(w, end) || 1e-9; sx += w.point[0] * k; sy += w.point[1] * k; sw += k; }
    const fields = [...new Set(ws.map((w) => fieldKey(w.field)))];
    groups.push({ group, field: ws[0].field, hasUnits: fields.some((f) => unitsOfField.has(f)), point: sw ? [round(sx / sw, 5), round(sy / sw, 5)] : null, ...r });
  }
  groups.sort((a, b) => b.last12 - a.last12);
  const all = report(wells, end);
  return {
    reported,
    unmatched,
    groups,
    left: { oil12: round(left.oil12, 4), gas12: round(left.gas12, 4), groups: left.groups },
    total: { oil12: all.oil12, gas12: all.gas12 },
    to: ym(end),
  };
}
