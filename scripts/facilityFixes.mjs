/**
 * Known errors in OGIM's facilities (scripts/fetch-ogim.mjs), corrected when the tiles are built
 * (scripts/build-tiles.mjs), so a fix needs no new OGIM download. Each entry names the OGIM ids, what is done and
 * why; the reason is shown on the facility (`fixNote`). The data check (scripts/check-data.mjs) compares refinery
 * capacity per country with scripts/data-check-baseline.json and points to what is still off.
 *
 *   scale      the capacity is in the wrong unit: multiplied by `factor`
 *   duplicate  the same plant listed again under another name (the one kept is `of`): left out
 *   closed     no longer runs: inactive, phase "CLOSED <year>"
 *   open       runs, though OGIM says it does not; with `type`, `startup` and `at` (see move) where those are wrong too
 *   type       is what `type` says: an LNG import or export terminal
 *   move       is at `at` [longitude, latitude], and is called `name`
 *   country    the plant is in `country`
 *   remove     not what the category says (e.g. a petrochemical plant listed as a refinery): left out
 *
 * The capacity of LNG plants, which OGIM often gives for one train, is in scripts/lngCapacity.mjs.
 *
 * US petroleum terminals (from US registers) give their tank storage in barrels, which OGIM files as bbl/d:
 * shown as storage, and not ranked as a flow (storageTerminal).
 */
import { withLngCapacity } from './lngCapacity.mjs';

const BBL_PER_M3 = 6.2898;
const LNG_EXPORT = 'LNG export (liquefaction)'; // as scripts/fetch-ogim.mjs
const LNG_IMPORT = 'LNG import (regasification)';

