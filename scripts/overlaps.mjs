/**
 * Fields a source lists twice under names the sub-unit rule (subunitIds in basins.mjs) cannot see: a project and
 * the field it produces, a concession and its phases, a field and its reservoirs. Each `part` is counted inside
 * `of`, like a sub-unit: production totals, basins, lists and company equity count `of` only (see markSubunits in
 * fetch-gem.mjs). Reviewed by hand against the operators' and authorities' own figures; scripts/check-data.mjs
 * reports pairs whose ids have gone (renamed upstream) and new look-alike pairs nobody has reviewed yet.
 *
 * `of` is the record kept: the one with the operator and owners where the parts overlap each other (a part then
 * counts nowhere), else the one with the newer estimate.
 */
import { subunitIds } from './basins.mjs';

export const OVERLAPS = [
  // Oman – Block 61 (BP 60 %): ~1.5 bcf/d with condensate, about 300 kboe/d in all
  { part: 'me-field-khazzan', of: 'me-field-khazzan-phase-1', why: 'Khazzan project, concession and phases are the same Block 61 output' },
  { part: 'me-field-khazan-oil-and-gas-concession', of: 'me-field-khazzan-phase-1', why: 'Khazzan project, concession and phases are the same Block 61 output' },
  { part: 'me-field-ghazeer-khazzan-phase-2', of: 'me-field-khazzan-phase-1', why: 'Khazzan project, concession and phases are the same Block 61 output' },
  { part: 'me-field-mukhaizna-oil-and-gas-concession', of: 'me-field-mukhaizna', why: 'the Mukhaizna concession is the Mukhaizna field' },
  // Kazakhstan
  { part: 'cis-field-kashagan', of: 'cis-field-north-caspian', why: 'Kashagan is the producing field of the North Caspian project (NCOC)' },
  { part: 'cis-field-uzen', of: 'cis-field-uzen-karamandybas', why: 'the Uzen & Karamandybas project includes the Uzen field' },
  // Iran – Ahvaz: the Asmari and Bangestan reservoirs of one field
  { part: 'me-field-ahvaz-asmari', of: 'me-field-ahvaz', why: 'Asmari is a reservoir of the Ahvaz field, which GEM also lists whole' },
  { part: 'me-field-ahvaz-bangestan', of: 'me-field-ahvaz', why: 'Bangestan is a reservoir of the Ahvaz field, which GEM also lists whole' },
  // Russia – Priobskoye: the field and its northern (Rosneft) and southern (Gazprom Neft) licence areas
  { part: 'cis-field-severo-priobskoye-oil-asset', of: 'cis-field-priobskoye', why: 'the northern licence area of Priobskoye, which GEM also lists whole' },
  { part: 'cis-field-yuzhno-priobskoye-oil-asset', of: 'cis-field-priobskoye', why: 'the southern licence area of Priobskoye, which GEM also lists whole' },
  // Azerbaijan, Australia, China, South Sudan, Colombia, Congo, Venezuela
  { part: 'cis-field-azeri', of: 'cis-field-azeri-chirag-gunashli', why: 'Azeri is part of the Azeri-Chirag-Gunashli (ACG) project' },
  { part: 'au-field-ichthys-lng', of: 'au-field-ichthys', why: 'Ichthys LNG is fed by the Ichthys field – the same gas' },
  { part: 'asia-field-renqiu', of: 'asia-field-huabei', why: 'Renqiu is one of the Huabei oilfield\'s fields; its estimate is the 1970s peak' },
  { part: 'af-field-unity', of: 'af-field-unity-l100000321384', why: 'the same Unity production; the field\'s estimate is from 2011, before the war' },
  { part: 'sa-field-pauto-sur-equio-n', of: 'sa-field-pauto-sur', why: 'Pauto Sur under its former operator Equión' },
  { part: 'af-field-moho-bilondo', of: 'af-field-moho', why: 'Moho-Bilondo is part of the Moho project' },
  { part: 'sa-field-cerro-negro-anzoa-tegui', of: 'sa-field-cerro-negro-monagas', why: 'one Cerro Negro (Petromonagas) area listed under two states' },
  // found by scripts/check-data.mjs (look-alike names, close together)
  { part: 'us-field-lower-bone-spring-eog-resources-oil-and-gas-asset', of: 'us-field-bone-spring', why: 'EOG\'s Lower Bone Spring asset is part of the Bone Spring play GEM also lists whole' },
  { part: 'me-field-azadegan-north', of: 'me-field-azadegan', why: 'North Azadegan is a development of the Azadegan field, which GEM also lists whole' },
  { part: 'me-field-azadegan-south', of: 'me-field-azadegan', why: 'South Azadegan is a development of the Azadegan field, which GEM also lists whole' },
  { part: 'asia-field-sulige-south-gas-block', of: 'asia-field-sulige', why: 'the Sulige South block is part of the Sulige gas field' },
  { part: 'sa-field-bloque-vii-ceuta', of: 'sa-field-ceuta', why: 'Bloque VII Ceuta is the block of the Ceuta field' },
  { part: 'asia-field-sebei-1', of: 'asia-field-sebei', why: 'Sebei 1 and 2 together are the Sebei gas field GEM also lists whole' },
  { part: 'asia-field-sebei-2', of: 'asia-field-sebei', why: 'Sebei 1 and 2 together are the Sebei gas field GEM also lists whole' },
  { part: 'af-field-plutonio', of: 'af-field-greater-plutonio', why: 'Plutonio is a field of the Greater Plutonio development' },
  { part: 'cis-field-chirag', of: 'cis-field-azeri-chirag-gunashli', why: 'Chirag is part of the Azeri-Chirag-Gunashli (ACG) project' },
  { part: 'asia-field-kebabangan', of: 'asia-field-kebabangan-cluster', why: 'the Kebabangan field is the Kebabangan cluster development' },
  { part: 'sa-field-castilla-castilla-nueva', of: 'sa-field-castilla', why: 'Castilla Nueva is GEM\'s second entry for the Castilla field' },
  // Canada – in-situ oil sands: two GEM units under one AER approval (scheme); the AER's reported production goes to
  // the unit with the larger estimate (aerFields in aer.mjs), the other is the same scheme
  { part: 'ca-field-10419yy-athabasca-oil-asset', of: 'ca-field-10419hh-athabasca-oil-and-gas-asset', why: 'both are AER approval 10419, the Sunrise scheme' },
  { part: 'ca-field-12564g-peace-river-area-2-oil-asset', of: 'ca-field-12564j-peace-river-area-2-oil-asset', why: 'both are AER approval 12564, one Peace River scheme (not in the AER in-situ report)' },
  { part: 'ca-field-8623iiii-athabasca-oil-and-gas-asset', of: 'ca-field-8623fffff-athabasca-oil-asset', why: 'both are AER approval 8623, the Foster Creek scheme' },
];

