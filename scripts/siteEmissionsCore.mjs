/**
 * CO₂ per oil and gas site: what operators report → one feature per site of the hand-kept list (siteEmissionsList.mjs).
 *   Norway, Denmark, Netherlands   EU emissions trading register: tonnes of CO₂ a year per installation
 *   UK                             National Atmospheric Emissions Inventory, point sources: tonnes of carbon a year per site
 * Pure functions (tests in scripts/siteEmissions.test.mjs); scripts/fetch-site-emissions.mjs downloads and writes.
 *
 * A record is what a source says about one of its sites: { name, sector, offshore?, at?, years: Map<year, { mt, modelled }> }.
 */
import { round } from './lib.mjs';
import { combineCountries } from './countriesCore.mjs';
import { britishGrid } from './shapefile.mjs';

/** Mt CO₂ to the tonne */
const mt = (tonnes) => Math.round(tonnes) / 1e6;
const CO2_PER_CARBON = 44 / 12;

const EU = { credit: 'EU emissions trading register', url: 'https://climate.ec.europa.eu/areas-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en' };
const COUNTRIES = {
  NO: { region: 'no', iso3: 'NOR', ...EU },
  DK: { region: 'dk', iso3: 'DNK', ...EU },
  // the atlas has the Netherlands in its region "eu"
  NL: { region: 'eu', prefix: 'nl-', ...EU },
  UK: { region: 'uk', iso3: 'GBR', credit: 'National Atmospheric Emissions Inventory', url: 'https://naei.energysecurity.gov.uk/data/maps/emissions-point-sources' },
};

const headerRow = (rows, column) => {
  const i = rows.findIndex((r) => r.includes(column));
  if (i < 0) throw new Error(`the workbook has no column ${column}`);
  return { rows: rows.slice(i + 1), col: (name) => rows[i].indexOf(name), head: rows[i] };
};

/** EU register, sheet "data" → records by "NO|86". Without aircraft and ship operators. */
export function readRegister(sheet) {
  const { rows, col, head } = headerRow(sheet, 'REGISTRY_CODE');
  const c = { country: col('REGISTRY_CODE'), no: col('INSTALLATION_IDENTIFIER'), name: col('INSTALLATION_NAME'), activity: col('MAIN_ACTIVITY_TYPE_CODE') };
  const years = head.flatMap((h, i) => { const y = /^VERIFIED_EMISSIONS_(\d{4})$/.exec(h ?? '')?.[1]; return y ? [[Number(y), i]] : []; });
  if (!years.length) throw new Error('the workbook has no VERIFIED_EMISSIONS columns');
  const out = new Map();
  for (const r of rows) {
    const sector = String(r[c.activity] ?? '');
    if (!(r[c.country] in COUNTRIES) || sector === '10' || sector === '50') continue;
    const values = new Map();
    // "n/a" and "Excluded" are no figure; 0 is one
    for (const [year, i] of years) if (typeof r[i] === 'number') values.set(year, { mt: mt(r[i]), modelled: false });
    out.set(`${r[c.country]}|${r[c.no]}`, { name: String(r[c.name] ?? '').trim(), sector, years: values });
  }
  return out;
}

/** The inventory's sectors that are oil and gas */
const OIL_GAS_SECTOR = /^Oil & gas exploration|distribution of (petroleum products|natural gas)/i;
/** Its rows of one sheet that are CO₂ from oil and gas sites – all the build needs of a 100 MB workbook. */
export function inventoryRows(sheet) {
  const { rows, col, head } = headerRow(sheet, 'PlantID');
  return [head, ...rows.filter((r) => r[col('Pollutant_Name')] === 'Carbon Dioxide as Carbon' && OIL_GAS_SECTOR.test(r[col('Sector')] ?? ''))];
}

/**
 * UK inventory, sheet "GHGs" → records by "UK|11426". Lines of one site and year are added; where the operator's own figure
 * (O) stands beside a modelled one (M) they are the same emissions, and the operator's is used.
 */