export const FACILITY_FIXES = [
  {
    ids: ['ogim-64', 'ogim-57', 'ogim-56', 'ogim-59', 'ogim-67', 'ogim-58', 'ogim-54', 'ogim-66', 'ogim-55'],
    fix: 'scale', factor: 1 / BBL_PER_M3,
    why: 'OGIM lists Canadian refinery capacities 6.29 times too high (barrels counted as m³); e.g. Nanticoke is about 113 000 bbl/d, not 714 000',
  },
  // Brazil: an older list of Petrobras plants repeats ANP's refineries under the company's name
  { ids: ['ogim-511'], fix: 'duplicate', of: 'ogim-37', why: 'the same refinery as Refinaria de Paulínia (REPLAN)' },
  { ids: ['ogim-510'], fix: 'duplicate', of: 'ogim-38', why: 'the same refinery as Refinaria de Mataripe' },
  { ids: ['ogim-506'], fix: 'duplicate', of: 'ogim-46', why: 'the same refinery as Refinaria Duque de Caxias (REDUC)' },
  { ids: ['ogim-513'], fix: 'duplicate', of: 'ogim-41', why: 'the same refinery as Refinaria Henrique Lage (REVAP, São José dos Campos)' },
  { ids: ['ogim-505'], fix: 'duplicate', of: 'ogim-39', why: 'the same refinery as Refinaria Presidente Getúlio Vargas (REPAR, Araucária)' },
  { ids: ['ogim-504'], fix: 'duplicate', of: 'ogim-43', why: 'the same refinery as Refinaria Alberto Pasqualini (REFAP, Canoas)' },
  { ids: ['ogim-509'], fix: 'duplicate', of: 'ogim-42', why: 'the same refinery as Refinaria Presidente Bernardes (RPBC, Cubatão)' },
  { ids: ['ogim-508'], fix: 'duplicate', of: 'ogim-36', why: 'the same refinery as Refinaria Gabriel Passos (REGAP, Betim)' },
  { ids: ['ogim-507'], fix: 'duplicate', of: 'ogim-44', why: 'the same refinery as Refinaria de Capuava (RECAP)' },
  { ids: ['ogim-514'], fix: 'duplicate', of: 'ogim-33', why: 'the same refinery as Refinaria da Amazônia (REAM, Manaus)' },
  { ids: ['ogim-512'], fix: 'duplicate', of: 'ogim-32', why: 'the same plant as Lubnor (Fortaleza)' },
  { ids: ['ogim-515'], fix: 'duplicate', of: 'ogim-40', why: 'the same refinery as Refinaria de Manguinhos' },
  { ids: ['ogim-503'], fix: 'duplicate', of: 'ogim-45', why: 'the same refinery as Refinaria de Petróleo Riograndense (formerly Ipiranga)' },
  { ids: ['ogim-187'], fix: 'duplicate', of: 'ogim-181', why: 'the same refinery as South Killingholme (Humber refinery)' },
  // closed or converted
  { ids: ['ogim-180'], fix: 'closed', year: 2012, why: 'Coryton refinery closed in 2012; the site is an import terminal' },
  { ids: ['ogim-186'], fix: 'closed', year: 2014, why: 'Murco’s Milford Haven refinery closed in 2014' },
  { ids: ['ogim-189'], fix: 'closed', year: 2016, why: 'Nynas Dundee stopped refining in 2016 and became a terminal' },
  { ids: ['ogim-190'], fix: 'closed', year: 2025, why: 'Grangemouth stopped refining in 2025 and became an import terminal' },
  { ids: ['ogim-125'], fix: 'closed', year: 2013, why: 'Petit-Couronne refinery closed in 2013' },
  { ids: ['ogim-127'], fix: 'closed', year: 2010, why: 'TotalEnergies’ Flandres refinery at Dunkirk closed in 2010' },
  { ids: ['ogim-123'], fix: 'closed', year: 2016, why: 'the SRD bitumen refinery at Dunkirk closed in 2016' },
  { ids: ['ogim-134'], fix: 'closed', year: 2016, why: 'La Mède stopped refining crude in 2016; a biorefinery since 2019' },
  { ids: ['ogim-122'], fix: 'closed', year: 2011, why: 'Petroplus’ Reichstett refinery closed in 2011' },
  { ids: ['ogim-132'], fix: 'closed', year: 2012, why: 'LyondellBasell’s Berre l’Étang refinery closed in 2012' },
  { ids: ['ogim-129'], fix: 'closed', year: 2021, why: 'Grandpuits stopped refining crude in 2021 (converted to biofuels and bioplastics)' },
  { ids: ['ogim-20'], fix: 'closed', year: 2014, why: 'Kurnell refinery closed in 2014; an import terminal since' },
  { ids: ['ogim-21'], fix: 'closed', year: 2015, why: 'Bulwer Island refinery closed in 2015' },
  { ids: ['ogim-22'], fix: 'closed', year: 2012, why: 'Clyde refinery closed in 2012' },
  { ids: ['ogim-24'], fix: 'closed', year: 2003, why: 'Port Stanvac refinery was mothballed in 2003 and later dismantled' },
  { ids: ['ogim-17'], fix: 'closed', year: 2021, why: 'Altona refinery closed in 2021' },
  { ids: ['ogim-26'], fix: 'closed', year: 2021, why: 'BP’s Kwinana refinery closed in 2021' },
  { ids: ['ogim-448'], fix: 'closed', year: 2014, why: 'Muroran stopped refining in 2014' },
  { ids: ['ogim-474'], fix: 'closed', year: 2023, why: 'ENEOS’ Wakayama refinery closed in 2023' },
  { ids: ['ogim-458'], fix: 'closed', year: 2020, why: 'the Osaka refinery (Takaishi) closed in 2020' },
  { ids: ['ogim-468'], fix: 'closed', year: 2015, why: 'Nansei Sekiyu’s Nishihara refinery in Okinawa closed in 2015' },
  { ids: ['ogim-542'], fix: 'closed', year: 2021, why: 'Hovensa closed in 2012; as Limetree Bay it restarted briefly in 2021 and has been idle since' },
  { ids: ['ogim-61'], fix: 'closed', year: 2020, why: 'Come By Chance stopped refining crude in 2020 (renewable diesel since)' },
  { ids: ['ogim-625'], fix: 'closed', year: 2024, why: 'Phillips 66’s Rodeo refinery stopped refining crude in 2024 (renewable fuels)' },
  { ids: ['ogim-643'], fix: 'closed', year: 2025, why: 'LyondellBasell’s Houston refinery closed in 2025' },
  { ids: ['ogim-626'], fix: 'closed', year: 2025, why: 'Phillips 66’s Los Angeles refinery (Wilmington) closed in 2025' },
  // LNG plants: in use, or elsewhere
  { ids: ['ogim-123529'], fix: 'open', why: 'Darwin LNG stood still after Bayu-Undan ran out, and has shipped LNG from the Barossa field since January 2026; OGIM lists it as inactive' },
  { ids: ['ogim-123729'], fix: 'open', why: 'Three of Atlantic LNG’s four trains run; only Train 1 has stood still, since the end of 2020. OGIM lists the plant as inactive' },
  { ids: ['ogim-123474'], fix: 'open', why: 'Bontang LNG runs on two of its trains, with a third in reserve, and plans to restart more; OGIM lists it as abandoned' },
  { ids: ['ogim-123416'], fix: 'open', why: 'The Arzew and Bethioua plants ship LNG; only the oldest, GL4Z, closed in 2010. OGIM lists them all as abandoned' },
  { ids: ['ogim-123430'], fix: 'open', why: 'Skikda ships LNG from the train that opened in 2013; OGIM lists the older plant, as abandoned' },
  // two flares have burned there since 2024–25: this one at the LNG plant's hub near the coast, the other on the production ship 40 km out
  { ids: ['ogim-123775'], fix: 'open', startup: '2025-01-01', at: [-16.6026, 16.0664], why: 'Greater Tortue Ahmeyim has shipped LNG since 2025, from a hub 10 km off the coast; OGIM lists it as under construction and places it some 125 km away, far out at sea' },
  { ids: ['ogim-123886'], fix: 'open', startup: '2025-01-01', why: 'The Nguya floating plant started in December 2025 and shipped its first cargo in February 2026; OGIM lists it as under construction' },
  { ids: ['ogim-123550'], fix: 'open', startup: '2025-01-01', why: 'LNG Canada has shipped LNG since 2025, and its second train started in November that year; OGIM lists it as under construction' },
  { ids: ['ogim-123689'], fix: 'open', why: 'Arctic LNG 2 has delivered LNG to China since August 2025; OGIM lists it as inactive' },
  { ids: ['ogim-123826'], fix: 'open', startup: '2026-01-01', why: 'Energía Costa Azul shipped its first LNG in July 2026; OGIM lists it as under construction' },
  { ids: ['ogim-123397'], fix: 'open', startup: '2026-01-01', why: 'Golden Pass shipped its first LNG in April 2026, from the first of three trains; the capacity is that train’s. OGIM lists it as under construction' },
  { ids: ['ogim-123415'], fix: 'open', why: 'Plaquemines has shipped LNG since December 2024; OGIM lists it as under construction' },
  { ids: ['ogim-123364'], fix: 'open', type: LNG_EXPORT, startup: '2019-01-01', why: 'Cameron LNG has exported LNG since 2019; OGIM lists the import terminal it was before, as inactive' },
  { ids: ['ogim-123380'], fix: 'open', type: LNG_EXPORT, startup: '2019-01-01', why: 'Elba Island has exported LNG since 2019; OGIM lists the import terminal it was before, as abandoned' },
  { ids: ['ogim-123438'], fix: 'closed', year: 2026, why: 'The floating plant Hilli Episeyo loaded its last cargo in July 2026 and has left Cameroon for Argentina' },
  { ids: ['ogim-123838'], fix: 'type', type: LNG_IMPORT, why: 'The ship turns LNG back into gas for Kaliningrad; OGIM lists it as an export plant' },
  // the position is Wikidata's (Q30972428); the satellite's flares at the plant lie within a kilometre
  { ids: ['ogim-123535'], fix: 'move', at: [130.9225, -12.5215], name: 'Ichthys LNG Terminal', why: 'The plant is on land at Bladin Point near Darwin; OGIM places it at Broome and calls it a floating plant' },
  // the positions are those of the satellite's flares: "Petronas Flng 1", 87 km from Kota Kinabalu, and the one by Rotan
  { ids: ['ogim-123489'], fix: 'move', at: [115.4343, 6.4457], why: 'The floating plant has been at the Kebabangan field, some 90 km off Sabah, since 2019; OGIM places it 100 km further north' },
  { ids: ['ogim-123490'], fix: 'move', at: [115.8511, 7.3827], why: 'The floating plant is at the Rotan field, 140 km off Sabah; OGIM places it 600 km away, in the middle of the South China Sea' },
  // flares again, each seen from the year the plant started: "Prelude Flng" (2018) and "Coral" (2022)
  { ids: ['ogim-123544'], fix: 'move', at: [123.3183, -13.7858], why: 'The floating plant is at the Prelude field, some 475 km from Broome; OGIM places it 165 km further south' },
  { ids: ['ogim-123451'], fix: 'move', at: [41.1354, -11.2143], why: 'The floating plant is at the Coral field, where satellites see its flare; OGIM gives a rounded position 35 km further north' },
  // wrong country, wrong kind
  { ids: ['ogim-188'], fix: 'country', country: 'IE', why: 'Whitegate refinery is in Ireland (Cork harbour), not the United Kingdom' },
  { ids: ['ogim-200'], fix: 'remove', why: 'Tiszaújváros is MOL’s petrochemical plant, not a refinery (Hungary’s refinery is Százhalombatta)' },
];

