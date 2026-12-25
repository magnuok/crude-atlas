/**
 * The whole capacity of LNG plants. OGIM's list gives many plants with the capacity of one liquefaction train (or an
 * older, smaller figure); the rows here give the plant's, with the source. Applied together with the corrections in
 * scripts/facilityFixes.mjs when the tiles are built, and said on the plant (`fixNote`) beside what OGIM gives.
 *
 *   plant    OGIM id
 *   mtpa     million tonnes of LNG a year, or `mmcfd` where the source gives million cubic feet of gas a day
 *   trains   how many trains the figure is for, where the source says
 *   from     { label, url }
 *
 * A plant that OGIM gives in full (one train, or a small plant) needs no row. Plants under construction are given
 * with what is being built, not with later plans.
 */
export const MMCFD_PER_MTPA = 131.5; // as scripts/fetch-ogim.mjs

const offshoreTechnology = (page) => ({ label: 'Offshore Technology', url: `https://www.offshore-technology.com/marketdata/${page}/` });
const eia = (id) => ({ label: 'the US Energy Information Administration', url: `https://www.eia.gov/todayinenergy/detail.php?id=${id}` });
const wikipedia = (title) => ({ label: 'Wikipedia', url: `https://en.wikipedia.org/wiki/${title}` });
// Satu 3 × 2.8, Dua 3 × 3.2 and Train 9 (3.6) are OGIM's; Tiga is what is left of the complex's 29.3
const BINTULU = { label: 'Offshore Technology’s total for the Bintulu complex', url: 'https://www.offshore-technology.com/projects/petronas-bintulu-lng-complex-sarawak/' };

