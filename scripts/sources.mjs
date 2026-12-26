/**
 * Registry of data sources the app can (re)build – the one place to add or remove a source.
 *
 * Three kinds of source:
 *   region  a full snapshot for one map region (public/data/<id>/: fields, facilities, pipelines …)
 *   layer   a supplement that adds features to every region it covers, without touching the region
 *           snapshots (public/data/extra/<id>/<region>.geojson + index.json). The app merges these
 *           into the map layer named by `target` and lists each one as a switch under Layers → Data
 *           sources, so users can turn a source off on the map.
 *   global  files that are not tied to a region (countries, trade, history)
 *
 * Add a source:    write scripts/fetch-<name>.mjs exporting `build(...args)` (see fetch-ogim.mjs for a
 *                  layer source), add an entry below, then `npm run data:build <id>`.
 * Remove a source: set `enabled: false` (keeps the code, drops it from builds, the manifest and the
 *                  app) and run `npm run data:remove <id>` to delete its published files.
 *
 * Used by scripts/build.mjs (CLI), scripts/data-admin-plugin.mjs (the in-app "Data" tab) and
 * mirrored by the types in src/types.ts (DataSource / ManifestEntry).
 */
import { GEM_REGIONS, regionOfCountry } from './gem-regions.mjs';

/**
 * @typedef {object} Source
 * @property {string} id            snapshot id – region id, layer id or global file set name
 * @property {string} label
 * @property {'region'|'layer'|'global'} kind
 * @property {'national'|'gem'|'layers'|'world'} group
 * @property {string} script        module in scripts/ exporting build()
 * @property {unknown[]} [args]     arguments for build()
 * @property {string[]} outputs     paths under public/data that the build produces (dir or files)
 * @property {number} staleAfterDays  hint for the UI: when a snapshot is probably outdated
 * @property {boolean} [enabled]    false = ignored everywhere (default true)
 * @property {string} [target]      layer sources: map source the features are merged into (facilities, flares …)
 * @property {string} [licence]     layer sources: shown with every feature from the source
 * @property {string} [attribution] layer sources: credit line for the map attribution
 * @property {string} [url]         layer sources: where the data comes from
 * @property {Record<string,string>} [countries]  national region sources: the countries they cover (GEM-style name → ISO code);
 *                                  GEM regions and layer sources leave these countries to the national source
 * @property {{country: string, iso: string, bbox: number[], offshore?: boolean, province?: string}} [area]  national region sources that cover only
 *                                  part of a country (e.g. US federal offshore Gulf): GEM units, platforms and layer features of that
 *                                  country inside the bbox (offshore only, if set) go to this source instead
 * @property {boolean} [manual]   not part of the monthly refresh ("scheduled" group) – the input has to be provided by hand
 * @property {string} [note]
 */

