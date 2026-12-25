/**
 * Fields that Global Energy Monitor puts in the wrong place, moved by hand (scripts/fetch-gem.mjs). By the atlas's field id:
 *   at    [longitude, latitude]
 *   note  shown in the fact box, after the note on the production; {km} is how far away GEM's position is
 *   from  where the position is from
 * scripts/check-data.mjs lists new cases at every refresh (scripts/fieldPositions.mjs).
 */
import { distKm } from './lib.mjs';

const OGIM = 'https://zenodo.org/records/24505991';
const GEM_SAYS = 'Global Energy Monitor places it {km} km away.';
/** Fields at a site of OGIM (flares seen by satellites, platforms, plants): { field id: [longitude, latitude] } */
const atSites = (what, fields, from = OGIM) => Object.fromEntries(Object.entries(fields).map(([id, at]) => [id, { at, note: `The marker is at the ${what}; ${GEM_SAYS}`, from }]));

export const PLACES = {
  // GEM has it at 43.6487, 125.5528, near Changchun and some 170 km from the field; https://en.wikipedia.org/wiki/Jilin_oil_field
  'asia-field-jilin': { at: [124.8253, 45.1419], note: 'The marker is at the city of Songyuan, where the oil field is, not at the wells.', from: 'https://en.wikipedia.org/wiki/Songyuan' },
  // GEM has it at -15.2539, 123.5382; the plant's flare is by the Prelude field, some 475 km from Broome as Shell says
  'au-field-prelude-flng': { at: [123.3183, -13.7858], note: 'The marker is at the floating plant, where satellites see its flare; Global Energy Monitor places it 165 km further south.', from: OGIM },
  // GEM has it at 24.422, 53.313; its two platforms in OGIM fit "45 km northeast of Das Island"
  'me-field-abu-al-bukhoosh': { at: [53.156, 25.496], note: 'The marker is at the field’s platforms, north-east of Das Island; Global Energy Monitor places it 120 km further south.', from: OGIM },
  // "about 200 km northwest of Onslow"; GEM has the project off the Kimberley, but its Nimblefoot field here
  'au-field-equus-gas': { at: [113.717, -20.181], note: `The marker is at Nimblefoot, one of the project’s fields, some 200 km north-west of Onslow; ${GEM_SAYS}`, from: 'https://www.offshore-technology.com/projects/equus-gas-project/' },

  ...atSites('gas flare that carries the field’s name', {
    // GEM calls these positions exact; a second sign speaks for the flare in each case
    'af-field-uquo': [8.047, 4.644], // GEM has latitude and longitude swapped; the Uquo–Oron pipeline starts here
    'af-field-baobab': [16.954, 10.254], // CNPC's fields around Ronier, where its pipelines start
    'af-field-daniela': [17.361, 10.107],
    'af-field-abu-attifel': [22.12, 28.836], // three pipelines start or end here
    'af-field-farigh': [21.242, 28.871], // two flares
    'af-field-tamadanet': [9.271, 28.654], // two flares, and Wikidata
    'af-field-hassi-moumene': [2.628, 27.507], // one of In Salah's southern fields, whose own flare is 40 km away
    'af-field-barq': [28.004, 29.756], // neighbours, both moved the same way
    'af-field-bahga': [28.109, 29.639],
    'asia-field-fengcheng': [85.744, 46.154], // in Wuerhe, some 120 km north-east of Karamay: https://link.springer.com/article/10.1007/s13202-019-00828-w
    'asia-field-kela-2': [82.499, 41.981], // four flares
    'asia-field-shixi': [86.862, 45.432], // two flares
    // GEM calls these approximate
    'af-field-al-jurf': [12.051, 33.86],
    'af-field-badila': [16.33, 8.342],
    'af-field-boatou': [11.644, -5.236],
    'af-field-reg-mouaded': [2.36, 30.599],
    'asia-field-anoa': [105.595, 5.234],
    'asia-field-benchamas': [101.278, 10.521],
    'asia-field-huizhou-21-1': [115.422, 21.349],
    'asia-field-north-pailin': [101.267, 8.859],
    'asia-field-xijiang-23-1': [114.736, 21.354],
    'cis-field-dengizkul': [64.326, 39.066],
    'me-field-bahregansar': [49.686, 29.943],
    'me-field-bisat': [55.745, 21.425],
    'me-field-faihaa': [48.023, 30.929],
    'me-field-khamilah': [56.247, 22.672],
    'me-field-mabrouk-l100000312553': [56.363, 21.264],
    'me-field-mabrouk-northeast': [56.418, 21.181],
    'me-field-saih-nihayda': [56.968, 21.463],
    'me-field-sarqala': [45.152, 34.757],
    'me-field-tayseer': [55.343, 18.711],
    'me-field-ulfa': [57.744, 21.326],
    'me-field-yumna': [58.085, 19.917],
    'sa-field-bare': [-64.135, 8.558],
    'sa-field-boquero-n': [-63.268, 9.776],
    'sa-field-carabobo-2': [-62.986, 8.667],
    'sa-field-cupiagua': [-72.612, 5.214],
    'sa-field-el-salto': [-63.179, 9.014],
    'sa-field-pen-as-blancas': [-73.975, 6.956],
    'au-field-roma-bronco': [149.023, -26.458],
  }),
  ...atSites('gas flare of the main field of that name', {
    'au-field-arcadia-fairview': [149.09, -25.73],
    'au-field-jen-ruby-jo-isabella': [150.988, -27.371],
    'au-field-kathleen-cam-mamdal-woleebee-creek': [149.69, -26.23],
    'au-field-roma-csg-bridge-creek': [149.023, -26.458],
    'au-field-roma-csg-roma-wo': [149.023, -26.458],
    'au-field-roma-north': [149.023, -26.458],
    'au-field-spring-gully-east': [149.065, -25.945],
    'au-field-talinga-orana': [150.35, -26.88],
    'au-field-talinga-orana-north': [150.35, -26.88],
    'me-field-amal-steam-project': [55.681, 18.326],
    'me-field-amal-west': [55.681, 18.326],
    'me-field-mabrouk-deep': [56.363, 21.264],
    'me-field-mabrouk-southwest': [56.363, 21.264],
    'me-field-sadad-north': [56.178, 19.267],
  }),
  // "55 km WNW of Labuan": https://ports.marinelink.com/oilrigs/rig/kinabalu
  ...atSites('gas flare of Kinabalu Deep, some 55 km west of Labuan', { 'asia-field-kinabalu': [114.698, 5.44] }),
  ...atSites('platform that carries the field’s name', {
    'af-field-akpo': [6.823, 3.144],
    'asia-field-jasmine': [101.223, 11.303],
    'au-field-skua': [124.421, -12.493],
    'au-field-west-kingfish': [148.188, -38.601], // the Kingfish platforms
  }),
  // oil sands projects GEM puts in the middle of Alberta: the battery's legal location, good to a kilometre or two (petrinex.mjs)
  ...atSites('project’s plant, as reported to Petrinex', {
    'ca-field-8870eeeee-athabasca-oil-asset': [-110.83, 57.186], // Firebag
    'ca-field-8623fffff-athabasca-oil-asset': [-110.527, 55.037], // Foster Creek
    'ca-field-8558bbb-cold-lake-oil-asset': [-110.458, 54.581], // Cold Lake: Maskwa, in the middle of its five plants
    'ca-field-9426bbb-athabasca-oil-asset': [-110.931, 56.155], // Surmont
    'ca-field-10097uuu-athabasca-oil-asset': [-110.934, 55.482], // Jackfish: the largest of its three plants
    'ca-field-9140lll-cold-lake-oil-asset': [-110.709, 54.668], // Primrose and Wolf Lake
    'ca-field-9485sss-athabasca-oil-asset': [-110.923, 56.372], // Long Lake
    'ca-field-11475iii-athabasca-oil-asset': [-111.013, 55.308], // Kirby: the larger of its two plants
    'ca-field-10419yy-athabasca-oil-asset': [-111.037, 57.193], // Sunrise
    'ca-field-8668jjj-athabasca-oil-asset': [-111.881, 56.998], // MacKay River (Suncor)
    'ca-field-10935ee-athabasca-oil-asset': [-111.417, 55.779], // Leismer
    'ca-field-9835gg-cold-lake-oil-asset': [-110.545, 54.538], // Tucker
    'ca-field-6410gg-cold-lake-oil-asset': [-110.612, 54.009], // Lindbergh
    'ca-field-9404x-athabasca-oil-asset': [-113.255, 55.934], // Pelican Lake: Brintnell Central
    'ca-field-11910l-athabasca-oil-asset': [-111.597, 56.238], // Hangingstone Expansion
    'ca-field-8788q-athabasca-oil-asset': [-111.618, 56.278], // Hangingstone Demonstration
    'ca-field-11387j-athabasca-oil-asset': [-110.961, 55.547], // BlackGold
    'ca-field-11888i-athabasca-oil-asset': [-111.409, 56.437], // Hangingstone (Athabasca Oil)
    'ca-field-11715u-athabasca-oil-asset': [-112.073, 56.748], // MacKay River (PetroChina)
  }, 'https://www.petrinex.ca/public-data/'),
  // outlines that belong to a field of the same name in another province
  ...atSites('gas plant that carries the field’s name', {
    'sa-field-guanaco-neuque-n': [-69.23, -38.867],
    'sa-field-tres-picos-chubut': [-68.6, -45.88],
  }),
  'sa-field-el-condor-santa-cruz': { at: [-68.862, -52.216], note: `The marker is where the field’s oil pipeline starts; ${GEM_SAYS}`, from: 'https://www.gem.wiki/El_C%C3%B3ndor-Punta_Loyola_Oil_Pipeline' },
  ...Object.fromEntries(Object.entries({
    'au-field-kenya-east-jammat-margaret': ['Jammat', [150.59, -27.07]],
    'au-field-matilda-john-lauren': ['Codie-Lauren-Kenya', [150.4, -26.83]],
    'au-field-tipton-west': ['Tipton', [151.1, -27.45]],
    'au-field-yellowbank-australia': ['Yellowbank (Denison)', [148.36, -25.42]],
  }).map(([id, [name, at]]) => [id, { at, note: `The marker is at ${name}, the field next to it; ${GEM_SAYS}`, from: 'https://globalenergymonitor.org/projects/global-oil-and-gas-extraction-tracker/' }])),
};

