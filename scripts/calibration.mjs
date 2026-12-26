/**
 * Countries whose Global Energy Monitor oil estimates add up to more than the country produces, with no field data to
 * replace them. The estimates are scaled down (never up) so that the country's fields add up to the EIA's crude oil
 * production (with condensate): those older than `staleBefore`, or all of them without it. Published figures (fieldFigures.mjs)
 * are kept, a field's parts do not count beside the field, and gas is left as it is. Every scaled field's note says so.
 */
export const EIA_CALIBRATED = {
  Venezuela: { iso3: 'VEN', staleBefore: 2019, why: 'from before the collapse of Venezuela\'s production after 2015' },
  Libya: { iso3: 'LBY', staleBefore: 2021, why: 'from before the end of Libya\'s outages of 2011–2020' },
  'South Sudan': { iso3: 'SSD', staleBefore: 2024, why: 'from before the 2013 war or the rupture of the export pipeline through Sudan in 2024' },
  Yemen: { iso3: 'YEM', staleBefore: 2015, why: 'from before the war that has stopped most of Yemen\'s production since 2015' },
  // 1.44 million b/d without what GEM lists twice, against 1.14; Ourhoud's is its peak
  Algeria: { iso3: 'DZA', why: 'probably a capacity or an older figure rather than today\'s production' },
  // without South Pars they come to 4.8 million b/d; the EIA puts all of Iran's crude oil capacity at 3.8 (Country Analysis Brief, October 2024)
  Iran: { iso3: 'IRN', why: 'probably a capacity or an older peak rather than today\'s production' },
};

/** Is an oil estimate from `year` one of those `c` scales? */
export const isScaled = (c, year) => !!c && !!year && (!c.staleBefore || year < c.staleBefore);

/**
 * What to scale a country's estimates by so that they add up to `crude`. `rows`: {oil, year, fixed (a published
 * figure), part (counted in another field)}, in the unit of `crude`. Returns { factor (0–1), scaled, kept }.
 */
export function scaleTo(rows, crude, c) {
  let scaled = 0, kept = 0;
  for (const r of rows) {
    if (r.part) continue;
    if (!r.fixed && isScaled(c, r.year)) scaled += r.oil; else kept += r.oil;
  }
  return { factor: scaled > 0 ? Math.min(1, Math.max(0, (crude - kept) / scaled)) : 1, scaled, kept };
}

/** `c` for a part whose estimate is `oil`, in a field whose own is `whole`: GEM's two can be from different years, and the part's the larger. */
export const partCal = (c, oil, whole) => (c && whole > 0 && oil > whole ? { ...c, factor: Math.round(((c.factor * whole) / oil) * 1e4) / 1e4 } : c);

/** The sentence a field's note gets when its oil estimate from `oilYear` is scaled by `c` ('' when it is not). */
export function calNote(c, oilYear) {
  if (!isScaled(c, oilYear)) return '';
  return ` The oil estimate is ${c.why} and is scaled by ${c.factor} here, so that the country's fields add up to its crude oil production in ${c.year} as the EIA reports it (${c.crudeKbd} kb/d) – the field's own figure today is not known${c.staleBefore ? `; GEM's estimates from ${c.staleBefore} on are not scaled` : ''}.`;
}

/** The same for a whole country, in its region's note. */
export const calSummary = (country, c) =>
  ` ${country}: GEM's oil estimates${c.staleBefore ? ` from before ${c.staleBefore}` : ''} (${c.why}) are scaled by ${c.factor} so that its fields add up to the EIA's crude oil production in ${c.year}.`;
