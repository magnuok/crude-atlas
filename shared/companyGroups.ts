/**
 * Company names → company groups. Licensees, owners and operators come from a dozen sources, each naming
 * companies its own way ("Equinor Energy AS", "Equinor UK Limited", "Equinor Canada", "Statoil ASA"). A
 * group gathers the names of one company: a hand-made list for the large ones (with the subsidiaries whose
 * names do not say whose they are: XTO → ExxonMobil, Anadarko → Occidental …), and for everyone else the
 * name with legal suffixes stripped. Used by the tile build (scripts/build-tiles.mjs) and the app.
 */

export interface CompanyGroup {
  id: string;
  name: string;
}

/** First match wins – specific names before the generic ones (Aker BP before BP, Gazprom Neft before Gazprom). */
const NAMED: [id: string, name: string, match: RegExp][] = [
  ['aker-bp', 'Aker BP', /^aker bp\b/],
  ['equinor', 'Equinor', /\b(equinor|statoil)\b/],
  ['shell', 'Shell', /\bshell\b|^bg\b/],
  ['exxonmobil', 'ExxonMobil', /exxon|\besso\b|^xto\b|^mobil\b|^pioneer natural/],
  ['chevron', 'Chevron', /chevron(?! phillips)|texaco|^noble energy|^pdc (energy|permian)|^hess\b/],
  ['bp', 'BP', /^bpx?\b|^amoco\b/],
  ['totalenergies', 'TotalEnergies', /^total\s?energies|^total\b/],
  ['eni', 'Eni', /^eni\b|^agip\b/],
  ['conocophillips', 'ConocoPhillips', /conocophillips|^conoco\b|^burlington resources|^cog operating|^concho\b|^marathon oil/],
  ['occidental', 'Occidental', /^occidental|^oxy\b|^anadarko/],
  ['saudi-aramco', 'Saudi Aramco', /saudi arabian oil|aramco/],
  ['qatarenergy', 'QatarEnergy', /qatar\s?energy|qatar petroleum/],
  ['nioc', 'NIOC (Iran)', /national iranian oil|national iranian south|iranian offshore oil|^pars oil and gas|^nioc\b/],
  ['adnoc', 'ADNOC', /adnoc|abu dhabi national oil/],
  ['kpc', 'Kuwait Petroleum', /^kuwait (oil|petroleum|gulf oil)/],
  ['petrobras', 'Petrobras', /petrobras|petr[oó]leo brasileiro/],
  ['pemex', 'Pemex', /pemex|petr[oó]leos mexicanos/],
  ['pdvsa', 'PDVSA', /pdvsa|petr[oó]leos de venezuela/],
  ['gazprom-neft', 'Gazprom Neft', /gazprom\s?neft/],
  ['gazprom', 'Gazprom', /^gazprom\b/],
  ['rosneft', 'Rosneft', /rosneft/],
  ['lukoil', 'LUKOIL', /lukoil/],
  ['novatek', 'Novatek', /novatek/],
  ['sonatrach', 'Sonatrach', /sonatrach/],
  ['cnpc', 'CNPC / PetroChina', /petrochina|china national petroleum|^cnpc\b/],
  ['sinopec', 'Sinopec', /sinopec|china petroleum & chemical|china petrochemical/],
  ['cnooc', 'CNOOC', /cnooc|china national offshore oil/],
  ['petronas', 'Petronas', /petronas|petroliam nasional/],
  ['ongc', 'ONGC', /^ongc\b|oil and natural gas corp/],
  ['nnpc', 'NNPC', /^nnpc\b|nigerian national petroleum/],
  ['pertamina', 'Pertamina', /pertamina/],
  ['socar', 'SOCAR', /^socar\b|state oil company of azerbaijan/],
  ['kazmunaygas', 'KazMunayGas', /kazmunay/],
  ['woodside', 'Woodside', /^woodside\b/],
  ['santos', 'Santos', /^santos\b/],
  ['inpex', 'INPEX', /^inpex\b/],
  ['repsol', 'Repsol', /^repsol\b/],
  ['ecopetrol', 'Ecopetrol', /^ecopetrol\b/],
  ['petoro', 'Petoro', /^petoro\b/],
  ['var-energi', 'Vår Energi', /^v[åa]r energi\b/],
  ['harbour-energy', 'Harbour Energy', /^harbour energy|^premier oil/],
  ['apa', 'APA (Apache)', /^apa( corp)?$|^apache\b/],
  ['devon', 'Devon Energy', /^devon\b|^wpx energy/],
  ['eog', 'EOG Resources', /^eog\b/],
  ['omv', 'OMV', /^omv\b|^omv petrom/],
  ['wintershall-dea', 'Wintershall Dea', /^wintershall/],
  ['pttep', 'PTTEP', /^pttep|^ptt exploration/],
  ['cnrl', 'Canadian Natural Resources', /^canadian natural|^cnr international/],
  // Imperial Oil (Canada, 69.6 % ExxonMobil) – not the Australian Imperial Oil & Gas
  ['imperial-oil', 'Imperial Oil', /^imperial oil\b(?!\s*&)/],
];
export const GROUPS: { id: string; name: string; match: RegExp }[] = NAMED.map(([id, name, match]) => ({ id, name, match }));

const LEGAL =
  /[\s,]+(AS|ASA|A\/S|AB|Ltd\.?|Limited|Inc\.?|Corp\.?|Corporation|Co\.?|LLC|L\.L\.C\.|LP|L\.P\.|SA|S\.A\.|SpA|S\.p\.A\.|PLC|p\.l\.c\.|GmbH|BV|B\.V\.|NV|N\.V\.|AG|Pty|PJSC|JSC|SE)$/i;

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** @param {string} raw */
function clean(raw: string) {
  let n = raw.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  for (let prev = ''; prev !== n; ) {
    prev = n;
    n = n.replace(LEGAL, '').replace(/[\s,.;]+$/, '').trim();
  }
  return n;
}

const cache = new Map();

/**
 * The group a company name belongs to. Joint names ("Eni; Sonatrach", "Anadarko/Sonatrach/Eni") go to the
 * first company named.
 * @param {string} name
 * @returns {{ id: string, name: string }}
 */
export function groupOf(name: string): CompanyGroup {
  const key = name ?? '';
  let g = cache.get(key);
  if (g) return g;
  const first = clean(key.split(/\s*[;/]\s*/)[0] ?? '');
  const hit = GROUPS.find((x) => x.match.test(first.toLowerCase())) ?? GROUPS.find((x) => x.match.test(key.toLowerCase()));
  g = hit ? { id: hit.id, name: hit.name } : { id: slug(first), name: first };
  cache.set(key, g);
  return g;
}