/** @type {Source[]} */
const ALL = [
  // ---- national regulators ----------------------------------------------------------
  {
    id: 'no', label: 'Norway – Sodir FactPages/FactMaps', kind: 'region', group: 'national',
    script: './fetch-sodir.mjs', outputs: ['no'], staleAfterDays: 45, countries: { Norway: 'NO' },
    note: 'Monthly production is published around the 20th of the following month.',
  },
  {
    id: 'uk', label: 'United Kingdom – NSTA Open Data + PPRS', kind: 'region', group: 'national',
    script: './fetch-nsta.mjs', outputs: ['uk'], staleAfterDays: 45, countries: { 'United Kingdom': 'UK' },
    note: 'Downloads ~136k PPRS production rows; takes a few minutes.',
  },
  {
    id: 'dk', label: 'Denmark – Danish Energy Agency (Energistyrelsen)', kind: 'region', group: 'national',
    script: './fetch-ens.mjs', outputs: ['dk'], staleAfterDays: 400, countries: { Denmark: 'DK' },
    note: 'Annual production per field (the DEA publishes monthly figures only as PDF); field outlines, installations and licences from its shapefiles; ownership from GEM.',
  },
  {
    id: 'gom', label: 'USA – Gulf of America federal offshore – BOEM/BSEE', kind: 'region', group: 'national',
    script: './fetch-boem.mjs', outputs: ['gom'], staleAfterDays: 60,
    area: { country: 'United States', iso: 'US', bbox: [-98.5, 23, -80.5, 30.6], offshore: true },
    note: 'Monthly production per well completion since 1947 (~50 OGOR-A files, cached in .cache/boem). Rebuild the "us" GEM region and the layers afterwards so the Gulf is not shown twice.',
  },
  {
    id: 'nfl', label: 'Canada – Newfoundland & Labrador offshore – C-NLOER', kind: 'region', group: 'national',
    script: './fetch-cnloer.mjs', outputs: ['nfl'], staleAfterDays: 60,
    area: { country: 'Canada', iso: 'CA', bbox: [-62, 42, -42, 61], offshore: true, province: 'Newfoundland' },
    note: 'Monthly production per field from the regulator\'s PDF tables (needs poppler-utils / pdftotext); licences, installations and wells from its ArcGIS Hub shapefiles. Rebuild the "ca" GEM region afterwards so the fields are not shown twice.',
  },
  {
    id: 'br', label: 'Brazil – ANP dados abertos', kind: 'region', group: 'national',
    script: './fetch-anp.mjs', outputs: ['br'], staleAfterDays: 60, countries: { Brazil: 'BR' },
    note: 'Monthly production per well since 1941 (~90 CSV files, cached in .cache/anp). Rebuild the "sa" GEM region and the layers afterwards so Brazil is not shown twice.',
  },

  // ---- Global Energy Monitor regions ----------------------------------------------------
  ...Object.entries(GEM_REGIONS).map(([id, r]) => /** @type {Source} */ ({
    id, label: `${r.name} – Global Energy Monitor`, kind: 'region', group: 'gem',
    script: './fetch-gem.mjs', args: [[id]], outputs: [id], staleAfterDays: 180,
    note: 'GEM feeds (~170 MB) are downloaded once into .cache/gem and reused for every GEM region.',
  })),

  // ---- supplementary layers (merged into every region they cover) -------------------------
  // Build these after the regions: they skip features that a region snapshot already has.
  {
    id: 'ogim', label: 'Plants, terminals & platforms – OGIM (EDF / MethaneSAT)', kind: 'layer', group: 'layers',
    script: './fetch-ogim.mjs', args: ['facilities'], outputs: ['extra/ogim'], staleAfterDays: 365, target: 'facilities',
    licence: 'CC BY 4.0', attribution: 'OGIM v3.1, Environmental Defense Fund / MethaneSAT', url: 'https://zenodo.org/records/24505991',
    note: 'Refineries, LNG, gas plants, terminals, compressor stations and named offshore platforms. Read straight from the 3.8 GB GeoPackage with range requests; tables are cached in .cache/ogim.',
  },
  {
    id: 'flaring', label: 'Gas flaring – VIIRS Nightfire via OGIM', kind: 'layer', group: 'layers',
    script: './fetch-ogim.mjs', args: ['flaring'], outputs: ['extra/flaring'], staleAfterDays: 365, target: 'flares',
    licence: 'CC BY 4.0', attribution: 'VIIRS Nightfire flare volumes (Colorado School of Mines EOG), compiled in OGIM v3.1', url: 'https://zenodo.org/records/24505991',
    note: 'Annual flared gas per site 2012–2025.',
  },
  {
    id: 'emissions', label: 'Greenhouse-gas emissions – Climate TRACE', kind: 'layer', group: 'layers',
    script: './fetch-climatetrace.mjs', outputs: ['extra/emissions'], staleAfterDays: 365, target: 'emissions',
    licence: 'CC BY 4.0', attribution: 'Emission estimates: Climate TRACE (climatetrace.org)', url: 'https://climatetrace.org/',
    note: 'Modelled CO₂e per refinery and per oil & gas basin (production + transport), 2021 to the last full year.',
  },
  {
    id: 'site-emissions', label: 'CO₂ per site – EU emissions trading register / UK inventory', kind: 'layer', group: 'layers',
    script: './fetch-site-emissions.mjs', outputs: ['extra/site-emissions'], staleAfterDays: 400, target: 'emissions',
    licence: 'CC BY 4.0 / OGL v3', attribution: 'CO₂ per site: European Commission (Union Registry), National Atmospheric Emissions Inventory (DESNZ)', url: 'https://climate.ec.europa.eu/areas-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en',
    note: 'CO₂ a year of the oil and gas sites in Norway, Denmark, the Netherlands and the UK, in place of the estimates there. Which site is which field, platform or plant is kept by hand in scripts/siteEmissionsList.mjs; the build names new sites that are not in it.',
  },
  {
    id: 'storage', label: 'CO₂ storage – Sodir / NSTA / NLOG / Danish Energy Agency / London Register', kind: 'layer', group: 'layers',
    script: './fetch-storage.mjs', outputs: ['extra/storage'], staleAfterDays: 60, target: 'storage',
    licence: 'NLOD 2.0 / OGL v3 / CC BY 4.0', attribution: 'CO₂ storage: Norwegian Offshore Directorate, North Sea Transition Authority, NLOG, Danish Energy Agency, London Register of Subsurface CO₂ Storage (Imperial College London)', url: 'https://factpages.sodir.no/storage',
    note: 'Licences and permits to store CO₂ in Norway, the UK, the Netherlands and Denmark, and what Northern Lights stores a month; in the rest of the world the projects that store CO₂ of the oil and gas industry or pump it into oil fields, with yearly tonnes. A part that cannot be read keeps what was last published. Kept by hand: sites and names the regulators leave out (scripts/storageSites.mjs), which projects of the register belong here and where they are (scripts/storageProjects.mjs).',
  },

  // ---- world energy (country level) -------------------------------------------------------
  {
    id: 'countries', label: 'Country production & consumption – U.S. EIA', kind: 'global', group: 'world',
    script: './fetch-countries.mjs', outputs: ['countries.json'], staleAfterDays: 180,
  },
  {
    id: 'country-emissions', label: 'Country emissions from oil & gas – Global Carbon Project / OSPAR / Climate TRACE', kind: 'global', group: 'world',
    script: './fetch-country-emissions.mjs', outputs: ['country-emissions.json'], staleAfterDays: 400,
  },
  {
    id: 'trade', label: 'Trade flows & country outlines – Energy Institute / Natural Earth', kind: 'global', group: 'world',
    script: './fetch-trade.mjs', outputs: ['countries.geojson', 'trade.json'], staleAfterDays: 400, manual: true,
    note: 'Yearly, by hand: the Energy Institute blocks automated downloads and gates new editions behind a form. Download EI-Stats-Review-ALL-data.xlsx, upload it to the data bucket as inputs/ei/EI-Stats-Review-ALL-data-<edition>.xlsx (or put it in .cache/ei locally), then rebuild "trade".',
  },
  {
    id: 'history', label: 'Historical production 1859–today – OWID / EIA', kind: 'global', group: 'world',
    script: './fetch-history.mjs', outputs: ['history.json'], staleAfterDays: 180,
    note: 'Uses the country outlines from the trade snapshot for label points – build trade first.',
  },
  {
    id: 'prices', label: 'Oil & gas prices 1859–today – World Bank / U.S. EIA / BLS', kind: 'global', group: 'world',
    script: './fetch-prices.mjs', outputs: ['prices.json'], staleAfterDays: 70,
    note: 'One price a year. The daily ones are live/prices.json (.github/workflows/prices.yml).',
  },
];

