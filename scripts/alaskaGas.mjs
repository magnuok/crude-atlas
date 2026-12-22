/**
 * Alaska's North Slope has no gas pipeline to the market: nearly all the gas that comes up with the oil is pumped
 * back into the fields to keep up the pressure. GEM's gas estimates for these fields are the gross volumes (Prudhoe
 * Bay alone 82 bcm a year), so the same gas would be counted as production year after year. Here they are scaled
 * down (never up) so that Alaska's fields add up to the state's marketed gas production – what is left after
 * reinjection and flaring – as the EIA reports it. Plain functions, tested in alaskaGas.test.mjs.
 *
 * EIA, "Alaska Natural Gas Gross Withdrawals and Production", 2025 (release of 2026-11-30), million cubic feet:
 * gross withdrawals 3,546,388, repressuring 3,171,371, vented and flared 5,795, marketed 369,222. Marketed
 * production was 354,660–373,145 a year in 2021–2025, so the year chosen matters little.
 */
const BCM_PER_MMCF = 0.0283168466 / 1000;
export const ALASKA_GAS = {
  year: 2025,
  grossBcm: 3546388 * BCM_PER_MMCF,
  reinjectedBcm: 3171371 * BCM_PER_MMCF,
  marketedBcm: 369222 * BCM_PER_MMCF,
  url: 'https://www.eia.gov/dnav/ng/ng_prod_sum_dc_sak_mmcf_a.htm',
};
/** Cook Inlet, the state's other producing area (59–62° N), sells its gas; some units there are placed as far north as 64.3°. */
const NORTH_SLOPE_LAT = 68;
const ALASKA_LAT = 54;

/**
 * `units`: [{ key, lat, gas }] of the US units GEM estimates, gas in bcm a year.
 * → { factor, keys (the North Slope units it applies to), slope, south } in bcm, or null when nothing is to be scaled.
 */
export function alaskaGasPlan(units, marketed = ALASKA_GAS.marketedBcm) {
  const alaska = units.filter((u) => u.lat >= ALASKA_LAT && u.gas > 0);
  const north = alaska.filter((u) => u.lat >= NORTH_SLOPE_LAT);
  const sum = (list) => list.reduce((t, u) => t + u.gas, 0);
  const slope = sum(north), south = sum(alaska) - slope;
  if (!(slope > 0)) return null;
  const factor = Math.min(1, Math.max(0, (marketed - south) / slope));
  return factor < 1 ? { factor, keys: new Set(north.map((u) => u.key)), slope, south } : null;
}

/** The sentence a scaled field's note gets. */
export function alaskaGasNote(plan, gas) {
  const bcm = (v) => (v >= 10 ? Math.round(v) : v >= 0.1 ? v.toFixed(1) : v.toFixed(2));
  return ` The gas estimate (${bcm(gas)} bcm a year) is all the gas that comes up with the oil; on Alaska's North Slope nearly all of it is pumped back into the ground to keep up the pressure (${Math.round((ALASKA_GAS.reinjectedBcm / ALASKA_GAS.grossBcm) * 100)} % of the state's gas in ${ALASKA_GAS.year}). It is counted here at ${bcm(gas * plan.factor)} bcm, so that Alaska's fields add up to the state's marketed gas production as the EIA reports it (${bcm(ALASKA_GAS.marketedBcm)} bcm in ${ALASKA_GAS.year}) – the split between the fields is an approximation.`;
}
