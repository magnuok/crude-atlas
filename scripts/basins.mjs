/**
 * The big producing basins and provinces of the world, for the zoomed-out start view: one labelled bubble
 * each with the summed production of its fields ("Permian Basin · 11.2 Mboe/d"), so the first look at the map
 * shows where oil and gas come from and how much. Names are short map labels; hovering a basin lists its largest fields. build-tiles.mjs assigns every producing field to the first
 * basin here whose `region` or box contains it and writes tiles/lookup/basins.json; fields in none of them
 * only show up from the zoom where the per-hub bubbles take over.
 *
 * Boxes are [west, south, east, north] in degrees and deliberately coarse – they only sort fields, they are
 * never drawn. ORDER MATTERS: where boxes overlap, the earlier basin wins, so small basins come before the big
 * provinces around them. `countries` limits a basin to fields of those countries: around the Gulf and the eastern
 * Mediterranean no box follows the borders, and Saudi Zuluf was in "Iran (Zagros)". Where one basin lies on both sides of
 * a border (Eastern Venezuela and Trinidad, the Amu Darya) leave it out. Check the build log ("basins: … of world production assigned") after editing.
 */
import { groupOf } from '../shared/companyGroups.ts';

export const BASINS = [
  // --- North America ---------------------------------------------------------------------------------------
  { id: 'gom', name: 'Gulf of America', region: 'gom' },
  { id: 'permian', name: 'Permian Basin', box: [-105.5, 30, -100, 34.5] },
  { id: 'williston', name: 'Williston (Bakken)', box: [-106, 45.5, -99, 50.5] },
  { id: 'anadarko', name: 'Mid-Continent', box: [-100.5, 34.5, -94, 38.5] },
  { id: 'gulfcoast', name: 'Gulf Coast', box: [-100.5, 25.8, -88.5, 34.5] },
  { id: 'appalachia', name: 'Appalachia (Marcellus)', box: [-84.5, 37, -74, 43.5] },
  { id: 'rockies', name: 'Rocky Mountains', box: [-112.5, 35, -102, 45.5] },
  { id: 'wcsb', name: 'Western Canada', box: [-125, 49, -99, 60.5] },
  { id: 'grandbanks', name: 'Grand Banks (Newfoundland)', box: [-53, 44, -45, 49.5] },
  { id: 'northslope', name: 'Alaska North Slope', box: [-166, 68, -140, 72.5] },
  { id: 'campeche', name: 'Campeche (Mexico)', box: [-95.5, 17, -89.5, 21.8] },
  // --- South America ---------------------------------------------------------------------------------------
  { id: 'santos-campos', name: 'Santos & Campos', box: [-49, -28, -38.5, -20] },
  { id: 'venezuela', name: 'Eastern Venezuela', box: [-73.5, 7, -60, 11.8] },
  { id: 'guyana', name: 'Guyana–Suriname', box: [-60, 5, -52, 10.5] },
  { id: 'llanos', name: 'Colombia', box: [-77.5, 0.5, -71, 8] },
  { id: 'neuquen', name: 'Vaca Muerta', box: [-71.5, -40.5, -66.5, -35.5] },
  // --- Europe ----------------------------------------------------------------------------------------------
  { id: 'northsea', name: 'North Sea', box: [-4.5, 51, 9.5, 62] },
  { id: 'norwegiansea', name: 'Norwegian Sea', box: [2, 62, 40, 75] },
  // --- Middle East -----------------------------------------------------------------------------------------
  { id: 'southpars', name: 'South Pars / North Field', box: [50.6, 24.4, 55, 27.6], countries: ['IR', 'QA'] },
  { id: 'basra-kuwait', name: 'Basra & Kuwait', box: [44.5, 28.3, 49.8, 33.5], countries: ['IQ', 'KW'] },
  { id: 'ghawar', name: 'Ghawar (Saudi Arabia)', box: [44, 19, 55.7, 29], countries: ['SA', 'BH'] },
  { id: 'uae-oman', name: 'Abu Dhabi & Oman', box: [51.3, 16.5, 60, 26.5], countries: ['AE', 'OM'] },
  { id: 'zagros', name: 'Iran (Zagros)', box: [45.4, 27.6, 57, 34.1], countries: ['IR'] },
  { id: 'kurdistan', name: 'Kurdistan & Kirkuk', box: [40.5, 33.5, 46.5, 37.5] },
  // --- Caspian & Russia ------------------------------------------------------------------------------------
  { id: 'caspian', name: 'Caspian', box: [46, 37, 56.5, 48.5] },
  { id: 'amudarya', name: 'Turkmenistan', box: [56.5, 35.5, 67, 42.5] },
  { id: 'volgaural', name: 'Volga–Urals', box: [45, 48.5, 60, 58.5] },
  { id: 'wsib-gas', name: 'West Siberia gas', box: [62, 63.5, 92, 74] },
  { id: 'wsib-oil', name: 'West Siberia oil', box: [59, 55, 90, 63.5] },
  { id: 'sakhalin', name: 'Sakhalin', box: [140, 45, 146, 55] },
  { id: 'esib', name: 'East Siberia', box: [100, 56, 120, 65] },
  // --- Africa ----------------------------------------------------------------------------------------------
  { id: 'algeria', name: 'Algeria', box: [-2.5, 25, 10.5, 34.5] },
  { id: 'sirte', name: 'Libya', box: [14, 24, 25, 32.5] },
  { id: 'nile', name: 'Egypt', box: [25, 26, 35, 34.5], countries: ['EG'] },
  { id: 'eastmed', name: 'Eastern Mediterranean', box: [31, 31, 36.5, 35], countries: ['IL', 'CY', 'PS', 'LB'] },
  { id: 'nigerdelta', name: 'Niger Delta', box: [2.5, 2.5, 9.5, 7.5] },
  { id: 'sudan', name: 'Sudan', box: [26, 7, 34, 13] },
  { id: 'lowercongo', name: 'Angola & Congo', box: [8, -13, 14.5, -3] },
  // --- Asia & Oceania --------------------------------------------------------------------------------------
  { id: 'ordos', name: 'Ordos Basin', box: [104.5, 34.5, 112, 41.5] },
  { id: 'bohai', name: 'Bohai Bay', box: [113.5, 34.5, 122.5, 41.5] },
  { id: 'songliao', name: 'Daqing', box: [121, 42, 128.5, 48.5] },
  { id: 'sichuan', name: 'Sichuan Basin', box: [102, 27.5, 110.5, 33.5] },
  { id: 'tarim', name: 'Tarim & Junggar', box: [75, 36, 93, 48] },
  { id: 'mumbai', name: 'Mumbai High', box: [68.5, 17, 74, 21.5] },
  { id: 'gulfthailand', name: 'Gulf of Thailand', box: [99, 3.5, 106, 13] },
  { id: 'borneo', name: 'Borneo', box: [109, 0.5, 119.5, 8] },
  { id: 'indonesia', name: 'Sumatra & Java', box: [95, -8.5, 119.5, 6] },
  { id: 'carnarvon', name: 'North West Shelf', box: [110, -24.5, 118.5, -17] },
  { id: 'browse', name: 'Browse & Bonaparte', box: [120, -16, 131, -8.5] },
  { id: 'surat', name: 'Queensland gas', box: [145.5, -29.5, 152, -23.5] },
];