export function readInventory(sheet) {
  const { rows, col } = headerRow(inventoryRows(sheet), 'PlantID');
  const c = Object.fromEntries(['Year', 'PlantID', 'Site', 'Easting', 'Northing', 'Sector', 'Emission', 'Country', 'Datatype'].map((h) => [h, col(h)]));
  const out = new Map();
  for (const r of rows) {
    const carbon = Number(r[c.Emission]);
    if (r[c.Emission] == null || !Number.isFinite(carbon)) continue;
    const key = `UK|${r[c.PlantID]}`;
    const site = out.get(key) ?? {
      name: String(r[c.Site]).trim(), sector: r[c.Sector], offshore: r[c.Country] === 'Offshore',
      at: britishGrid([Number(r[c.Easting]), Number(r[c.Northing])]).map((v) => round(v, 4)), years: new Map(),
    };
    const year = Number(r[c.Year]), modelled = r[c.Datatype] !== 'O', had = site.years.get(year);
    if (!had || (had.modelled && !modelled)) site.years.set(year, { carbon, modelled });
    else if (had.modelled === modelled) had.carbon += carbon;
    out.set(key, site);
  }
  for (const site of out.values()) site.years = new Map([...site.years].sort(([a], [b]) => a - b).map(([y, v]) => [y, { mt: mt(v.carbon * CO2_PER_CARBON), modelled: v.modelled }]));
  return out;
}

/** Share of the sites with a figure the year before that a year needs: some close, but an edition may also lack many (spring 2026: all of Denmark). */
const COMPLETE = 0.9;
/** The last complete year. */
export function latestYear(records) {
  const list = [...records];
  const count = new Map();
  for (const r of list) for (const y of r.years.keys()) count.set(y, (count.get(y) ?? 0) + 1);
  const years = [...count.keys()].sort((a, b) => b - a);
  return years.find((y) => count.get(y) >= Math.floor((count.get(y - 1) ?? 0) * COMPLETE)) ?? years[0];
}

/** Several numbers for one plant as one record: a year has the sum of those with a figure, modelled when one of them is. */
function added(list) {
  const years = new Map();
  for (const r of list) for (const [y, v] of r.years) {
    const had = years.get(y);
    years.set(y, had ? { mt: round(had.mt + v.mt, 6), modelled: had.modelled || v.modelled } : v);
  }
  return { ...list[0], years };
}

/**
 * The sites of one country.
 * @param {string} country NO, UK, DK or NL
 * @param {any[]} list entries of the hand-kept list
 * @param {Map<string, any>} records of the source
 * @param {{ place: (id: string) => number[] | null, previous: any[] }} atlas `place`: position of an object of the atlas; `previous`: published sites
 */
export function sitesOf(country, list, records, { place, previous }) {
  const { region, prefix = '', credit, url } = COUNTRIES[country];
  const features = [], problems = [];
  const entries = list.filter((s) => s.country === country)
    .map((s) => { const numbers = [s.no].flat(); return { ...s, numbers, found: numbers.map((no) => records.get(`${country}|${no}`)).filter((r) => r?.years.size) }; });
  const year = latestYear(entries.filter((s) => s.found.length).map((s) => added(s.found)));
  for (const s of entries) {
    const id = `${region}-emission-${prefix}${s.numbers[0]}`;
    const old = previous.find((f) => f.properties.id === id);
    if (!s.found.length) {
      problems.push(`${s.name} (${s.numbers.join(', ')}) is not in the source`);
      if (old) features.push(old);
      continue;
    }
    const record = added(s.found);
    const gone = [s.on, ...(s.also ?? [])].filter((x) => x && !place(x));
    for (const x of gone) problems.push(`${s.name}: ${x} is no longer in the atlas`);
    const on = s.on && !gone.includes(s.on) ? s.on : null;
    const also = (s.also ?? []).filter((x) => !gone.includes(x));
    // a plant on land is where its source says; the inventory's offshore positions are rough, the platform's is better
    const at = s.at ?? (s.land && record.at) ?? null;
    const coordinates = at || (on && place(on)) || (s.on && old?.geometry.coordinates) || record.at;
    if (!coordinates) { problems.push(`${s.name} has no position`); continue; }
    const before = record.years.get(year - 1)?.mt ?? 0;
    if (before >= LARGE_MT && !record.years.has(year) && s.noFigure !== year) problems.push(`${s.name} has no figure for ${year}, ${before.toFixed(3)} Mt the year before`);
    const from = Math.min(...record.years.keys()), to = Math.max(...record.years.keys());
    const span = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const modelled = span.filter((y) => record.years.get(y)?.modelled);
    const reported = !modelled.includes(year);
    const covers = s.covers ?? (s.on?.includes('-field-') && (country === 'NO' || country === 'DK') ? `the whole ${s.name} field area` : null);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates },
      properties: {
        id, kind: 'emission', reported, country, name: s.name, type: reported ? 'Reported CO₂' : 'Estimated CO₂',
        from, vols: span.map((y) => record.years.get(y)?.mt ?? null), year, latest: record.years.get(year)?.mt ?? 0,
        ...(modelled.length ? { modelled } : {}),
        ...(covers ? { covers } : {}),
        ...(on ? { on } : {}),
        ...(also.length ? { also } : {}),
        ...(s.platforms ? { platforms: s.platforms } : {}),
        ...(s.replaces ? { replaces: s.replaces } : {}),
        ...(s.land ? { land: true } : {}),
        credit, url,
      },
    });
  }
  return { features, problems };
}

