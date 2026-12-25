/**
 * The fields that send gas to LNG plants, kept by hand: no open register says so outside Norway. One row per plant (or
 * per group of plants fed alike), with the page that names the fields. What a row can hold: scripts/plantFields.mjs.
 *
 * Left out: plants that take gas from a national grid or hundreds of small fields (United States, Canada, Mexico,
 * Egypt, Trinidad), and plants whose fields the atlas does not have (Cameroon).
 */
const wikipedia = (title) => ({ label: 'Wikipedia', url: `https://en.wikipedia.org/wiki/${title}` });
const offshoreTechnology = (page) => ({ label: 'Offshore Technology', url: `https://www.offshore-technology.com/${page}/` });
const offshoreMagazine = (page) => ({ label: 'Offshore magazine', url: `https://www.offshore-mag.com/${page}` });
// what the profiles of all three older plants at Bintulu name; Bakong, Gorek and Larak are the fields of block SK408
const BINTULU = ['asia-field-b-15', 'asia-field-bakong', 'asia-field-gorek', 'asia-field-larak', 'asia-field-pegaga', 'asia-field-kebabangan'];
const bintulu = (plant) => offshoreTechnology(`marketdata/mlng-${plant}-lng-liquefaction-terminal-malaysia`);

export const PLANT_FEEDS = [
  // Norway: Snøhvit is the one field behind Melkøya
  { plant: 'no-facility-363441', fields: ['no-field-2053062'], whole: true, from: { label: 'Norwegian Offshore Directorate', url: 'https://factpages.sodir.no/en/field/pageview/all/2053062' } },

  // Australia
  { plant: 'ogim-123532', fields: ['au-field-gorgon-l100000313066', 'au-field-jansz-io'], from: [offshoreTechnology('data-insights/gorgon-lng-liquefaction-terminal-australia'), wikipedia('Gorgon_gas_project')] },
  { plant: 'ogim-123547', fields: ['au-field-wheatstone-iago', 'au-field-julimar-brunello'], from: offshoreTechnology('projects/wheatstone') },
  { plant: 'ogim-123542', fields: ['au-field-pluto-lng', 'au-field-xena', 'au-field-pyxis'], from: [offshoreTechnology('projects/pluto'), offshoreMagazine('regional-reports/australia-new-zealand/article/14270311/karratha-complex-receiving-pluto-fields-gas')] },
  { plant: 'ogim-123537', fields: ['au-field-perseus', 'au-field-goodwyn', 'au-field-north-rankin', 'au-field-goodwyn-gh'], from: wikipedia('North_West_Shelf_Project') },
  { plant: 'ogim-123535', fields: ['au-field-ichthys'], whole: true, from: wikipedia('Ichthys_gas_field') },
  { plant: 'ogim-123529', fields: ['au-field-barossa'], whole: true, from: offshoreTechnology('newsletters/santos-dispatches-inaugural-barossa-lng-cargo-to-japan-from-darwin') },
  { plant: 'ogim-123544', fields: ['au-field-prelude'], whole: true, from: wikipedia('Prelude_FLNG') },
  { plant: 'ogim-123530', fields: ['au-field-fairview', 'au-field-roma-santos', 'au-field-arcadia', 'au-field-scotia'], from: offshoreTechnology('marketdata/gladstone-lng-liquefaction-terminal-australia') },
  { plant: 'ogim-123545', fields: [{ operator: /^QGC\b/, region: 'au' }], note: 'QGC, which runs the plant, supplies it from its coal seam gas fields.', from: offshoreTechnology('projects/queenslandcurtislng') },
  { plant: 'ogim-123527', fields: ['au-field-aplng'], note: 'APLNG stands for all the coal seam gas fields of the project.', from: offshoreTechnology('projects/australia-pacific-lng') },

  // Papua New Guinea
  { plant: 'ogim-123504', fields: ['au-field-hides'], from: wikipedia('Natural_gas_in_Papua_New_Guinea') },

  // Russia
  { plant: 'ogim-123679', fields: ['cis-field-lunskoye', 'cis-field-piltun-astokhskoye'], from: wikipedia('Sakhalin-II') },
  { plant: 'ogim-123684', fields: ['cis-field-yuzhno-tambeyskoye'], whole: true, from: wikipedia('Yamal_LNG') },

  // Asia
  { plant: 'ogim-123486', fields: ['asia-field-tangguh-block', 'asia-field-vorwata'], note: 'Vorwata is part of the Tangguh block.', from: offshoreTechnology('projects/tangguh-expansion-project-papua-barat') },
  { plant: 'ogim-123483', fields: ['asia-field-senoro-toili-block', 'asia-field-matindok-block'], from: offshoreTechnology('projects/donggi-senoro') },
  { plant: 'ogim-123461', fields: ['asia-field-champion', 'asia-field-southwest-ampa', 'asia-field-maharaja-lela-jamalulalam'], from: offshoreTechnology('marketdata/brunei-lng-liquefaction-terminal-brunei') },
  { plant: 'ogim-123489', fields: ['asia-field-kebabangan'], from: offshoreMagazine('production/article/16790426/petronas-relocates-flng-vessel-offshore-sabah') },
  { plant: 'ogim-123490', fields: ['asia-field-rotan'], from: offshoreMagazine('production/article/14200154/rotan-gas-field-flng-vessel-delivers-first-lng-cargo-offshore-sabah') },
  // block SK8, which the third plant's profile also names, is not in the atlas
  { plant: 'ogim-123497', fields: [...BINTULU, 'asia-field-rosmari-marjoram'], from: bintulu('satu') },
  { plant: 'ogim-123493', fields: [...BINTULU, 'asia-field-mlng-dua'], note: 'MLNG Dua stands for the fields developed for this plant, such as M3, M4 and B11.', from: [bintulu('dua'), { label: 'Global Energy Monitor', url: 'https://www.gem.wiki/MLNG_Dua_Gas_Project_(Malaysia)' }] },
  { plant: 'ogim-123500', fields: [...BINTULU, 'asia-field-rosmari-marjoram', 'asia-field-sk10'], from: bintulu('tiga') },
  // Bintulu's ninth train: the only one of the four that Eneos owns part of
  { plant: 'ogim-123496', fields: ['asia-field-kasawari', 'asia-field-nc3', 'asia-field-nc8'], from: offshoreTechnology('projects/kasawari-gas-development-project') },

  // Africa
  { plant: 'ogim-123452', fields: ['af-field-gbaran-ubie-phase-2-gas-phase', 'af-field-forcados-yokri', 'af-field-akpo', 'af-field-soku', 'af-field-bonga'], from: offshoreTechnology('data-insights/nigeria-lng-liquefaction-terminal-nigeria') },
  { plant: 'ogim-123445', fields: ['af-field-alba'], from: offshoreTechnology('projects/bioko-lng') },
  { plant: ['ogim-123864', 'ogim-123886'], fields: ['af-field-nene-marine', 'af-field-litchendjili'], from: offshoreTechnology('projects/congo-lng-project') },
  { plant: 'ogim-123437', fields: ['af-field-quiluma-maboqueiro'], note: 'The plant was built for gas that comes up with the oil of offshore blocks 14, 15, 17 and 18.', from: wikipedia('Angola_LNG') },
  { plant: 'ogim-123451', fields: ['af-field-coral-coral-south'], whole: true, from: offshoreTechnology('projects/coral-south-flng') },
  { plant: 'ogim-123775', fields: ['af-field-greater-tortue-ahmeyim'], from: { label: 'Offshore Technology', url: 'https://www.offshore-technology.com/?p=158600' } },

  // Middle East
  { plant: 'ogim-123759', fields: ['me-field-umm-shaif', 'me-field-lower-zakum', 'me-field-abu-al-bukhoosh'], from: offshoreTechnology('marketdata/abu-dhabi-lng-liquefaction-terminal-the-uae') },
  { plant: 'ogim-123741', fields: ['me-field-khazzan', 'me-field-saih-rawl', 'me-field-barik', 'me-field-saih-nihayda'], from: [wikipedia('Oman_LNG'), { label: 'Oman Observer', url: 'https://www.omanobserver.om/ampArticle/77639' }] },
  { plant: ['ogim-123745', 'ogim-123748', 'ogim-123752', 'ogim-123754', 'ogim-123757', 'ogim-123831', 'me-facility-qatargas-3', 'me-facility-qatargas-4'], fields: ['me-field-north-field'], from: wikipedia('QatarEnergy_LNG') },

  // South America: block 88 of Camisea is kept for Peru itself
  { plant: 'ogim-123727', fields: ['sa-field-pagoreni-56'], from: wikipedia('Camisea_Gas_Project') },
];