/** The basin a field, discovery or facility belongs to (first match), or null. Without a country only the box counts. */
export function basinOf(region, lon, lat, country) {
  for (const b of BASINS) {
    if (b.countries && country && !b.countries.includes(country)) continue;
    if (b.region ? b.region === region : lon >= b.box[0] && lon <= b.box[2] && lat >= b.box[1] && lat <= b.box[3]) return b;
  }
  return null;
}

/**
 * Global Energy Monitor lists some big fields twice: the field itself ("Spraberry Trend", "South Pars") and,
 * as units of their own, the company assets or development phases inside it ("Spraberry (Trend Area) - Pioneer
 * … Oil and Gas Asset", "South Pars (Phase 6-8) Gas Phase"), each with its own production estimate. Summing
 * both counts that production twice. A unit is taken for a part of a field when its name says asset or phase
 * and a producing field nearby carries the same name stem – those are left out of the basin totals. Texas-style
 * operator units without "asset" in the name ("Spraberry (Trend Area) - Oxyrock Operating") are parts too, but
 * only of a whole field with the same stem, never of another operator's unit. Nor is one operator's unit ("Marcellus -
 * Diversified Production") the whole of another's.
 */
const SUBUNIT = /\b(asset|phase)$|\(phase\b/i;
// Texas Railroad Commission style operator units, "Spraberry (Trend Area) - Oxyrock Operating": one operator's
// share of a field GEM may also list whole. They stay parents of their own "… Oil and Gas Asset" units.
const OPERATOR_UNIT = /\([^)]+\)[^()]*\s-\s+\S/;
const partLike = (name) => SUBUNIT.test(name) || OPERATOR_UNIT.test(name);
const stem = (name) =>
  name.toLowerCase().split(/\s+\(|\s+-\s+/)[0].replace(/\s+(trend|field|area|unit)$/, '').trim();

/**
 * The producing fields in `points` ({id, name, oe12, lon, lat}) that are parts of another field: Map sub-unit id →
 * id of the field it is part of.
 */
export function subunitIds(points) {
  const parents = new Map(); // stem → points that are not themselves sub-units
  for (const p of points) {
    if (SUBUNIT.test(p.name)) continue;
    const s = stem(p.name);
    if (!parents.has(s)) parents.set(s, []);
    parents.get(s).push(p);
  }
  const d2 = (a, b) => (a.lon - b.lon) ** 2 + (a.lat - b.lat) ** 2;
  const near = (a, b) => Math.abs(a.lon - b.lon) < 1.5 && Math.abs(a.lat - b.lat) < 1.5;
  const out = new Map();
  for (const p of points) {
    if (!partLike(p.name)) continue;
    const lower = p.name.toLowerCase();
    // an operator unit sits only inside the whole field, never inside another operator's unit
    const opUnit = !SUBUNIT.test(p.name);
    const own = (parents.get(stem(p.name)) ?? []).filter((q) => q !== p && near(p, q) && !(opUnit && OPERATOR_UNIT.test(q.name)) && !(/\s-\s/.test(q.name) && !lower.startsWith(q.name.toLowerCase())));
    if (opUnit) {
      if (own.length) out.set(p.id, own.reduce((a, b) => (d2(p, b) < d2(p, a) ? b : a)).id);
      continue;
    }
    // "North Field Bravo Oil and Gas Asset" inside "North Field"
    const cands = own.length ? own : [...parents.values()].flat().filter((q) => near(p, q) && lower.startsWith(`${q.name.toLowerCase()} `));
    if (cands.length) out.set(p.id, cands.reduce((a, b) => (d2(p, b) < d2(p, a) ? b : a)).id);
  }
  // Texas-style asset names carry the field's formation in brackets: "Phantom (Wolfcamp) - XTO … Asset" sits
  // inside "Wolfcamp" when the assets together come to about the field's own estimate (as for Wolfcamp) –
  // when they come to far more, the field is one unit beside them, not their sum (Eagleford)
  const flat = (name) => name.toLowerCase().replace(/[-\s]*\d+$/, '').replace(/\b(trend|shale|field)\b/g, '').replace(/[^a-z]/g, '');
  const byFlat = new Map([...parents.values()].flat().map((q) => [flat(q.name), q]));
  const groups = new Map(); // parent → candidate parts
  for (const p of points) {
    if (out.has(p.id) || !SUBUNIT.test(p.name)) continue;
    const inBrackets = p.name.match(/\(([^)]+)\)/)?.[1];
    const q = inBrackets && byFlat.get(flat(inBrackets));
    if (!q || q === p || !near(p, q)) continue;
    if (!groups.has(q)) groups.set(q, []);
    groups.get(q).push(p);
  }
  for (const [q, parts] of groups) {
    const already = points.filter((x) => out.get(x.id) === q.id).reduce((s, x) => s + (x.oe12 ?? 0), 0);
    const total = already + parts.reduce((s, x) => s + (x.oe12 ?? 0), 0);
    if (total <= 1.3 * (q.oe12 ?? 0)) for (const x of parts) out.set(x.id, q.id);
  }
  return out;
}