export const LNG_CAPACITY = [
  // Africa
  { plant: 'ogim-123416', mtpa: 20.9, trains: 13, from: offshoreTechnology('arzew-gl1z-lng-liquefaction-terminal-algeria') }, // GL1Z 8 + GL2Z 8.2 + GL3Z 4.7, a page each
  { plant: 'ogim-123430', mtpa: 4.5, trains: 1, from: wikipedia('List_of_LNG_terminals') },
  { plant: 'ogim-123443', mtpa: 7.2, trains: 2, from: { label: 'S&P Global', url: 'https://www.spglobal.com/energy/en/news-research/latest-news/lng/092325-egypts-idku-lng-terminal-exports-rare-cargo-amid-ongoing-import-reliance' } },
  { plant: 'ogim-123452', mtpa: 21.9, trains: 6, from: offshoreTechnology('nigeria-lng-liquefaction-terminal-nigeria') },
  { plant: 'ogim-123775', mtpa: 2.7, from: { label: 'Enerdata', url: 'https://www.enerdata.net/publications/daily-energy-news/gta-lng-project-senegal-and-mauritania-starts-commercial-operations.html' } },
  // Asia
  { plant: 'ogim-123461', mtpa: 7.6, trains: 5, from: offshoreTechnology('brunei-lng-liquefaction-terminal-brunei') },
  { plant: 'ogim-123474', mtpa: 11.3, trains: 4, from: offshoreTechnology('badak-lng-liquefaction-terminal-indonesia') },
  { plant: 'ogim-123486', mtpa: 11.4, trains: 3, from: offshoreTechnology('tangguh-lng-liquefaction-terminal-indonesia') },
  { plant: 'ogim-123497', mtpa: 8.4, trains: 3, from: BINTULU },
  { plant: 'ogim-123493', mtpa: 9.6, trains: 3, from: BINTULU },
  { plant: 'ogim-123500', mtpa: 7.7, trains: 2, from: BINTULU },
  { plant: 'ogim-123504', mtpa: 8.3, trains: 2, from: offshoreTechnology('png-lng-liquefaction-terminal-papua-new-guinea') },
  // Australia
  { plant: 'ogim-123527', mtpa: 9, trains: 2, from: offshoreTechnology('australia-pacific-lng-liquefaction-terminal-australia') },
  { plant: 'ogim-123530', mtpa: 7.8, trains: 2, from: wikipedia('List_of_LNG_terminals') },
  { plant: 'ogim-123532', mtpa: 15.6, trains: 3, from: offshoreTechnology('gorgon-lng-liquefaction-terminal-australia') },
  { plant: 'ogim-123535', mtpa: 8.9, trains: 2, from: offshoreTechnology('ichthys-lng-liquefaction-terminal-australia') },
  { plant: 'ogim-123537', mtpa: 16.9, trains: 5, from: offshoreTechnology('north-west-shelf-lng-liquefaction-terminal-australia') },
  { plant: 'ogim-123545', mtpa: 8.5, trains: 2, from: { label: 'Shell', url: 'https://reports.shell.com/investors-handbook/2019/integrated-gas/business-and-property/lng-and-gtl.html' } },
  { plant: 'ogim-123547', mtpa: 8.9, trains: 2, from: offshoreTechnology('wheatstone-lng-liquefaction-terminal-australia') },
  // Russia
  { plant: 'ogim-123679', mtpa: 9.6, trains: 2, from: offshoreTechnology('sakhalin-2-lng-liquefaction-terminal-russia') },
  { plant: 'ogim-123684', mtpa: 17.4, trains: 4, from: offshoreTechnology('yamal-lng-liquefaction-terminal-russia') },
  { plant: 'ogim-123689', mtpa: 13.2, trains: 2, from: { label: 'Bellona', url: 'https://bellona.org/?p=38498' } }, // two of three trains are built, 6.6 each
  { plant: 'ogim-123797', mtpa: 1.5, trains: 2, from: { label: 'LNG Prime', url: 'https://lngprime.com/asia/gazprom-hits-portovaya-lng-production-milestone/82712' } },
  // the Middle East
  { plant: 'ogim-123741', mtpa: 10.4, trains: 3, from: { label: 'Zawya', url: 'https://www.zawya.com/en/economy/gcc/oman-lng-exports-reach-119mln-tonnes-knh746kc' } },
  { plant: 'ogim-123745', mtpa: 9.9, trains: 3, from: offshoreTechnology('qatargas-i-lng-liquefaction-terminal-qatar') },
  { plant: 'ogim-123748', mtpa: 15.6, trains: 2, from: { label: 'QatarEnergy LNG', url: 'https://www.qatarenergylng.qa/Operations/LNG-trains' } },
  { plant: 'ogim-123752', mtpa: 6.6, trains: 2, from: offshoreTechnology('ras-laffan-i-lng-liquefaction-terminal-qatar') },
  { plant: 'ogim-123754', mtpa: 14.1, trains: 3, from: offshoreTechnology('ras-laffan-ii-lng-liquefaction-terminal-qatar') },
  { plant: 'ogim-123757', mtpa: 15.6, trains: 2, from: offshoreTechnology('ras-laffan-iii-lng-liquefaction-terminal-qatar') },
  { plant: 'ogim-123831', mtpa: 32, trains: 4, from: { label: 'Enerdata', url: 'https://www.enerdata.net/publications/daily-energy-news/qatarenergy-plans-start-north-field-east-lng-production-mid-2027.html' } },
  { plant: 'ogim-123734', mtpa: 10.8, trains: 2, from: { label: 'Argus', url: 'https://www.argusmedia.com/en/news/2488305-iran-says-progress-on-revived-lng-project-near-50pc' } },
  { plant: 'ogim-123759', mtpa: 6, trains: 3, from: { label: 'ADNOC Gas', url: 'https://adnocgas.ae/en/our-operations/lng' } },
  { plant: 'ogim-123764', mtpa: 6.7, trains: 2, from: wikipedia('Yemen_LNG') },
  // the Americas
  { plant: 'ogim-123729', mtpa: 14.8, trains: 4, from: wikipedia('Atlantic_LNG') },
  { plant: 'ogim-123550', mtpa: 14, trains: 2, from: { label: 'Enerdata', url: 'https://www.enerdata.net/publications/daily-energy-news/lng-canada-14-mtyear-begins-production-second-train.html' } },
  { plant: 'ogim-123346', mtpa: 10, from: { label: 'the US Department of Energy', url: 'https://www.energy.gov/sites/default/files/2023-11/Attachment%2040.pdf' } },
  { plant: 'ogim-123364', mtpa: 13.5, trains: 3, from: offshoreTechnology('cameron-export-lng-liquefaction-terminal-the-us') },
  { plant: 'ogim-123368', mmcfd: 3100, from: eia(68144) },
  { plant: 'ogim-123380', mmcfd: 380, trains: 10, from: { label: 'the US Federal Energy Regulatory Commission', url: 'https://www.ferc.gov/sites/default/files/2026-09/LNG%20Maps%20for%20the%20Web%20%282026-09-22%29%20-%20Exports.pdf' } },
  { plant: 'ogim-123392', mtpa: 15, trains: 3, from: { label: 'the US Federal Energy Regulatory Commission’s count of trains', url: 'https://www.ferc.gov/sites/default/files/2026-09/LNG%20Maps%20for%20the%20Web%20%282026-09-22%29%20-%20Exports.pdf' } },
  { plant: 'ogim-123403', mtpa: 13, trains: 2, from: { label: 'ConocoPhillips', url: 'https://globallng.conocophillips.com/port-arthur-lng/' } },
  { plant: 'ogim-123405', mtpa: 30, trains: 5, from: { label: 'NextDecade', url: 'https://www.next-decade.com/wp-content/uploads/2026/08/ND-RGLNG-Fast-Facts-8-3-2026.pdf' } },
  { plant: 'ogim-123409', mmcfd: 3600, from: eia(68144) },
  { plant: 'ogim-123415', mmcfd: 2600, from: eia(67564) },
];

const BY_PLANT = new Map(LNG_CAPACITY.map((r) => [r.plant, r]));
const WORDS = { 2: 'both', 3: 'all three', 4: 'all four', 5: 'all five', 6: 'all six' };
const fmtInt = (n) => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
const round1 = (n) => Math.round(n * 10) / 10;

const mtpaOf = (r) => r.mtpa ?? round1(r.mmcfd / MMCFD_PER_MTPA);

/** The capacity as OGIM's plants have it, from `mtpa` or `mmcfd`. */
export const lngCapacityText = (r) => `${fmtInt(r.mmcfd ?? r.mtpa * MMCFD_PER_MTPA)} MMcf/d (≈ ${mtpaOf(r)} Mt/yr LNG)`;

/** The plant with its whole capacity; other facilities come back as they are. */
export function withLngCapacity(p) {
  const r = BY_PLANT.get(p.id);
  if (!r) return p;
  const whole = r.trains > 1 ? `The capacity is for ${WORDS[r.trains] ?? `all ${r.trains}`} trains together` : 'The capacity is the whole plant’s';
  const was = /≈ ([\d.]+) Mt\/yr/.exec(p.capacity ?? '')?.[1];
  const note = `${whole}, from ${r.from.label}${was ? `; OGIM gives ${was} Mt/yr` : ''}.`;
  return { ...p, capacity: lngCapacityText(r), fixNote: p.fixNote ? `${p.fixNote} ${note}` : note };
}
