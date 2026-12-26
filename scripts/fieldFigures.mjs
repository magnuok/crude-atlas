/**
 * Published figures for large fields Global Energy Monitor has no estimate for, or only an old one, and its estimates that
 * were looked up and found wrong. The field's note says what the figure is, whose, and what it covers.
 *  - `oilKbd` (1000 barrels a day): the production capacity its operator or a partner states. Only one stated as reached,
 *    not a target or a design.
 *  - `gasMmcfd` (million cubic feet a day) or `gasBcm` (billion m³ a year): current production.
 *  - `condensateKbd` (1000 barrels a day): current production of a gas field's condensate, beside its gas.
 * GEM's own estimate is used again as soon as it is from the same year or newer; its estimate of what the figure does not
 * give is always kept. Keep an eye on the country in scripts/check-data.mjs: its fields
 * together must not produce more than the country does.
 */
const BBL_PER_SM3 = 6.2898;
const M3_PER_CF = 0.0283168;

export const PUBLISHED = {
  // fits INPEX's 2 million b/d for the 11 fields of the onshore concession together
  'me-field-bu-hasa': { oilKbd: 650, year: 2026, by: 'MEED', url: 'https://www.meed.com/adnoc-onshore-seeks-bids-for-bu-hasa-field-eor-project' },
  // as Wood Mackenzie has it; the 450 000 b/d often quoted (INPEX) is the target
  'me-field-lower-zakum': { oilKbd: 425, year: 2023, by: 'Arab News', url: 'https://www.arabnews.com/business/adnoc-ls-to-construct-975m-artificial-island-near-abu-dhabi-2318026' },
  // “more than 13 bcm for 11 consecutive years”; GEM's other units of the area (Bereketli, Yangui) have no figure
  'cis-field-samandepe': { gasBcm: 13, year: 2025, by: 'CNPC', url: 'https://business.com.tm/post/16813/cnpc-gas-production-at-bagtyyarlyk-reaches-1855-billion-cubic-metres', covers: 'all the gas fields of CNPC’s Bagtyyarlyk contract area, of which Samandepe is the largest, before the gas is treated' },
  'cis-field-makhtumkuli': { gasMmcfd: 400, year: 2025, by: 'Petronas', url: 'https://www.petronas.com/media/media-releases/petronas-xrg-hazarnebit-and-turkmennebit-partner-strategic-gas-asset', covers: 'all the fields of Petronas’ Block I' },
  // the Iranian year 1403; with Iran's other gas fields about 270 bcm, the EIA has 277
  'me-field-south-pars': { gasBcm: 196, condensateKbd: 665, year: 2024, by: 'Iran Front Page', url: 'https://ifpnews.com/south-pars-complex-196-billion-cubic-meters-natural-gas-iran-national-grid-last-year/', covers: 'what the South Pars plants delivered in the year to March 2025, after the gas was treated' },
  // the neighbouring Block A-18 (600 in the same release) has GEM's estimate, which agrees
  'asia-field-cpoc-oil-and-gas-concession': { gasMmcfd: 300, year: 2025, by: 'PTTEP', url: 'https://www.pttep.com/en/newsroom/press-releases/1071/pttep-strengthens-energy-security-for-thailand-acquiring-chevron-s-interest-to-expand-investment-in-mtjda-s-block-a-18', covers: 'Block B-17-01, whose gas goes to both Thailand and Malaysia' },
};

/** GEM's estimates (by their year) that cannot be the field's. */
export const WRONG = {
  'asia-field-tapis-eor': { oilYear: 2018, why: 'its 300,000 barrels a day is the figure quoted for the crude oil grade Tapis, and would empty the field’s remaining reserves in about ten weeks; the project was expected to give up to 35,000' },
  'me-field-fakkah': { oilYear: 2026, why: 'its 270,000 barrels a day would be more than Iraq reports for the whole Missan project, of which it is one of three fields' },
  'me-field-south-pars': { oilYear: 2025, gasYear: 2026, why: 'the gas is a record winter day’s 725 million m³ taken for the whole year, and the condensate (800,000 barrels a day) is more than the plants deliver' },
};

/** The figure to use for a field instead of GEM's from `years` ({oil, gas}; none: null), with `oil` in MSm³ and/or `gas` in GSm³ a year – or null. */
export function figureFor(id, years, published = PUBLISHED) {
  const f = published[id];
  if (!f) return null;
  const kbd = f.oilKbd ?? f.condensateKbd;
  const oil = kbd && !(years.oil >= f.year) ? (kbd * 1000 * 365) / BBL_PER_SM3 / 1e6 : null;
  const gas = (f.gasBcm || f.gasMmcfd) && !(years.gas >= f.year) ? f.gasBcm ?? (f.gasMmcfd * M3_PER_CF * 365) / 1000 : null;
  return oil || gas ? { ...f, ...(oil && { oil }), ...(gas && { gas }) } : null;
}

/** Which of GEM's estimates from `years` ({oil, gas}) are not used, with the sentence for the field's note – or null. */
export function wrongFigure(id, years, wrong = WRONG) {
  const w = wrong[id];
  const oil = !!w?.oilYear && w.oilYear === years.oil, gas = !!w?.gasYear && w.gasYear === years.gas;
  if (!oil && !gas) return null;
  const what = [oil && `oil estimate for ${w.oilYear}`, gas && `gas estimate for ${w.gasYear}`].filter(Boolean).join(' and ');
  return { oil, gas, note: ` Global Energy Monitor's ${what} ${oil && gas ? 'are' : 'is'} not used: ${w.why}.` };
}

/** The note of a field with a figure from figureFor, with the years of GEM's estimates ({oil, gas}; none: null). */
export function figureNote(f, years) {
  const source = `(${f.by}, ${f.year}: ${f.url}), shown as a flat monthly profile`;
  const covers = f.covers ? ` It covers ${f.covers}.` : '';
  const other = f.oil && f.gas ? null : f.oil ? 'gas' : 'oil';
  const rest = !other ? '' : years[other] ? ` ${other === 'gas' ? 'Gas' : 'Oil'} is Global Energy Monitor's latest annual estimate (${years[other]}).` : ` There is no ${other} estimate.`;
  const barrels = `${((f.oilKbd ?? f.condensateKbd ?? 0) * 1000).toLocaleString('en-US')} barrels a day`;
  if (f.oil && f.oilKbd) return `Oil is the field's production capacity of ${barrels} ${source} – not measured production.${covers}${rest}`;
  const gas = `Gas is the published production of about ${f.gasBcm ? `${f.gasBcm} billion m³ a year` : `${f.gasMmcfd} million cubic feet a day`}`;
  const what = !f.oil ? gas : f.gas ? `${gas} and condensate that of about ${barrels}` : `Condensate is the published production of about ${barrels}`;
  return `${what} ${source}.${covers}${rest}`;
}

/** Figures whose field is no longer in the region's data (`ids`) – renamed upstream. */
export const missingFigures = (ids, region, published = { ...PUBLISHED, ...WRONG }) => Object.keys(published).filter((id) => id.startsWith(`${region}-`) && !ids.has(id));