const BY_ID = new Map(FACILITY_FIXES.flatMap((f) => f.ids.map((id) => [id, f])));
const fmtInt = (n) => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
const number = (text) => Number(/([\d\s.,]+)/.exec(String(text ?? ''))?.[1].replace(/[\s,]/g, ''));

/** US petroleum terminals: the figure is tank storage in barrels. */
function storageTerminal(p) {
  if (p.category !== 'terminal' || p.country !== 'US' || !/bbl\/d/i.test(p.capacity ?? '')) return p;
  const n = number(p.capacity);
  if (!Number.isFinite(n)) return p;
  return { ...p, capacity: `${fmtInt(n)} bbl storage`, fixNote: 'The US registers give a terminal’s tank storage in barrels; OGIM lists it as barrels a day.' };
}

const typed = (type) => (type ? { type, processing: type === LNG_EXPORT } : {});

/** The facility as it should be shown, or null when it should be left out. */
export function fixFacility(p) {
  const fixed = corrected(p);
  return fixed && withLngCapacity(fixed);
}

function corrected(p) {
  const f = BY_ID.get(p.id);
  if (!f) return storageTerminal(p);
  switch (f.fix) {
    case 'duplicate':
    case 'remove':
      return null;
    case 'closed':
      return { ...p, active: false, phase: `CLOSED ${f.year}`, fixNote: `${f.why}.` };
    case 'open':
      return { ...p, active: true, phase: 'OPERATIONAL', startup: f.startup ?? p.startup, ...typed(f.type), fixNote: `${f.why}.` };
    case 'type':
      return { ...p, ...typed(f.type), fixNote: `${f.why}.` };
    case 'move':
      return { ...p, name: f.name ?? p.name, fixNote: `${f.why}.` };
    case 'country':
      return { ...p, country: f.country, fixNote: `${f.why}.` };
    case 'scale': {
      const n = number(p.capacity);
      if (!Number.isFinite(n)) return p;
      return { ...p, capacity: `${fmtInt(Math.round((n * f.factor) / 500) * 500)} bbl/d`, fixNote: `${f.why}.` };
    }
    default:
      return p;
  }
}

/** The same for a GeoJSON feature: also puts a plant where it is. */
export function fixFeature(f) {
  const properties = fixFacility(f.properties);
  if (!properties) return null;
  const at = BY_ID.get(f.properties.id)?.at;
  return { ...f, properties, geometry: at ? { type: 'Point', coordinates: at } : f.geometry };
}