/** Enabled sources by id, in build order. @type {Record<string, Source>} */
export const SOURCES = Object.fromEntries(ALL.filter((s) => s.enabled !== false).map((s) => [s.id, s]));
/** Every registered source, enabled or not (for `data:remove`). */
export const ALL_SOURCES = Object.fromEntries(ALL.map((s) => [s.id, s]));

export const GROUP_LABELS = { national: 'National regulators', gem: 'Global Energy Monitor regions', layers: 'Supplementary layers', world: 'World energy' };

const ids = (pred) => Object.values(SOURCES).filter(pred).map((s) => s.id);
/** Named selections accepted by the CLI besides single source ids. */
export const GROUPS = {
  national: ids((s) => s.group === 'national'),
  gem: ids((s) => s.group === 'gem'),
  layers: ids((s) => s.group === 'layers'),
  world: ids((s) => s.group === 'world'),
  /** what the monthly refresh rebuilds: everything that can be fetched without a human */
  scheduled: ids((s) => !s.manual),
  all: Object.keys(SOURCES),
};

/** Enabled national region sources: { regionId: { countries } } – GEM regions and layers skip these countries. */
export const nationalRegions = () =>
  Object.fromEntries(Object.values(SOURCES).filter((s) => s.kind === 'region' && s.countries && s.group === 'national').map((s) => [s.id, { name: s.label, countries: s.countries }]));
/** GEM-style names of the countries covered by an enabled national source (optionally except one region). */
export const nationalCountryNames = (except) =>
  Object.entries(nationalRegions()).filter(([id]) => id !== except).flatMap(([, r]) => Object.keys(r.countries));
const NATIONAL = nationalRegions();
/** Region + ISO code for a country name, honouring the national sources that are switched on. */
export const regionOf = (name) => regionOfCountry(name, NATIONAL);

/** Enabled national sources that cover part of a country: [{ id, country, iso, bbox, offshore }]. */
export const nationalAreas = () =>
  Object.values(SOURCES).filter((s) => s.kind === 'region' && s.area).map((s) => ({ id: s.id, ...s.area }));
const AREAS = nationalAreas();
/** @type {(box: number[], lon: number, lat: number) => boolean} */
const inBox = ([w, s, e, n], lon, lat) => lon >= w && lon <= e && lat >= s && lat <= n;
/** The national area source (if any) that owns a place: country name + position (+ offshore flag when known). */
export function areaOf(countryName, lon, lat, offshore) {
  const iso = regionOf(countryName)?.iso;
  return AREAS.find((a) => (a.country === countryName || a.iso === iso) && inBox(a.bbox, lon, lat) && (!a.offshore || offshore !== false)) ?? null;
}
/** Region for a feature with a position: a national area source first, else by country. */
export function regionOfPlace(countryName, lon, lat, offshore) {
  const a = areaOf(countryName, lon, lat, offshore);
  return a ? { region: a.id, iso: a.iso } : regionOf(countryName);
}

/** Expand ids/group names into an ordered, de-duplicated list of source ids (build order = registry order). */
export function expandSelection(args) {
  const picked = new Set();
  for (const a of args) {
    if (GROUPS[a]) GROUPS[a].forEach((id) => picked.add(id));
    else if (SOURCES[a]) picked.add(a);
    else if (ALL_SOURCES[a]) throw new Error(`source "${a}" is disabled in scripts/sources.mjs`);
    else throw new Error(`unknown source "${a}" – one of ${Object.keys(SOURCES).join(', ')} or ${Object.keys(GROUPS).join(', ')}`);
  }
  return GROUPS.all.filter((id) => picked.has(id));
}

/** Public, serialisable view of the registry for the UI. */
export const sourceList = () => Object.values(SOURCES).map(({ script, args, ...s }) => s);
