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
import { subunitIds, supersededIds } from './basins.mjs';

/** Several parts of one field, for one reason. */
const partsOf = (of, why, parts) => parts.map((part) => ({ part, of, why }));
const CA_2023 = 'GEM lists California\'s 2023 output by operator and formation, and the 2024 output of the same operator\'s field as one unit';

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
  // Algeria – 285 000 barrels a day is what the plant at Hassi Berkine Sud, shared by the fields of Block 404a, was planned for
  { part: 'af-field-hassi-messaoud-nord', of: 'af-field-hassi-messaoud', why: 'the northern half of the Hassi Messaoud field, which GEM also lists whole; its estimate is from 2009' },
  { part: 'af-field-hassi-berkine', of: 'af-field-hassi-berkine-sud', why: 'the fields of Block 404a share the plant at Hassi Berkine Sud, and this estimate is what that plant was planned for' },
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
  { part: 'af-field-plutonio', of: 'af-field-greater-plutonio', why: 'Plutonio is a field of the Greater Plutonio development' },
  { part: 'cis-field-chirag', of: 'cis-field-azeri-chirag-gunashli', why: 'Chirag is part of the Azeri-Chirag-Gunashli (ACG) project' },
  { part: 'asia-field-kebabangan', of: 'asia-field-kebabangan-cluster', why: 'the Kebabangan field is the Kebabangan cluster development' },
  { part: 'sa-field-castilla-castilla-nueva', of: 'sa-field-castilla', why: 'Castilla Nueva is GEM\'s second entry for the Castilla field' },
  // Egypt: Eni counts the Nidoco wells in the output of the Nooros field (Nidoco NW2 found it in 2015; Nidoco North 1X was
  // drilled in the Nooros East prospect and tied in to it in 2016)
  { part: 'af-field-nooros-east', of: 'af-field-nooros', why: 'the Nooros East well (Nidoco North 1X) is part of the Nooros field\'s output' },
  { part: 'af-field-nidoco-nw', of: 'af-field-nooros', why: 'Nidoco NW is the discovery well of the Nooros field' },
  // Nigeria: phase 2 (864 MMscf/d and 26 kb/d at its peak) produces from these fields through the same plant
  ...partsOf('af-field-gbaran-ubie-phase-2-gas-phase', 'the Gbaran-Ubie project produces from the Gbaran, Koroama and Kolo Creek fields', [
    'af-field-gbaran', 'af-field-koroama', 'af-field-kolo-creek',
  ]),
  { part: 'asia-field-suizhong-36-1-luda-5-2-adjustment', of: 'asia-field-suizhong-36-1', why: 'the adjustment project is new wells in the producing Suizhong 36-1 field' },
  // Australia: 693.7 PJ in 2023-24 (Origin) = the 18.7 bcm of the project entry; its fields add up to more, some being
  // listed both whole (2025) and in parts (2019–2022)
  ...partsOf('au-field-aplng', 'the field is part of the Australia Pacific LNG project, which GEM also lists whole', [
    'au-field-alfredson', 'au-field-clifford-east', 'au-field-combabula', 'au-field-combabula-north',
    'au-field-condabri', 'au-field-condabri-north', 'au-field-condabri-south', 'au-field-durham-ranch',
    'au-field-lucky-gully', 'au-field-muggleton', 'au-field-murrungama', 'au-field-orana', 'au-field-orana-north',
    'au-field-peat', 'au-field-pine-hills', 'au-field-reedy-creek', 'au-field-riley', 'au-field-scott-creek',
    'au-field-spring-gully', 'au-field-spring-gully-east', 'au-field-talinga-orana', 'au-field-talinga-orana-north',
  ]),
  // China: PetroChina's and Sinopec's regional companies. GEM's "project" is the company's whole output (Daqing 2025: 30 Mt of
  // crude and 6.1 bcm), and its fields follow with estimates of their own, some of them twenty years old
  ...partsOf('asia-field-daqing', 'the field is one of Daqing Oilfield\'s, whose whole output GEM lists as the Daqing project', [
    'asia-field-aonan', 'asia-field-chaoyanggou', 'asia-field-lamadian', 'asia-field-longhupao', 'asia-field-putaohua',
    'asia-field-qingshen', 'asia-field-saertu', 'asia-field-songfangtun', 'asia-field-taipingtun',
    'asia-field-xingshugang', 'asia-field-xujiaweizi',
  ]),
  ...partsOf('asia-field-xinjiang', 'the field is one of PetroChina Xinjiang Oilfield\'s, whose whole output GEM lists as the Xinjiang project', [
    'asia-field-cainan', 'asia-field-chepaizi', 'asia-field-fengcheng', 'asia-field-hutubi', 'asia-field-jimusar-shale-oil-block',
    'asia-field-kelameili', 'asia-field-luliang', 'asia-field-mahe', 'asia-field-mahu-tight', 'asia-field-mobei',
    'asia-field-mosuowan', 'asia-field-shinan', 'asia-field-shixi', 'asia-field-xiaoguai', 'asia-field-xiazijie',
  ]),
  ...partsOf('asia-field-shengli', 'the field is one of Sinopec Shengli Oilfield\'s, whose whole output GEM lists as the Shengli project', [
    'asia-field-chengdao', 'asia-field-chunfeng', 'asia-field-dongxin', 'asia-field-gudao', 'asia-field-gudong',
    'asia-field-jiyang-shale', 'asia-field-kenxi', 'asia-field-shengtuo',
  ]),
  ...partsOf('asia-field-qinghai', 'the field is one of PetroChina Qinghai Oilfield\'s, whose whole output GEM lists as the Qinghai project', [
    'asia-field-dongping', 'asia-field-gasikule', 'asia-field-kunbei', 'asia-field-nanbaxian', 'asia-field-sebei',
    'asia-field-sebei-1', 'asia-field-sebei-2', 'asia-field-tainan', 'asia-field-yingdong', 'asia-field-zhahaquan-tight',
  ]),
  ...partsOf('asia-field-liaohe', 'the field is one of PetroChina Liaohe Oilfield\'s, whose whole output GEM lists as the Liaohe project', [
    'asia-field-huanxiling', 'asia-field-shuguang', 'asia-field-xinglongtai',
  ]),
  { part: 'asia-field-chaheji', of: 'asia-field-huabei', why: 'Chaheji is one of the Huabei oilfield\'s fields' },
  ...partsOf('asia-field-anyue', 'Moxi and Gaoshiti are the two blocks of the Anyue gas field, which GEM also lists whole', [
    'asia-field-gaoshiti-gas-asset', 'asia-field-moxi-gas-asset',
  ]),
  // projects and licence blocks GEM lists together with their own fields (its wiki names the fields of each)
  ...partsOf('me-field-greater-burgan', 'Magwa is, with Burgan and Ahmadi, the Greater Burgan field', ['me-field-magwa']),
  ...partsOf('me-field-ghawar', 'Ain Dar is an area of the Ghawar field, which GEM also lists whole', ['me-field-ain-dar', 'me-field-south-ghawar']),
  ...partsOf('me-field-north-field', 'RasGas Alpha is a development of the North Field, which GEM also lists whole', ['me-field-rasgas-alpha']),
  ...partsOf('me-field-missan', 'the field is one of the three of the Missan project, which GEM also lists whole', ['me-field-abu-gharb', 'me-field-fakkah']),
  { part: 'me-field-suneinah-oil-and-gas-concession', of: 'me-field-safah-wadi-latham', why: 'the Suneinah concession (Block 9) produces from the Safah and Wadi Latham fields' },
  ...partsOf('af-field-west-nile-delta', 'the field is part of the West Nile Delta project, which GEM also lists whole', ['af-field-fayoum', 'af-field-raven']),
  ...partsOf('af-field-dussafu-marin-permit', 'the field is part of the Dussafu permit, which GEM also lists whole', ['af-field-hibiscus-south', 'af-field-tortue']),
  ...partsOf('af-field-etame-marin-permit', 'the field is part of VAALCO\'s Etame Marin permit, which GEM also lists whole; its own estimate is from the 2000s', [
    'af-field-avouma', 'af-field-ebouri', 'af-field-etame',
  ]),
  { part: 'me-field-pre-unayzah', of: 'me-field-awali', why: 'the Pre-Unayzah gas project is not developed; the 45 kb/d of oil GEM gives it is the Awali (Bahrain) field\'s' },
  { part: 'cis-field-burren', of: 'cis-field-nebitdag-gas-block', why: 'the Burun field, once Burren Energy\'s, is the producing field of the Nebit Dag block' },
  ...partsOf('cis-field-sakhalin-2', 'the field is one of the two of the Sakhalin-2 project, which GEM also lists whole', ['cis-field-lunskoye', 'cis-field-piltun-astokhskoye']),
  { part: 'cis-field-guneshli-deepwater', of: 'cis-field-azeri-chirag-gunashli', why: 'the deepwater part of Gunashli is in the Azeri-Chirag-Gunashli (ACG) project' },
  ...partsOf('eu-field-gabar', 'the field is part of the Gabar project, which GEM also lists whole', ['eu-field-sehit-aybuke-yalcin', 'eu-field-sehit-esma-cevik']),
  ...partsOf('asia-field-bassein-satellite', 'the field is part of ONGC\'s Bassein & Satellite project, which GEM also lists whole', ['asia-field-daman', 'asia-field-vasai']),
  { part: 'asia-field-cluster-2', of: 'asia-field-kg-dwn-98-2', why: 'Cluster 2 is the producing part of block KG-DWN-98/2' },
  { part: 'asia-field-r-cluster', of: 'asia-field-kg-dwn-98-3-oil-and-gas-block', why: 'R Cluster is a field of block KG-DWN-98/3 (KG-D6)' },
  { part: 'asia-field-raageshwari-deep-gas', of: 'asia-field-rj-on-90-1-oil-and-gas-block', why: 'Raageshwari Deep Gas is a field of block RJ-ON-90/1' },
  ...partsOf('asia-field-sk408', 'the field is part of block SK408, which GEM also lists whole', ['asia-field-bakong', 'asia-field-jerun']),
  ...partsOf('asia-field-rokan-block', 'the field is part of the Rokan block, which GEM also lists whole', ['asia-field-duri', 'asia-field-minas']),
  { part: 'asia-field-banyu-urip', of: 'asia-field-cepu-block', why: 'Banyu Urip is the producing oil field of the Cepu block' },
  ...partsOf('asia-field-mahakam-block', 'the field is part of the Mahakam block, which GEM also lists whole', ['asia-field-handil', 'asia-field-sisi-nubi']),
  ...partsOf('asia-field-sanga-sanga-block', 'the field is part of the Sanga-Sanga block, which GEM also lists whole', ['asia-field-badak', 'asia-field-nilam']),
  { part: 'asia-field-north-geragai', of: 'asia-field-jabung-block', why: 'North Geragai is a field of the Jabung block' },
  { part: 'asia-field-jangkrik', of: 'asia-field-muara-bakau-block', why: 'Jangkrik is the producing field of the Muara Bakau block' },
  { part: 'asia-field-tiaka', of: 'asia-field-senoro-toili-block', why: 'Tiaka is a field of the Senoro-Toili block' },
  ...partsOf('asia-field-madura-strait-block', 'the field is part of the Madura Strait block, which GEM also lists whole', ['asia-field-madura-ac-mac', 'asia-field-madura-bd']),
  ...partsOf('sa-field-itt-oil-block', 'the field is one of the three of the ITT block (Block 43), which GEM also lists whole', ['sa-field-ishpingo', 'sa-field-tambococha', 'sa-field-tiputini']),
  { part: 'sa-field-lll', of: 'sa-field-la-angostura-sur-i', why: 'the LLL project is YPF\'s La Angostura Sur I and II concessions, which report their production themselves' },
  // California: the 2024 units alone come to 303 kboe/d, the state's whole output (EIA: 104 million barrels of crude)
  ...partsOf('us-field-belridge-south-aera-energy-oil-and-gas-asset', CA_2023, [
    'us-field-belridge-south-aera-energy-conventional-diatomite-oil-and-gas-asset',
    'us-field-belridge-south-aera-energy-unconventional-diatomite-oil-and-gas-asset',
    'us-field-belridge-south-aera-energy-unconventional-tulare-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-coalinga-aera-energy-oil-and-gas-asset', CA_2023, [
    'us-field-coalinga-aera-energy-unconventional-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-coalinga-chevron-u-s-a-oil-and-gas-asset', CA_2023, [
    'us-field-coalinga-chevron-u-s-a-temblor-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-cymric-chevron-u-s-a-oil-and-gas-asset', CA_2023, [
    'us-field-cymric-chevron-u-s-a-unconventional-reef-ridge-antelope-oil-and-gas-asset',
    'us-field-cymric-chevron-u-s-a-unconventional-tulare-antelope-oil-and-gas-asset',
    'us-field-cymric-chevron-u-s-a-unconventional-tulare-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-cymric-sentinel-peak-resources-california-oil-and-gas-asset', CA_2023, [
    'us-field-cymric-sentinel-peak-resources-california-reef-ridge-antelope-oil-and-gas-asset',
    'us-field-cymric-sentinel-peak-resources-california-tulare-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-elk-hills-california-resources-elk-hills-oil-and-gas-asset', CA_2023, [
    'us-field-elk-hills-california-resources-elk-hills-conventional-upper-undifferentiated-oil-and-gas-asset',
    'us-field-elk-hills-california-resources-elk-hills-unconventional-stevens-29r-oil-and-gas-asset',
    'us-field-elk-hills-california-resources-elk-hills-unconventional-upper-undifferentiated-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-inglewood-sentinel-peak-resources-california-oil-and-gas-asset', CA_2023, [
    'us-field-inglewood-sentinel-peak-resources-california-conventional-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-kern-front-california-resources-production-oil-asset', CA_2023, [
    'us-field-kern-front-california-resources-productionoration-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-kern-river-chevron-u-s-a-oil-and-gas-asset', CA_2023, [
    'us-field-kern-river-chevron-u-s-a-kern-river-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-mckittrick-chevron-u-s-a-oil-and-gas-asset', CA_2023, [
    'us-field-mckittrick-chevron-u-s-a-tulare-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-midway-sunset-aera-energy-oil-and-gas-asset', CA_2023, [
    'us-field-midway-sunset-aera-energy-unconventional-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-midway-sunset-berry-petroleum-oil-and-gas-asset', CA_2023, [
    'us-field-midway-sunset-berry-petroleum-unconventional-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-midway-sunset-chevron-u-s-a-oil-and-gas-asset', CA_2023, [
    'us-field-midway-sunset-chevron-u-s-a-unconventional-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-midway-sunset-sentinel-peak-resources-california-oil-and-gas-asset-l100001082402', CA_2023, [
    'us-field-midway-sunset-sentinel-peak-resources-california-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-poso-creek-e-b-natural-resources-management-oil-and-gas-asset', CA_2023, [
    'us-field-poso-creek-e-b-natural-resources-managementoration-etchegoin-chanac-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-san-ardo-aera-energy-oil-and-gas-asset', CA_2023, [
    'us-field-san-ardo-aera-energy-lombardi-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-san-ardo-chevron-u-s-a-oil-and-gas-asset', CA_2023, [
    'us-field-san-ardo-chevron-u-s-a-lombardi-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-ventura-aera-energy-oil-and-gas-asset', CA_2023, [
    'us-field-ventura-aera-energy-conventional-oil-and-gas-asset',
  ]),
  ...partsOf('us-field-wilmington-thums-long-beach-co-offshore-conventional-ford-oil-and-gas-asset', CA_2023, [
    'us-field-wilmington-thums-long-beach-co-offshore-conventional-ranger-oil-and-gas-asset',
    'us-field-wilmington-thums-long-beach-co-offshore-unconventional-ranger-oil-and-gas-asset',
  ]),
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
 * The producing fields in `points` ({id, name, oe12, lon, lat}, and year, area, country, operator where known) that
 * are counted inside another field: the name-based sub-units, former operators' old estimates and the curated
 * overlaps (which win). Map part id → id of the field counted.
 */
export function fieldParts(points) {
  const out = subunitIds(points);
  const old = supersededIds(points.filter((p) => !out.has(p.id)));
  for (const [id, of] of out) if (old.has(of)) out.set(id, old.get(of));
  for (const [id, of] of old) out.set(id, of);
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
