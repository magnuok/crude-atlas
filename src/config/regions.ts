/**
 * Regions (data "zones"). Each region is backed by a static data snapshot in
 * public/data/<id>/ produced by a fetch script in scripts/. All regions share
 * the same normalised schema (see src/types.ts), so adding a new country is a
 * matter of writing a new fetch script that outputs the same files.
 *
 * Regions are grouped by continent in the picker; several regions can be shown
 * together. The GEM-backed regions are defined by country lists in scripts/gem-regions.mjs.
 */
import { findDataRoot } from '../lib/dataRoot.ts';

export type RegionGroup = 'Europe' | 'Middle East' | 'Russia & Caspian' | 'Africa' | 'Americas' | 'Asia-Pacific';

export interface Region {
  id: string;
  name: string;
  /** Continent/area used to group regions in the picker */
  group: RegionGroup;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  available: boolean;
  source?: string;
  /** Short attribution shown on the map */
  sourceShort?: string;
  sourceUrl?: string;
  licence?: string;
  /** Further sources of part of the region's data, credited after the main one */
  moreCredits?: { name: string; url: string; licence: string }[];
}

const GEM = {
  source: 'Global Energy Monitor (GOGET / GOIT / GGIT) & OOGPs platforms',
  sourceShort: 'Global Energy Monitor',
  sourceUrl: 'https://globalenergymonitor.org/',
  licence: 'CC BY 4.0',
} as const;

export const REGION_GROUPS: RegionGroup[] = ['Europe', 'Middle East', 'Russia & Caspian', 'Africa', 'Americas', 'Asia-Pacific'];

