/**
 * Oil and gas plants that OGIM (scripts/fetch-ogim.mjs) does not list, kept by hand and added when the tiles are built
 * (scripts/build-tiles.mjs). A new plant is one row here. The fact box says that the atlas added it and links to `from`.
 *
 *   id         `<region>-facility-<name>`
 *   at         [longitude, latitude], according to `placeFrom`
 *   mtpa       million tonnes of LNG a year
 *   listedAs   what the plant would be called in OGIM: once it lists one in that country, the row is left out
 */
import { lngCapacityText } from './lngCapacity.mjs';

const qatargas = (n) => ({ label: 'Offshore Technology', url: `https://www.offshore-technology.com/marketdata/qatargas-${n}-lng-liquefaction-terminal-qatar/` });
const gem = (page) => ({ label: 'Global Energy Monitor', url: `https://www.gem.wiki/${page}` });

export const ADDED_PLANTS = [
  {
    region: 'me', id: 'me-facility-qatargas-3', country: 'QA', name: 'Qatargas 3 Ras Laffan LNG Terminal', listedAs: /qatargas (3|iii)\b/i,
    operator: 'QatarEnergy LNG', startup: '2010-01-01', mtpa: 7.8, at: [51.5577, 25.9084],
    from: qatargas('iii'), placeFrom: gem('QatarEnergy_LNG_(N)'),
  },
  {
    region: 'me', id: 'me-facility-qatargas-4', country: 'QA', name: 'Qatargas 4 Ras Laffan LNG Terminal', listedAs: /qatargas (4|iv)\b/i,
    operator: 'QatarEnergy LNG', startup: '2011-01-01', mtpa: 7.8, at: [51.5577, 25.9005],
    from: qatargas('iv'), placeFrom: gem('Qatargas_4_Ras_Laffan_LNG_Terminal'),
  },
];

/** The region's added plants as GeoJSON features, without those that `listed` (OGIM's features) has by now. */
export function addedPlants(region, listed) {
  return ADDED_PLANTS
    .filter((r) => r.region === region && !listed.some(({ properties: p }) => p.country === r.country && r.listedAs.test(p.name ?? '')))
    .map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: r.at },
      properties: {
        id: r.id, kind: 'facility', country: r.country, name: r.name, type: 'LNG export (liquefaction)', category: 'lng', phase: 'OPERATIONAL',
        active: true, surface: true, processing: true, operator: r.operator, startup: r.startup, capacity: lngCapacityText(r), addedFrom: r.from, placeFrom: r.placeFrom,
      },
    }));
}
