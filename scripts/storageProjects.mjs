/**
 * CO₂ storage outside the North Sea, kept by hand: which projects of the London Register belong in an oil and gas atlas,
 * and what the register leaves out. By the register's project id.
 *
 * PROJECTS  shown: the CO₂ goes into an oil or gas field, or comes from producing or processing oil and gas, and there is a
 *           figure from 2022 or later.
 *             at, place   where the marker sits, and where that position is from (EPA = the US environment agency's
 *                         greenhouse gas reporting programme, "atlas" = the linked field or plant)
 *             from        the CO₂'s origin in plain words, after "CO₂ from"
 *             natural     a page that confirms CO₂ from natural underground deposits
 *             says        what the latest figure measures, where the general sentence is wrong (shared/storageCore.ts measureText)
 *             evenly      [first, last] year the register gives as measured, though its own note says it spread a total
 *             reviewed    the year someone looked at a project whose figures have stopped (asked again four years later)
 *             operator    as the register has it, or the EPA's newer list
 * LEFT_OUT  not shown, with the reason. `ended`: no figure since 2022; reported if it gets one again.
 *
 * The build reports a project that is on neither list.
 */
const EPA = 'EPA';
const ATLAS = 'atlas';
const field = (id, name) => ({ id, name });
const REUSED = 'CO₂ that comes back up with the oil';