const byPart = new Map(OVERLAPS.map((o) => [o.part, o]));

/** Why a field is counted inside another (a curated overlap), or undefined. */
export const overlapOf = (id) => byPart.get(id);

/**
 * The producing fields in `points` ({id, name, oe12, lon, lat}) that are counted inside another field: the
 * name-based sub-units and the curated overlaps (which win). Map part id → id of the field counted.
 */
export function fieldParts(points) {
  const out = subunitIds(points);
  const ids = new Set(points.map((p) => p.id));
  for (const o of OVERLAPS) if (ids.has(o.part) && ids.has(o.of)) out.set(o.part, o.of);
  // a field counted for a curated pair is never itself a name-based part of something else
  for (const o of OVERLAPS) if (ids.has(o.part) && ids.has(o.of)) out.delete(o.of);
  return out;
}

/**
 * Parts for the map tiles: id → `sub` (1: the whole field has no operator, 2: it has – as in fetch-gem.mjs). Unlike
 * the sums, the map also wants the phases that do not produce yet; only a producing field can be the whole.
 */
export function partsForTiles(points) {
  const byId = new Map(points.map((p) => [p.id, p]));
  const parts = fieldParts(points.filter((p) => p.oe12 > 0));
  for (const [id, of] of fieldParts(points)) {
    if (!(byId.get(id).oe12 > 0) && byId.get(of)?.oe12 > 0 && !parts.has(of)) parts.set(id, of);
  }
  return new Map([...parts].map(([id, of]) => [id, byId.get(of)?.operator ? 2 : 1]));
}

/** Curated pairs with an id that is no longer in the data (`ids`: every field id) – renamed upstream, to review. */
export const missingOverlaps = (ids) => OVERLAPS.filter((o) => !ids.has(o.part) || !ids.has(o.of));
