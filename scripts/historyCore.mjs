/**
 * Joining the long History series (Our World in Data, from 1900) onto the U.S. EIA's (from 1980), so that the
 * timeline shows the same figures as the Countries panel for every year the EIA reports. Tested in history.test.mjs.
 */
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/**
 * `older` and `eia`: Map<year, TWh>. From the EIA's first year with production on, the EIA's values (and nothing after its last
 * year); before it, the older series × `scale`, the ratio of the two over the first `overlap` EIA years, so the
 * series does not jump where the sources meet (their energy content conventions differ: the EIA counts gas at
 * gross calorific value). A ratio outside [min, max] means the two measure different things: scale 1.
 */
export function joinAtEia(older, eia, { overlap = 5, min = 0.5, max = 2 } = {}) {
  // the EIA's energy series carry zeros for years a country was not reported yet (1980–1983 for many):
  // the join is at the first positive year
  const all = [...(eia?.keys() ?? [])].sort((a, b) => a - b);
  const first = all.findIndex((y) => eia.get(y) > 0);
  if (first < 0) return { byYear: new Map(older), joinYear: null, scale: 1 };
  const eiaYears = all.slice(first);
  const joinYear = eiaYears[0];
  const both = eiaYears.slice(0, overlap).filter((y) => older.has(y));
  const sumE = both.reduce((s, y) => s + eia.get(y), 0), sumO = both.reduce((s, y) => s + older.get(y), 0);
  const ratio = sumO > 0 && sumE > 0 ? sumE / sumO : NaN;
  const scale = ratio >= min && ratio <= max ? round(ratio, 4) : 1;
  const byYear = new Map();
  for (const [y, v] of [...older].sort((a, b) => a[0] - b[0])) if (y < joinYear) byYear.set(y, round(v * scale, 3));
  for (const y of eiaYears) byYear.set(y, eia.get(y));
  return { byYear, joinYear, scale };
}