/** A site this large without a figure for the latest year has closed, or changed its number. */
const LARGE_MT = 0.05;

/** A register name that sounds like oil and gas. Refineries have an activity code of their own. */
const LOOKS_OIL_GAS = /feltet|offshore|platform|raff|refin|\bLNG\b|gas(s?anlegg|sprosess|nor|prod|behand|comp|opslag)|\bUSG\b|\b(oil|olie|petroleum|petrogas|E&P)\b|equinor|aker bp|vår energi|conoco|okea|repsol|harbour energy|lundin|\bshell\b|\bDNO\b|neptune|\beni\b|totalenergies|\btotal\b|\bNAM\b|wintershall|tenaz|\btaqa\b|\bdana\b|one-dyas|gassco/i;
/** Smaller than this is not worth a line in the list. */
const WORTH_MT = 0.0005;

/** Sites of a source that look like oil and gas and are on neither list, for a person to look at: "name (number), 0.05 Mt". */
export function unlisted(country, records, { sites, ignore }) {
  const known = new Set([...sites.filter((s) => s.country === country).flatMap((s) => s.no), ...(ignore[country] ?? [])]);
  const mine = [...records].filter(([key]) => key.startsWith(`${country}|`));
  const last = Math.max(...mine.flatMap(([, r]) => [...r.years.keys()]));
  const out = [];
  for (const [key, r] of mine) {
    const no = key.slice(country.length + 1);
    if (known.has(no)) continue;
    if (country === 'UK' ? /compressor station/i.test(r.name) : !(['2', '21'].includes(r.sector) || LOOKS_OIL_GAS.test(r.name))) continue;
    const recent = Math.max(0, ...[...r.years].filter(([y]) => y > last - 3).map(([, v]) => v.mt));
    if (recent >= WORTH_MT) out.push(`${r.name} (${no}) is on no list, ${recent.toFixed(3)} Mt`);
  }
  return out;
}

/** More than this apart from the country's own total is worth a look */
const OSPAR_TOLERANCE = 0.15;
/**
 * The offshore sites together against the CO₂ the country reports to OSPAR (country-emissions.json) for the last year both
 * have. Not for the Netherlands: most of its platforms are too small for the register.
 */
export function againstOspar(country, features, countries) {
  const { iso3 } = COUNTRIES[country];
  const official = iso3 && countries?.find((c) => c.code === iso3)?.reported;
  if (!official) return null;
  const sites = features.map((f) => f.properties).filter((p) => p.country === country && !p.land);
  const at = (p, y) => p.vols[y - p.from] ?? null;
  for (let i = official.co2.length - 1; i >= 0; i--) {
    const year = official.from + i, theirs = official.co2[i];
    if (!theirs || sites.filter((p) => at(p, year) != null).length * 2 < sites.length) continue;
    const ours = sites.reduce((sum, p) => sum + (at(p, year) ?? 0), 0);
    return Math.abs(ours / theirs - 1) > OSPAR_TOLERANCE ? `the offshore sites add up to ${ours.toFixed(1)} Mt in ${year}, ${iso3} reported ${theirs.toFixed(1)} Mt to OSPAR` : null;
  }
  return null;
}

export const combineSites = (results, previous) => combineCountries(results, previous, { one: 'a site', many: 'sites' });
