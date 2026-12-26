/**
 * Published oil figures for large fields Global Energy Monitor has no estimate for, or only an old one. They are
 * production capacities – what the field can produce, as its operator or a partner states it – and the field's note says so.
 * GEM's own estimate is used again as soon as it is from the same year or newer; its gas estimate is always kept.
 *
 * Add only a capacity that is stated as reached, not a target, and keep an eye on the country in scripts/check-data.mjs:
 * its fields together must not produce more than the country does.
 */
const BBL_PER_SM3 = 6.2898;

export const PUBLISHED = {
  // fits INPEX's 2 million b/d for the 11 fields of the onshore concession together
  'me-field-bu-hasa': { oilKbd: 650, year: 2026, by: 'MEED', url: 'https://www.meed.com/adnoc-onshore-seeks-bids-for-bu-hasa-field-eor-project' },
  // as Wood Mackenzie has it; the 450 000 b/d often quoted (INPEX) is the target
  'me-field-lower-zakum': { oilKbd: 425, year: 2023, by: 'Arab News', url: 'https://www.arabnews.com/business/adnoc-ls-to-construct-975m-artificial-island-near-abu-dhabi-2318026' },
};

/** The figure to use for a field instead of GEM's from `oilYear` (null: none), with `oil` in MSm³ a year – or null. */
export function figureFor(id, oilYear, published = PUBLISHED) {
  const f = published[id];
  return f && !(oilYear >= f.year) ? { ...f, oil: (f.oilKbd * 1000 * 365) / BBL_PER_SM3 / 1e6 } : null;
}

/** The field's note, with the year of GEM's gas estimate (null: none). */
export const figureNote = (f, gasYear) => `Oil is the field's production capacity of ${(f.oilKbd * 1000).toLocaleString('en-US')} barrels a day (${f.by}, ${f.year}: ${f.url}), shown as a flat monthly profile – not measured production. ${gasYear ? `Gas is Global Energy Monitor's latest annual estimate (${gasYear}).` : 'There is no gas estimate.'}`;

/** Figures whose field is no longer in the region's data (`ids`) – renamed upstream. */
export const missingFigures = (ids, region, published = PUBLISHED) => Object.keys(published).filter((id) => id.startsWith(`${region}-`) && !ids.has(id));