export const PROJECTS = {
  // ---- storage ----------------------------------------------------------------------------------------
  // Targa bought Stakeholder Midstream, which had this plant and Campo Viejo, in January 2026
  'PRJ-USA-30gas': { id: 'us-storage-30-30', country: 'US', name: '30-30 Gas Plant', operator: 'Targa Resources', at: [-102.88792, 33.05188], place: EPA, from: 'the plant’s own gas processing' },
  'PRJ-USA-barnett': { id: 'us-storage-barnett-rdc-1', country: 'US', name: 'Barnett RDC 1', operator: 'BKV dCarbon Ventures', at: [-97.82014, 33.18261], place: EPA, plant: field('ogim-108681', 'Bridgeport Plant'), from: 'the Bridgeport gas plant' },
  'PRJ-USA-campo': { id: 'us-storage-campo-viejo', country: 'US', name: 'Campo Viejo Gas Plant', operator: 'Targa Resources', at: [-102.99117, 33.14992], place: EPA, from: 'the plant’s own gas processing' },
  'PRJ-USA-darkhorse': { id: 'us-storage-dark-horse', country: 'US', name: 'Dark Horse Treating Plant', operator: 'Enterprise Products Partners', at: [-103.28747, 32.13715], place: EPA, from: 'the plant’s own gas processing' },
  'PRJ-USA-redhills': { id: 'us-storage-red-hills', country: 'US', name: 'Red Hills Gas Plant', operator: 'Targa Resources', at: [-103.52141, 32.21043], place: EPA, plant: field('ogim-108989', 'Red Hills'), from: 'the plant’s own gas processing' },
  'PRJ-USA-shutecreek': { id: 'us-storage-shute-creek', country: 'US', name: 'Shute Creek', operator: 'ExxonMobil', at: [-110.09446, 41.887], place: EPA, from: 'processing natural gas from fields in Wyoming', note: 'Only the CO₂ stored at the plant. What it sells to oil fields, Rangely among them, is not in this figure.' },
  // its plan at the EPA (November 2026): CO₂ separated from Barnett gas by four plants in Montague County
  'PRJ-USA-spg-bowie': { id: 'us-storage-spg-bowie', country: 'US', name: 'SPG Bowie', operator: 'EOG Resources', at: [-97.67658, 33.53237], place: EPA, field: field('us-field-barnett-shale', 'Barnett Shale'), from: 'four plants that clean Barnett Shale gas' },
  // injection well 7-11-59-20W4, by scripts/petrinex.mjs dlsPoint
  'PRJ-CAN-quest': { id: 'ca-storage-quest', country: 'CA', name: 'Quest', operator: 'Shell Canada', at: [-112.84156, 54.05634], place: 'https://www.carbonstorage.io/storage/quest', plant: field('ogim-107609', 'Shell Scotford Upgrader'), from: 'making hydrogen at the Scotford oil sands upgrader' },
  'PRJ-CAN-glacier': { id: 'ca-storage-glacier', country: 'CA', name: 'Glacier Gas Plant', operator: 'Advantage Energy / Entropy', at: [-119.755, 55.554], place: ATLAS, plant: field('ogim-100761', 'Glacier'), from: 'the plant’s engines and its gas processing' },
  'PRJ-AUS-gorgon': { id: 'au-storage-gorgon', country: 'AU', name: 'Gorgon', operator: 'Chevron', at: [115.45, -20.79], place: ATLAS, plant: field('ogim-123532', 'Gorgon LNG Terminal'), field: field('au-field-gorgon', 'Gorgon'), from: 'the gas that the Gorgon LNG plant processes', note: 'The years are Australian financial years: 2024 is July 2024 to June 2025.' },
  'PRJ-AUS-moomba': { id: 'au-storage-moomba', country: 'AU', name: 'Moomba', operator: 'Santos', at: [140.206, -28.114], place: ATLAS, plant: field('ogim-99619', 'Moomba'), from: 'the Moomba gas plant' },
  'PRJ-QAT-qatar': { id: 'me-storage-qatar-lng', country: 'QA', name: 'Qatar LNG', operator: 'QatarEnergy LNG', at: [51.546, 25.891], place: ATLAS, field: field('me-field-north-field', 'North Field'), from: 'gas processing and LNG plants at Ras Laffan' },
  'PRJ-ITA-ravenna': { id: 'eu-storage-ravenna', country: 'IT', name: 'Ravenna', operator: 'Eni, with Snam', at: [12.349, 44.511], place: ATLAS, plant: field('ogim-108096', 'Casalborsetti'), field: field('eu-field-porto-corsini-w', 'Porto Corsini W'), from: 'the Casalborsetti gas plant', note: 'Stored in an emptied gas field offshore.' },
  'PRJ-CHN-enping': { id: 'asia-storage-enping-15-1', country: 'CN', name: 'Enping 15-1', operator: 'CNOOC', at: [113.476, 20.589], place: ATLAS, field: field('asia-field-enping-15-1', 'Enping 15-1'), from: 'the oil field’s own gas' },

  // ---- oil recovery -----------------------------------------------------------------------------------
  'PRJ-USA-denver': { id: 'us-storage-denver-unit', country: 'US', name: 'Denver Unit', operator: 'Occidental', at: [-102.81901, 33.00338], place: EPA, field: field('us-field-wasson-occidental-permian-oil-and-gas-asset', 'Wasson'), from: `pipelines in the Permian Basin, and ${REUSED}` },
  'PRJ-USA-hobbs': { id: 'us-storage-hobbs', country: 'US', name: 'Hobbs', operator: 'Occidental', at: [-103.14912, 32.68204], place: EPA, from: `pipelines in the Permian Basin, and ${REUSED}` },
  'PRJ-USA-ssa': { id: 'us-storage-seminole', country: 'US', name: 'Seminole San Andres', operator: 'Occidental', at: [-102.69343, 32.75473], place: EPA, field: field('us-field-seminole-san-andres-oxy-usa-oil-and-gas-asset', 'Seminole'), from: `pipelines in the Permian Basin, and ${REUSED}` },
  'PRJ-USA-wssa': { id: 'us-storage-west-seminole', country: 'US', name: 'West Seminole', operator: 'Occidental', at: [-102.65248, 32.72136], place: EPA, from: `pipelines in the Permian Basin, and ${REUSED}` },
  'PRJ-USA-sef': { id: 'us-storage-seminole-east', country: 'US', name: 'Seminole East', operator: 'Block T Petroleum', at: [-102.59166, 32.7338], place: EPA, from: `pipelines in the Permian Basin, and ${REUSED}`, natural: 'https://www.epa.gov/system/files/documents/2022-10/sefmrvplan.pdf' },
  'PRJ-USA-nbu': { id: 'us-storage-north-burbank', country: 'US', name: 'North Burbank', operator: 'CapturePoint', at: [-96.73257, 36.82491], place: EPA, from: 'the Coffeyville fertilizer plant in Kansas' },
  'PRJ-USA-farnworth': { id: 'us-storage-farnsworth', country: 'US', name: 'Farnsworth', operator: 'CapturePoint', at: [-101.026, 36.2653], place: EPA, from: 'the Arkalon ethanol plant in Kansas, and earlier a fertilizer plant in Texas' },
  'PRJ-USA-camrick': { id: 'us-storage-camrick', country: 'US', name: 'Camrick', operator: 'CapturePoint', at: [-100.8975, 36.521], place: EPA, from: `the Arkalon ethanol plant in Kansas, and ${REUSED}` },
  'PRJ-USA-booker': { id: 'us-storage-booker', country: 'US', name: 'Booker', operator: 'CapturePoint', at: [-100.5462, 36.458], place: EPA, from: `the Arkalon ethanol plant in Kansas, and ${REUSED}` },
  'PRJ-USA-petranova': { id: 'us-storage-west-ranch', country: 'US', name: 'West Ranch (Petra Nova)', operator: 'ENEOS Xplora', at: [-96.62646, 28.80207], place: EPA, from: `the W. A. Parish coal power plant, and ${REUSED}` },
  'PRJ-USA-rangely': { id: 'us-storage-rangely', country: 'US', name: 'Rangely', operator: 'Scout Energy Management', at: [-108.87681, 40.09751], place: EPA, field: field('us-field-rangely', 'Rangely'), from: `ExxonMobil’s Shute Creek gas plant, and ${REUSED}` },
  // the Dover 33 reef, one of ten or so in the county
  'PRJ-USA-otsego': { id: 'us-storage-otsego', country: 'US', name: 'Otsego County', operator: 'Core Energy', at: [-84.5631, 45.0396], place: 'https://www.shalexp.com/core-energy-llc', from: `plants that clean Antrim Shale gas, and ${REUSED}`, evenly: [2013, 2017], note: 'Several small oil fields; the marker is at one of them.' },
  // the register's figures end in 2022, and it names only Boundary Dam; both sources: https://wcap.ca/sustainability/co2-sequestration
  'PRJ-CAN-weyburn': { id: 'ca-storage-weyburn', country: 'CA', name: 'Weyburn-Midale', operator: 'Whitecap Resources', at: [-103.672, 49.488], place: ATLAS, field: field('ca-field-weyburn-midale-oil-pool', 'Weyburn Midale'), from: 'the Great Plains Synfuels plant in North Dakota, which makes gas from coal, and since 2014 also the Boundary Dam coal power plant', reviewed: 2026 },
  'PRJ-CAN-ACTL': { id: 'ca-storage-clive', country: 'CA', name: 'Clive', operator: 'Enhance Energy', at: [-113.403, 52.411], place: ATLAS, field: field('ca-field-clive', 'Clive'), from: 'the Sturgeon refinery and the Redwater fertilizer plant' },
  'PRJ-BRA-petrobras': { id: 'br-storage-santos-basin', country: 'BR', name: 'Santos Basin', operator: 'Petrobras', at: [-42.839, -25.398], place: ATLAS, field: field('br-field-tupi', 'Tupi'), from: 'the fields’ own oil and gas', note: 'All of Petrobras’ pre-salt fields in the basin together; the marker is at Tupi.' },
  'PRJ-CRO-croatia': { id: 'eu-storage-ivanic-zutica', country: 'HR', name: 'Ivanić and Žutica', operator: 'INA (MOL Group)', at: [16.3947, 45.7081], place: 'https://en.wikipedia.org/wiki/Ivani%C4%87-Grad', from: 'the Molve gas plant', says: 'The figure is the CO₂ pumped down. INA says that about 81 % of all it has pumped down since 2014 is stored.', note: 'Two oil fields; the marker is at the town of Ivanić-Grad.' },
  'PRJ-HUN-szank': { id: 'eu-storage-szank', country: 'HU', name: 'Szank', operator: 'MOL', at: [19.667, 46.554], place: 'https://en.wikipedia.org/wiki/Szank', from: 'natural gas production at the field' },
  'PRJ-CHN-shengli': { id: 'asia-storage-shengli', country: 'CN', name: 'Shengli', operator: 'Sinopec', at: [118.52, 37.489], place: ATLAS, field: field('asia-field-shengli', 'Shengli'), from: 'making hydrogen from coal at Qilu Petrochemical' },
  'PRJ-CHN-jilin': { id: 'asia-storage-jilin', country: 'CN', name: 'Jilin', operator: 'CNPC', at: [124.8253, 45.1419], place: 'https://en.wikipedia.org/wiki/Songyuan', field: field('asia-field-jilin', 'Jilin'), from: 'the Changling gas field', note: 'The marker is at the city of Songyuan, not at the wells.' },
  'PRJ-CHN-daqing-aonan': { id: 'asia-storage-daqing-aonan', country: 'CN', name: 'Daqing Aonan', operator: 'CNPC', at: [124.719, 46.837], place: ATLAS, field: field('asia-field-daqing', 'Daqing'), from: 'capture plants the source does not name' },
  'PRJ-CHN-huabei': { id: 'asia-storage-huabei', country: 'CN', name: 'Huabei', operator: 'CNPC', at: [116.03, 38.592], place: ATLAS, field: field('asia-field-huabei', 'Huabei'), from: 'Huabei Petrochemical' },
  'PRJ-CHN-liaohe': { id: 'asia-storage-liaohe', country: 'CN', name: 'Liaohe', operator: 'CNPC', at: [121.479, 41.241], place: ATLAS, field: field('asia-field-liaohe', 'Liaohe'), from: 'petrochemical plants and other industry' },
  'PRJ-CHN-tuha': { id: 'asia-storage-tuha', country: 'CN', name: 'Tuha', operator: 'CNPC', at: [90.5, 43.078], place: ATLAS, field: field('asia-field-tuha', 'Tuha'), from: 'capture plants the source does not name' },
  'PRJ-CHN-xinjiang': { id: 'asia-storage-xinjiang', country: 'CN', name: 'Xinjiang', operator: 'CNPC', at: [86.037, 46.025], place: ATLAS, field: field('asia-field-xinjiang', 'Xinjiang'), from: 'coal-fired plants in Xinjiang' },
  'PRJ-CHN-karamay': { id: 'asia-storage-karamay', country: 'CN', name: 'Karamay Dunhua', operator: 'Xinjiang Dunhua Oil Technology', at: [84.8892, 45.5799], place: 'https://en.wikipedia.org/wiki/Karamay', from: 'the methanol plant of Karamay Petrochemical', note: 'The marker is at the city of Karamay, not at the wells.' },
  'PRJ-CHN-yanchang': { id: 'asia-storage-yanchang', country: 'CN', name: 'Yanchang', operator: 'Shaanxi Yanchang Petroleum', at: [108.9128, 37.4231], place: 'https://www.geos.ed.ac.uk/sccs/project-info/605', from: 'coal chemical plants in Shaanxi' },
  // the end of the atlas's Haradh–Uthmaniya pipeline
  'PRJ-SAU-uthmaniyah': { id: 'me-storage-uthmaniyah', country: 'SA', name: '‘Uthmaniyah', operator: 'Saudi Aramco', at: [49.313, 25.179], place: ATLAS, field: field('me-field-ghawar', 'Ghawar'), from: 'the Hawiyah gas plant', says: 'The page the register names for this figure gives no tonnes, so read it as a rough size.' },
  'PRJ-UAE-adnoc': { id: 'me-storage-al-reyadah', country: 'AE', name: 'Al Reyadah', operator: 'ADNOC', at: [54.333, 24.061], place: ATLAS, field: field('me-field-rumaitha', 'Rumaitha'), from: 'the Emirates Steel plant in Abu Dhabi', says: 'The figure is what the plant can capture in a year, not what was pumped down.', note: 'Pumped into the Rumaitha and Bab fields; the marker is at Rumaitha.' },
};

