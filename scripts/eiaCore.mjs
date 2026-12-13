/**
 * Physical production volumes from EIA's International Energy Statistics bulk file (INTL.zip): one JSON series a
 * line, ids INTL.<product>-<activity>-<area>-<unit>.<A|M>. Plain functions, tested in eia.test.mjs.
 *   53-1 TBPD  petroleum and other liquids production (crude, condensate, NGL, biofuels, refinery gain) –
 *              the definition of the IEA's and OPEC's "world oil supply"
 *   57-1 TBPD  crude oil including lease condensate production (55-1 is crude, NGPL and other liquids)
 *   26-1 BCM   dry natural gas production (BCF when there is no BCM series)
 * The series name must say what the id should mean, so a renumbered product is left out instead of misread.
 */
const BCM_PER_BCF = 0.0283168466;
const KINDS = {
  '53-1': { key: 'liquids', name: /^petroleum and other liquids production/i },
  '57-1': { key: 'crude', name: /^crude oil including lease condensate production/i },
  '26-1': { key: 'gas', name: /^dry natural gas production/i },
};

const value = (v) => (typeof v === 'number' ? v : Number(v));
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/** [year, value] of the newest year with a number ("--", "NA" … are missing values), or null. */
export function latestAnnual(data) {
  const best = (data ?? [])
    .map(([y, v]) => [Number(y), value(v)])
    .filter(([y, v]) => Number.isInteger(y) && Number.isFinite(v))
    .sort((a, b) => b[0] - a[0])[0];
  return best ?? null;
}

/** Average of the twelve months up to the newest month with a number, when all twelve have one; else null. */
export function last12(data) {
  const byMonth = new Map((data ?? []).map(([p, v]) => [String(p), value(v)]).filter(([p, v]) => /^\d{6}$/.test(p) && Number.isFinite(v)));
  const newest = [...byMonth.keys()].sort().at(-1);
  if (!newest) return null;
  let y = Number(newest.slice(0, 4)), m = Number(newest.slice(4));
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const v = byMonth.get(`${y}${String(m).padStart(2, '0')}`);
    if (v == null) return null;
    sum += v;
    if (--m === 0) { m = 12; y--; }
  }
  return { avg: round(sum / 12, 1), to: `${newest.slice(0, 4)}-${newest.slice(4)}` };
}

/**
 * Volumes per EIA area code (ISO3 for countries, WORL for the world):
 * { liquidsKbd, liquidsYear, liquids12Kbd, liquids12To, crudeKbd, crudeYear, gasBcm, gasYear } – each present when EIA has it.
 */
export function volumes(series) {
  const out = new Map();
  const gasUnit = new Map(); // area → unit the gas figure came from
  for (const s of series) {
    const m = String(s.series_id ?? '').match(/^INTL\.(\d+-\d+)-([A-Z0-9]{3,4})-([A-Z]+)\.([AM])$/);
    const kind = m && KINDS[m[1]];
    if (!kind || !kind.name.test(String(s.name ?? '')) || !Array.isArray(s.data)) continue;
    const [, , area, unit, freq] = m;
    const v = out.get(area) ?? {};
    if (kind.key === 'gas') {
      if (freq !== 'A' || (unit !== 'BCM' && unit !== 'BCF') || gasUnit.get(area) === 'BCM') continue;
      const a = latestAnnual(s.data);
      if (!a) continue;
      v.gasBcm = round(unit === 'BCM' ? a[1] : a[1] * BCM_PER_BCF);
      v.gasYear = a[0];
      gasUnit.set(area, unit);
    } else {
      if (unit !== 'TBPD') continue;
      if (freq === 'A') {
        const a = latestAnnual(s.data);
        if (!a) continue;
        v[`${kind.key}Kbd`] = round(a[1], 1);
        v[`${kind.key}Year`] = a[0];
      } else if (kind.key === 'liquids') {
        const l = last12(s.data);
        if (!l) continue;
        v.liquids12Kbd = l.avg;
        v.liquids12To = l.to;
      } else continue;
    }
    out.set(area, v);
  }
  // fixed key order, so the file diffs well
  const order = ['liquidsKbd', 'liquidsYear', 'liquids12Kbd', 'liquids12To', 'crudeKbd', 'crudeYear', 'gasBcm', 'gasYear'];
  return new Map([...out].map(([k, v]) => [k, Object.fromEntries(order.filter((f) => f in v).map((f) => [f, v[f]]))]));
}

const ENERGY = {
  '4415-1': { key: 'oil', name: /^total energy production from petroleum and other liquids/i },
  '4413-1': { key: 'gas', name: /^total energy production from natural gas/i },
};
export const TWH_PER_QUAD = 293.071;

/**
 * Annual production in energy terms – INTL.4415-1 (petroleum and other liquids) and 4413-1 (natural gas), quadrillion
 * Btu → TWh – per area: Map<code, { oil: Map<year, TWh>, gas: Map<year, TWh> }>. The same series the Countries panel
 * shows (fetch-countries.mjs); the History timeline uses them from 1980.
 */
export function energyProduction(series) {
  const out = new Map();
  for (const s of series) {
    const m = /^INTL\.(\d+-\d+)-([A-Z]{3,4})-QBTU\.A$/.exec(String(s.series_id ?? ''));
    const kind = m && ENERGY[m[1]];
    if (!kind || !kind.name.test(String(s.name ?? '')) || !Array.isArray(s.data)) continue;
    if (!out.has(m[2])) out.set(m[2], { oil: new Map(), gas: new Map() });
    const byYear = out.get(m[2])[kind.key];
    for (const [y, v] of s.data) {
      const year = Number(y), n = value(v);
      if (Number.isInteger(year) && Number.isFinite(n)) byYear.set(year, round(n * TWH_PER_QUAD, 3));
    }
  }
  for (const a of out.values()) for (const k of ['oil', 'gas']) a[k] = new Map([...a[k]].sort((x, y) => x[0] - y[0]));
  return out;
}