export const REGIONS: Region[] = [
  {
    id: 'no',
    name: 'Norway – Norwegian Continental Shelf',
    group: 'Europe',
    bbox: [1.5, 56, 32, 74.5],
    available: true,
    source: 'Norwegian Offshore Directorate (Sodir)',
    sourceShort: 'Sodir',
    sourceUrl: 'https://factpages.sodir.no/',
    licence: 'NLOD 2.0',
  },
  {
    id: 'uk',
    name: 'United Kingdom – UKCS',
    group: 'Europe',
    bbox: [-9, 49.5, 3.5, 62],
    available: true,
    source: 'North Sea Transition Authority (NSTA)',
    sourceShort: 'NSTA',
    sourceUrl: 'https://opendata-nstauthority.hub.arcgis.com/',
    licence: 'OGL v3',
  },
  { id: 'eu', name: 'Rest of Europe', group: 'Europe', bbox: [-10, 35, 42, 71], available: true, ...GEM },
  {
    id: 'dk',
    name: 'Denmark',
    group: 'Europe',
    bbox: [3.2, 54.9, 9.5, 57.6],
    available: true,
    source: 'Danish Energy Agency (Energistyrelsen)',
    sourceShort: 'Danish Energy Agency',
    sourceUrl: 'https://ens.dk/en/energy-sources/oil-and-gas-related-data',
    licence: 'open data',
  },
  { id: 'nl', name: 'Netherlands', group: 'Europe', bbox: [2.5, 51, 7.5, 56], available: false, source: 'NLOG / TNO' },
  {
    id: 'me', name: 'Middle East', group: 'Middle East', bbox: [34, 12, 64, 40], available: true, ...GEM,
    // Iraq: the oil its fields are reported with to the EITI (scripts/eiti.mjs)
    moreCredits: [{ name: 'EITI – Extractive Industries Transparency Initiative', url: 'https://eiti-database.eiti.org/', licence: 'open data, source named' }],
  },
  { id: 'cis', name: 'Russia & Caspian', group: 'Russia & Caspian', bbox: [27, 36, 180, 78], available: true, ...GEM },
  {
    id: 'af', name: 'Africa', group: 'Africa', bbox: [-20, -36, 52, 38], available: true, ...GEM,
    // Angola: the country's production spread over its blocks as the EITI reports them (scripts/eiti.mjs)
    moreCredits: [{ name: 'EITI – Extractive Industries Transparency Initiative', url: 'https://eiti-database.eiti.org/', licence: 'open data, source named' }],
  },
  {
    id: 'ca', name: 'Canada (excl. Newfoundland offshore)', group: 'Americas', bbox: [-141, 42, -52, 76], available: true, ...GEM,
    // Alberta's oil sands: reported monthly bitumen production (scripts/aer.mjs); British Columbia: fields and monthly
    // production from the BC Energy Regulator (scripts/bcer.mjs); Alberta and Saskatchewan: Petrinex (scripts/petrinex.mjs)
    moreCredits: [
      { name: 'Alberta Energy Regulator', url: 'https://www.aer.ca/data-and-performance-reports/statistical-reports', licence: 'non-commercial use' },
      { name: 'BC Energy Regulator', url: 'https://www.bc-er.ca/data-reports/data-centre/', licence: 'BCER Open Data Licence' },
      { name: 'Petrinex (© Government of Alberta)', url: 'https://www.petrinex.ca/public-data/', licence: 'non-commercial use' },
    ],
  },
  {
    id: 'nfl',
    name: 'Canada – Newfoundland & Labrador offshore',
    group: 'Americas',
    bbox: [-53, 45, -45, 49.5],
    available: true,
    source: 'Canada-Newfoundland and Labrador Offshore Energy Regulator (C-NLOER)',
    sourceShort: 'C-NLOER',
    sourceUrl: 'https://www.cnloer.ca/',
    licence: 'public information',
  },
  {
    id: 'us', name: 'United States (excl. federal Gulf)', group: 'Americas', bbox: [-168, 18, -66, 72], available: true, ...GEM,
    // Texas: reported monthly production per lease (scripts/rrc.mjs); North Dakota and New Mexico per well (scripts/ndic.mjs, gotech.mjs)
    moreCredits: [
      { name: 'Railroad Commission of Texas', url: 'https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/', licence: 'public information' },
      { name: 'North Dakota Department of Mineral Resources', url: 'https://www.dmr.nd.gov/oilgas/mprindex.asp', licence: 'public information' },
      { name: 'New Mexico Oil Conservation Division (via GO-TECH, New Mexico Tech)', url: 'https://octane.nmt.edu/gotech/Petroleum_Data/county.aspx', licence: 'public records' },
    ],
  },
  {
    id: 'gom',
    name: 'USA – Gulf of America (federal offshore)',
    group: 'Americas',
    bbox: [-97.5, 24.5, -82, 30.3],
    available: true,
    source: 'BOEM / BSEE data centers',
    sourceShort: 'BOEM/BSEE',
    sourceUrl: 'https://www.data.boem.gov/',
    licence: 'public domain',
  },
  {
    id: 'mx', name: 'Mexico', group: 'Americas', bbox: [-118, 14, -86, 33], available: true, ...GEM,
    // reported monthly production per well (scripts/sener.mjs)
    moreCredits: [{ name: 'Secretaría de Energía (SENER)', url: 'https://www.datos.gob.mx/dataset/produccion_hidrocarburos_2026', licence: 'CC BY 4.0' }],
  },
  {
    id: 'sa', name: 'South & Central America (excl. Brazil)', group: 'Americas', bbox: [-92, -56, -34, 24], available: true, ...GEM,
    // Colombia: reported monthly production per field (scripts/anh.mjs); Trinidad and Tobago: per company (scripts/meei.mjs)
    moreCredits: [
      { name: 'Agencia Nacional de Hidrocarburos', url: 'https://www.anh.gov.co/es/operaciones-y-regal%C3%ADas/sistemas-integrados-operaciones/estad%C3%ADsticas-de-producci%C3%B3n/', licence: 'non-commercial use' },
      { name: 'Ministry of Energy and Energy Industries, Trinidad and Tobago', url: 'https://www.energy.gov.tt/category/publications/energy-industry-bulletins/', licence: 'statistics, source acknowledged' },
    ],
  },
  {
    id: 'br',
    name: 'Brazil',
    group: 'Americas',
    bbox: [-74, -34, -32, 5],
    available: true,
    source: 'ANP – Agência Nacional do Petróleo (dados abertos)',
    sourceShort: 'ANP',
    sourceUrl: 'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos',
    licence: 'open data',
  },
  { id: 'asia', name: 'Asia', group: 'Asia-Pacific', bbox: [60, -11, 146, 54], available: true, ...GEM },
  {
    id: 'au', name: 'Australia & Oceania', group: 'Asia-Pacific', bbox: [110, -48, 180, 0], available: true, ...GEM,
    // Queensland's fields stand at their wells (scripts/gemPlaces.mjs)
    moreCredits: [{ name: 'Queensland borehole series (© State of Queensland)', url: 'https://www.data.qld.gov.au/dataset/queensland-borehole-series', licence: 'CC BY 4.0' }],
  },
];

export const regionById = (id: string) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
export const regionsInGroup = (group: RegionGroup) => REGIONS.filter((r) => r.group === group && r.available);

/**
 * Where the data lives. Locally (npm run dev) and without VITE_DATA_URL: public/data next to the app.
 * With VITE_DATA_URL (e.g. the Cloudflare R2 bucket's public URL) the app first reads
 * `<VITE_DATA_URL>/current.json`, which names the folder of the newest published build
 * (scripts/r2.mjs) – call resolveDataBase() before anything loads data.
 */
export let DATA_BASE = `${import.meta.env.BASE_URL}data`;
/** The data's own address, as the app was built with. */
export const DATA_HOST: string | undefined = import.meta.env.VITE_DATA_URL?.replace(/\/$/, '') || undefined;
/** The address in use: DATA_HOST, or the mirror on the site's own address when that one gives no answer. */
export let DATA_URL: string | undefined = DATA_HOST;

/** True when the data's version is known (or the data comes with the app). */
export async function resolveDataBase(): Promise<boolean> {
  if (!DATA_HOST) return true;
  try {
    const { root, base } = await findDataRoot([DATA_HOST, `${location.origin}/mirror/data`]);
    if (root !== DATA_HOST) console.warn(`No answer from ${DATA_HOST} – reading the data through ${root}`);
    DATA_URL = root;
    DATA_BASE = `${root}/${base}`;
    return true;
  } catch (e) {
    console.error(`Could not read ${DATA_HOST}/current.json`, e);
    return false;
  }
}