/** Fields far from a site with their name that stay where they are, and why (looked at 2026-12-25). */
export const KEPT = {
  'asia-field-jilin': 'the sites are refineries in the city of Jilin',
  'asia-field-qinghai': 'the site is a refinery',
  'asia-field-qingyang': 'the site is a refinery',
  'asia-field-xinjiang': 'the site is a refinery',
  'asia-field-mlng-dua': 'the flare is at the LNG plant',
  'cis-field-sakhalin-2': 'the flares are at the LNG plant',
  'au-field-gorgon-l100000313066': 'the flares are at the LNG plant',
  'au-field-pluto': 'the flares are at the LNG plant',
  'sa-field-amistad': 'the flare is where the gas comes ashore',
  'au-field-ichthys-lng': 'the site is the LNG plant in Darwin',
  'me-field-north-field-east-gas-asset': 'a large field, which the flare may well be in',
  'au-field-arcadia-fairview': 'it stands at Fairview; the flare is of another Arcadia',
  'au-field-arcadia': 'a large field, which the flare may well be in',
  'asia-field-anyue': 'a large field, which the flare may well be in',
  'asia-field-yulin': 'a large field, which the flare may well be in',
  'asia-field-xifeng': 'a large field, which the flare may well be in',
  'ca-field-medicine-hat': 'a large field, which the flare may well be in',
  'asia-field-cainan': 'one flare only; no second source found',
  'asia-field-kekeya': 'one flare only; no second source found',
  'asia-field-longgang': 'one flare only; no second source found',
  'asia-field-mahe': 'one flare only; no second source found',
  'af-field-in-salah': 'one flare only; no second source found',
  'af-field-zarama': 'one flare only; no second source found',
  'cis-field-urikhtau': 'one flare only; no second source found',
};

