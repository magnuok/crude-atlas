/**
 * Company names → company groups. Licensees, owners and operators come from a dozen sources, each naming
 * companies its own way ("Equinor Energy AS", "Equinor UK Limited", "Equinor Canada", "Statoil ASA"). A
 * group gathers the names of one company: a hand-made list for the large ones (with the subsidiaries whose
 * names do not say whose they are: XTO → ExxonMobil, RN-Yuganskneftegaz → Rosneft …, and the companies merged
 * into them), and for everyone else the name without legal suffixes and without the words for a unit or a
 * country ("Talos Energy Offshore LLC" → Talos Energy). Used by the tile build (scripts/build-tiles.mjs) and the app.
 *
 * A new source brings new names: the data check (scripts/check-data.mjs, `splitCompanies`) lists those that look
 * like one company under two names, from the names and from who owns the fields a company operates.
 */

export interface CompanyGroup {
  id: string;
  name: string;
}

/** First match wins – specific names before the generic ones (Aker BP before BP, Gazprom Neft before Gazprom). */
const NAMED: [id: string, name: string, match: RegExp][] = [
  ['aker-bp', 'Aker BP', /^aker bp\b/],
  ['equinor', 'Equinor', /\b(equinor|statoil)\b/],
  ['shell', 'Shell', /\bshell\b|^bg\b|^swepi\b|^qgc\b/],
  ['exxonmobil', 'ExxonMobil', /exxon|\besso\b|^xto\b|^mobil\b|^pioneer natural/],
  ['chevron', 'Chevron', /chevron(?! phillips)|texaco|^noble energy|^pdc (energy|permian)|^great western operating|^hess\b/],
  ['bp', 'BP', /^bpx?\b|^amoco\b/],
  ['totalenergies', 'TotalEnergies', /^total\s?energies|^total\b|^sapuraomv|^tep (barnett|jack|anchor)\b/],
  ['eni', 'Eni', /^eni\b|^agip\b|^nigerian agip exploration/],
  ['conocophillips', 'ConocoPhillips', /conocophillips|^conoco\b|^burlington resources|^cog operating|^concho\b|^marathon oil|^pdeh\b/],
  ['occidental', 'Occidental', /^occidental|^oxy(rock)?\b|^anadarko|^kerr[ -]?mcgee/],
  ['saudi-aramco', 'Saudi Aramco', /saudi arabian oil|aramco/],
  ['qatarenergy', 'QatarEnergy', /qatar\s?energy|qatar petroleum/],
  ['nioc', 'NIOC (Iran)', /national iranian oil|national iranian south|iranian offshore oil|^pars oil and gas|^nioc\b|^iranian central oil fields|^(karoon|marun|maroun|aghajari|gachsaran|masjed soleyman|arvandan|south zagros|west|east) oil and gas( production)?$/],
  ['adnoc', 'ADNOC', /adnoc|abu dhabi national oil/],
  ['kpc', 'Kuwait Petroleum', /^kuwait (oil|petroleum|gulf oil)|^kufpec\b/],
  ['petrobras', 'Petrobras', /petrobras|petr[oó]leo brasileiro/],
  ['pemex', 'Pemex', /pemex|petr[oó]leos mexicanos/],
  ['pdvsa', 'PDVSA', /pdvsa|petr[oó]leos de venezuela|^petrocede[nñ]o/],
  ['gazprom-neft', 'Gazprom Neft', /ga[sz]prom\s?neft/],
  ['gazprom', 'Gazprom', /^gazprom\b/],
  ['rosneft', 'Rosneft', /rosneft|^rn-|^(jsc )?(samotlorneftegaz|rospan|bashneft|tyumenneftegaz|verkhnechonskneftegaz|sibneftegaz|nk kondaneft|sorovskneft|east siberian oil and gas)/],
  ['lukoil', 'LUKOIL', /lukoil|^tpp (kogalym|langepas|povkh|pokachev|uray)/],
  ['novatek', 'Novatek', /novatek/],
  ['sonatrach', 'Sonatrach', /sonatrach/],
  ['cnpc', 'CNPC / PetroChina', /petrochina|china national petroleum|^cnpc\b|^daqing oilfield|^china petroleum and natural gas group/],
  ['sinopec', 'Sinopec', /sinopec|china petroleum & chemical|china petrochemical|^karakudukmunai/],
  ['cnooc', 'CNOOC', /cnooc|china national offshore oil/],
  ['petronas', 'Petronas', /petronas|petroliam nasional|^pc (jda|north madura|\(skr\))/],
  ['ongc', 'ONGC', /^ongc\b|oil and natural gas corp/],
  ['nnpc', 'NNPC', /^nnpc\b|nigerian national petroleum/],
  ['pertamina', 'Pertamina', /pertamina/],
  ['socar', 'SOCAR', /^socar\b|state oil company of azerbaijan|^oil rocks ogpd|^28 may ogp?d/],
  ['kazmunaygas', 'KazMunayGas', /kazmunay|^(ozen|emba)munaigas/],
  ['woodside', 'Woodside', /^woodside\b/],
  ['santos', 'Santos', /^santos\b/],
  ['inpex', 'INPEX', /^inpex\b/],
  ['repsol', 'Repsol', /^repsol\b/],
  ['ecopetrol', 'Ecopetrol', /^ecopetrol\b|^hocol\b/],
  ['petoro', 'Petoro', /^petoro\b/],
  ['var-energi', 'Vår Energi', /^v[åa]r energi\b/],
  ['harbour-energy', 'Harbour Energy', /^harbour energy|^premier oil/],
  ['apa', 'APA (Apache)', /^apa( corp| \(apache\))?$|^apache\b/],
  ['devon', 'Devon Energy', /^devon\b|^wpx energy|^coterra\b|^cimarex\b|^felix energy/],
  ['eog', 'EOG Resources', /^eog\b/],
  ['omv', 'OMV', /^omv\b|^ovm petrom/],
  ['wintershall-dea', 'Wintershall Dea', /^wintershall/],
  ['pttep', 'PTTEP', /^pttep|^ptt exploration/],
  ['cnrl', 'Canadian Natural Resources', /^canadian natural|^cnr international/],
  // North America: the company after the mergers, with those it took over
  ['expand-energy', 'Expand Energy', /^expand (energy|operating)|^chesapeake (operating|appalachia|energy)|^swn production|^southwestern (energy|production)|^indigo minerals|^gep haynesville|^vine oil & gas|^chief oil & gas/],
  ['sm-energy', 'SM Energy', /^sm energy|^civitas\b|^extraction oil & gas|^crestone peak|^bonanza creek|^highpoint operating/],
  ['crescent-energy', 'Crescent Energy', /^crescent energy|^silverbow|^vital energy|^javelin energy|^contango\b/],
  ['chord-energy', 'Chord Energy', /^chord energy|^oasis petroleum|^whiting (oil|petroleum)|^enerplus/],
  ['permian-resources', 'Permian Resources', /^permian resources|^earthstone\b/],
  ['diamondback-energy', 'Diamondback Energy', /^diamondback\b|^endeavor energy resources/],
  ['california-resources', 'California Resources', /^california resources|^aera energy|^berry( petroleum)?\b|^thums\b/],
  ['cenovus-energy', 'Cenovus Energy', /^cenovus\b|^husky (oil|energy)|^meg energy/],
  ['suncor-energy', 'Suncor Energy', /^suncor\b/],
  ['ovintiv', 'Ovintiv', /^ovintiv\b|^encana\b|^newfield (operating|exploration)/],
  ['murphy-oil', 'Murphy Oil', /^murphy (oil|expl)/],
  ['mewbourne', 'Mewbourne', /^mewbourne\b/],
  ['hilcorp-energy', 'Hilcorp Energy', /^hilcorp\b/],
  ['snyder', 'Snyder Associated', /^snyder (brothers|bros|associated)/],
  ['eqt', 'EQT', /^eqt\b|^rice drilling|^olympus energy/],
  ['national-fuel-gas', 'National Fuel Gas (Seneca)', /^national fuel gas|^seneca resources/],
  ['cnx-resources', 'CNX Resources', /^cnx\b|^wcaa upstream/],
  ['comstock-resources', 'Comstock Resources', /^comstock\b/],
  ['matador-resources', 'Matador Resources', /^matador (resources|production)/],
  ['diversified-energy', 'Diversified Energy', /^diversified (energy|production)|^unbridled resources/],
  ['lewis-energy', 'Lewis Energy', /^lewis (energy|petro)/],
  // Surge Energy US (Texas) – not the Canadian Surge Energy
  ['surge-energy-us', 'Surge Energy US', /^surge (energy us|operating)/],
  ['silver-hill-energy', 'Silver Hill Energy', /^silver hill\b/],
  ['fasken', 'Fasken', /^fasken\b/],
  ['riley-permian', 'Riley Permian', /^riley (exploration )?permian/],
  ['presidio-petroleum', 'Presidio Petroleum', /^presidio (production|petroleum)|^rr?p operating$/],
  ['nextera-energy', 'NextEra Energy', /^nextera\b/],
  ['tokyo-gas', 'Tokyo Gas', /^tokyo gas|^tgnr\b/],
  ['osaka-gas', 'Osaka Gas', /^osaka gas|^sabine energy/],
  ['llog', 'LLOG', /^llog\b/],
  ['ogog', 'OGOG', /^ogog\b/],
  ['verdun-oil', 'Verdun Oil', /^verdun oil/],
  ['exco', 'Exco', /^exco\b/],
  ['hunt-oil', 'Hunt Oil', /^hunt (oil|consolidated)/],
  ['geosouthern-energy', 'GeoSouthern Energy', /^geosouthern\b/],
  ['beacon-offshore', 'Beacon Offshore', /^beacon (offshore|growthco)/],
  ['westlawn', 'Westlawn', /^westlawn\b/],
  ['formentera', 'Formentera', /^formentera\b/],
  ['eqv-operating', 'EQV Operating', /^eqv\b/],
  ['high-river-resources', 'High River Resources', /^high river res/],
  ['petro-hunt', 'Petro-Hunt', /^petro-hunt\b/],
  ['lime-rock-resources', 'Lime Rock Resources', /^lime rock resources/],
  // Europe
  ['galp', 'Galp', /^galp\b/],
  ['ithaca-energy', 'Ithaca Energy', /^ithaca\b/],
  ['vermilion-energy', 'Vermilion Energy', /^vermilion (energy|exploration)/],
  ['vitol', 'Vitol', /^vitol\b|^vtx energy/],
  ['orlen', 'ORLEN', /\borlen\b|^polskie g[oó]rnictwo naftowe|^pgnig\b|\blotos\b/],
  ['dno', 'DNO', /^dno\b/],
  ['kistos', 'Kistos', /^kistos\b/],
  ['mol', 'MOL', /^mol (magyar|pakistan|group|norge|plc)|^mol$/],
  ['taqa', 'TAQA', /^taqa\b|^abu dhabi national energy/],
  ['tullow-oil', 'Tullow Oil', /^tullow\b/],
  ['neo-next', 'NEO NEXT+ Energy', /^neo next/],
  // Africa, the Middle East, the CIS and Asia
  ['oando', 'Oando', /^oando\b|^nigerian agip oil/],
  ['seplat-energy', 'Seplat Energy', /^seplat\b/],
  ['sonangol', 'Sonangol', /^sonangol\b/],
  ['national-oil', 'National Oil (Libya)', /^national oil( \(libya\)| corp)?$|^sirte oil|^arabian gulf oil/],
  ['khalda-petroleum', 'Khalda Petroleum', /^khalda\b/],
  ['newcross', 'Newcross', /^newcross\b/],
  ['azule-energy', 'Azule Energy', /^azule\b/],
  ['bw-energy', 'BW Energy', /^bw (energy|kudu)/],
  ['bapco-energies', 'Bapco Energies', /^bapco\b|^tatweer petroleum|^nogaholding/],
  // OQ Exploration and Production has its own shareholders, like Gazprom Neft
  ['oqep', 'OQ Exploration and Production', /^oq exploration/],
  ['hkn-energy', 'HKN Energy', /^hkn\b/],
  ['mubadala', 'Mubadala', /^mubadala\b/],
  ['united-energy-group', 'United Energy Group', /^united energy group|^kuwait energy/],
  ['khafji-joint-operations', 'Khafji Joint Operations', /khafji joint operations/],
  ['bapetco', 'Badr Petroleum (BAPETCO)', /bapetco/],
  ['tatneft', 'Tatneft', /tatneft|^ngdu (elkhov|bavly|nurlat|almetyev|leninogorsk|jalil|aznakay)/],
  ['slavneft', 'Slavneft', /slavneft/],
  ['neftisa', 'Neftisa', /^(nk )?neftisa|^belkamneft/],
  ['nnk', 'NNK', /^nnk(-|$)|^nezavisimaya neftegazovaya/],
  ['ink', 'INK (Irkutsk Oil)', /^ink\b|^irkutsk oil/],
  ['petrobangla', 'Petrobangla', /^bangladesh (oil, gas|gas fields|petroleum exploration)|^sylhet gas fields|^petrobangla/],
  ['medcoenergi', 'MedcoEnergi', /^(pt )?medco/],
  ['energi-mega-persada', 'Energi Mega Persada', /^(pt )?energi mega persada|^emp (bentu|exploration|malacca)/],
  ['mitsui', 'Mitsui', /^mitsui( &| e&p|$)/],
  ['hibiscus-petroleum', 'Hibiscus Petroleum', /^hibiscus (petroleum|oil & gas)/],
  ['arrow-energy', 'Arrow Energy', /^arrow (energy|csg|\(|daandine|tipton)/],
  ['bridgeport', 'Bridgeport', /^bridgeport \(/],
  ['idemitsu', 'Idemitsu', /^idemitsu\b/],
  ['searah', 'Searah', /^searah\b/],
  // Latin America
  ['pluspetrol', 'Pluspetrol', /^plus\s?petrol/],
  ['ypfb', 'YPFB', /^ypfb\b/],
  ['techint', 'Techint (Tecpetrol)', /^techint\b|^tecpetrol/],
  ['perenco', 'Perenco', /^perenco\b/],
  ['enap', 'ENAP', /^enap\b|^empresa nacional del petr[oó]leo/],
  ['gran-tierra-energy', 'Gran Tierra Energy', /^gran tierra/],
  ['pecom', 'Pecom', /^pecom\b/],
  ['fluxus', 'Fluxus', /^fluxus\b/],
  ['geopark', 'GeoPark', /^geopark\b/],
  ['karoon-energy', 'Karoon Energy', /^karoon( energy)?$/],
  ['genel-energy', 'Genel Energy', /^genel\b/],
  // Imperial Oil (Canada, 69.6 % ExxonMobil) – not the Australian Imperial Oil & Gas
  ['imperial-oil', 'Imperial Oil', /^imperial oil\b(?!\s*&)/],
];
export const GROUPS: { id: string; name: string; match: RegExp }[] = NAMED.map(([id, name, match]) => ({ id, name, match }));

const LEGAL =
  /[\s,]+(AS|ASA|A\/S|AB|Ltd\.?|Limited|Inc\.?|Corp\.?|Corporation|Co\.?|LLC|L\.L\.C\.|LP|L\.P\.|SA|S\.A\.|SpA|S\.p\.A\.|PLC|p\.l\.c\.|GmbH|BV|B\.V\.|NV|N\.V\.|AG|Pty|PJSC|JSC|CJSC|SE|SAB de CV|SA de CV|SAU|SRL|SARL|SAOG|SAOC|BSC|KSCP|Bhd|Sdn|Tbk|KK|Ltda|Zrt|Nyrt|sucursal( \w+)?|&)$/i;

/** The end of a name that says which unit of a company it is, or where it works. */
const UNIT = /\s+(operating|op|(oper(at)?ing )?company|e\s?&\s?p|management|marketing|holdings?|offshore|upstream)$/i;
const PLACE =
  /(?<!\b(?:of|the|de|du|del|d[ao]))\s+(\([^()]*\)|usa?|u\.s\.(a\.)?|uk|united kingdom|canada|norge|norway|nederland|(the )?netherlands|deutschland|germany|ireland|romania|colombia|argentina|per[uú]|ecuador|venezuela|bra[sz]il|m[eé]xico|egypt|nigeria|ghana|gabon|congo|angola|algeria|libya|tunisia|iraq|malaysia|indonesia|thailand|vietnam|australia|china|india|pakistan|yemen|louisiana)$/i;
/** Words that do not tell companies apart: a name of only these is left as it is ("Oil India", "National Petroleum (Jordan)"). */
const COMMON = new Set(
  ('oil gas petroleum energy resources resource natural and of the de du et y & exploration production development company corporation group holding holdings operating national state general central international ' +
    'united first new north south east west northern southern eastern western gulf black blue red green white joint venture nile arab arabian iranian iraqi egyptian syrian chinese china india pakistan bangladesh brunei ' +
    'kuwait nigerian government ministry atlantic pacific continental global american african africa europe european asia offshore onshore upstream hydrocarbons petroleos petroleo petrolera empresa compagnie nationale société fields field groupement zao').split(' '),
);
/** What is left must still read as a company: "Talos Energy", not "Cuu Long Joint" or "Empire New" (Mexico). */
const COMPLETE = /\s(energy|energ[ií]a|resources|petroleum|petr[oó]leo|oil|gas|exploration|e\s?&\s?p|partners|operating|management|corp)$/i;
export const distinctive = (n: string) => n.toLowerCase().split(/[\s,()-]+/).some((w) => w.length > 1 && !COMMON.has(w));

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

/** "Talos Energy Offshore" → "Talos Energy"; "Cox Operating" stays: a single word is too little to go by. */
function withoutUnit(name: string) {
  let n = name;
  for (let prev = ''; prev !== n; ) {
    prev = n;
    const place = clean(n.replace(PLACE, ''));
    if (place !== n && COMPLETE.test(place) && distinctive(place)) n = place;
    const unit = clean(n.replace(UNIT, ''));
    if (unit !== n && COMPLETE.test(unit) && distinctive(unit) && !/\s(oil|gas|petroleum) company$/i.test(n)) n = unit;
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
  if (hit) g = { id: hit.id, name: hit.name };
  else {
    const n = withoutUnit(first);
    g = { id: slug(n), name: n };
  }
  cache.set(key, g);
  return g;
}

/**
 * The company behind an id from an old link or a saved company: "suncor" → Suncor Energy, "coterra-energy" → Devon.
 * (An id is the name in lower case with dashes, so the rules above can read it.)
 */
export function currentCompany(id: string): CompanyGroup {
  const known = GROUPS.find((x) => x.id === id);
  if (known) return { id, name: known.name };
  const g = groupOf(id.replace(/-/g, ' ').replace(/^(rn|nnk) /, '$1-'));
  return g.id ? g : { id, name: id };
}

/** Is `company` the operator among a field's licensees: the one of that name, else those of the operator's group. */
export const isOperator = (company: string, operator: string | null | undefined, licensees: string[]): boolean =>
  !!operator && (licensees.includes(operator) ? company === operator : groupOf(company).id === groupOf(operator).id);