/** What a unit's figure must be older by to count as left over: the newest year is still incomplete, a year's lag is normal. */
export const OLDER_YEARS = 2;

/**
 * Former operators' estimates: where Global Energy Monitor lists a field per operator ("Grogan - Indigo Minerals Gas
 * Asset"), a new release adds today's operators with their new figures and keeps the units of those who have sold,
 * with the last figure they had. In Louisiana the 2025 units alone come to the state's production; the older ones doubled
 * it. `points` ({id, name, oe12, year, area, country, operator}): Map old unit → the unit counted, the same company's newest if
 * it has one in the field, else the field's largest. Without a year or a state (`area`) nothing is compared.
 */
export function supersededIds(points) {
  const fields = new Map();
  for (const p of points) {
    const i = p.name.lastIndexOf(' - ');
    if (i < 0 || !p.year || !p.area) continue;
    const key = [p.country, p.area, p.name.slice(0, i).toLowerCase()].join('|');
    fields.set(key, [...(fields.get(key) ?? []), p]);
  }
  const out = new Map();
  for (const units of fields.values()) {
    const newest = Math.max(...units.map((p) => p.year));
    const today = units.filter((p) => p.year === newest).sort((a, b) => b.oe12 - a.oe12);
    for (const p of units) {
      if (newest - p.year < OLDER_YEARS) continue;
      const company = p.operator && groupOf(p.operator).id;
      out.set(p.id, (today.find((q) => company && q.operator && groupOf(q.operator).id === company) ?? today[0]).id);
    }
  }
  return out;
}