const pointKey = (g) => (g?.type === 'Point' ? g.coordinates.map((v) => v.toFixed(3)).join(',') : null);

/** Points that stand for `min` fields or more – the middle of a state or country, not a position. Map key → number. */
export function crowdedPoints(geometries, min = 10) {
  const n = new Map();
  for (const g of geometries) if (pointKey(g)) n.set(pointKey(g), (n.get(pointKey(g)) ?? 0) + 1);
  return new Map([...n].filter(([, count]) => count >= min));
}

const firstPoint = (g) => (typeof g.coordinates[0] === 'number' ? g.coordinates : firstPoint({ coordinates: g.coordinates[0] }));

/** The field's geometry, or the place it is moved to, with the sentence that says so; `accuracy` where it is not the source's own. */
export function placeField(id, geometry, crowded = new Map()) {
  const p = PLACES[id];
  if (p) return { geometry: { type: 'Point', coordinates: p.at }, accuracy: 'approximate', note: ` ${p.note.replace('{km}', Math.round(distKm(firstPoint(geometry), p.at)))}` };
  const fields = crowded.get(pointKey(geometry));
  return { geometry, accuracy: fields ? 'unknown' : null, note: fields ? ` The position is not known: Global Energy Monitor puts ${fields} fields at this one point, in the middle of the state or country.` : '' };
}