const ETHANOL = 'CO₂ from an ethanol plant, not into an oil or gas field';
const COAL = 'CO₂ from coal, not into an oil or gas field';
const AIR = 'CO₂ taken from the air or bound in rock';
const GEOTHERMAL = 'CO₂ from geothermal power';
const ENDED = 'ended before 2022';
export const LEFT_OUT = {
  'PRJ-USA-blueflint': { why: ETHANOL },
  'PRJ-USA-redtrail': { why: ETHANOL },
  'PRJ-USA-illinois': { why: ETHANOL },
  'PRJ-USA-ibdp': { why: ETHANOL },
  'PRJ-USA-dgc': { why: COAL },
  'PRJ-CAN-aquistore': { why: COAL },
  'PRJ-ICE-carbfix': { why: GEOTHERMAL },
  'PRJ-NZL-ngawha': { why: GEOTHERMAL },
  'PRJ-ICE-orca': { why: AIR },
  'PRJ-ICE-mammoth': { why: AIR },
  'PRJ-OMN-hajar': { why: AIR },
  'PRJ-OMN-moringa': { why: AIR },
  'PRJ-AUS-otway': { why: 'a research site' },
  'PRJ-USA-exxonmobil-agg': { why: 'a company total, not a place; its sites are listed on their own' },
  'PRJ-CHN-shenhua': { why: `${COAL}, ${ENDED}` },
  'PRJ-JAP-tomakomal': { why: ENDED, ended: true },
  'PRJ-DZA-insalah': { why: ENDED, ended: true },
  'PRJ-CHN-caoshe': { why: ENDED, ended: true },
  'PRJ-CHN-jingbian': { why: ENDED, ended: true },
  'PRJ-CHN-ordos': { why: ENDED, ended: true },
  'PRJ-CHN-zhongyuan': { why: ENDED, ended: true },
  'PRJ-USA-airproducts': { why: ENDED, ended: true },
  'PRJ-USA-bellcreek': { why: ENDED, ended: true },
  'PRJ-USA-citronelle': { why: ENDED, ended: true },
  'PRJ-USA-cranfield': { why: ENDED, ended: true },
};
