/** The three gas markets, the same names and colours in History and on the Prices page. The colours: styles.css, one set per theme. */
export const GAS_MARKETS = [
  { id: 'us', series: 'gasUs', name: 'US', color: 'var(--price-us)' },
  { id: 'europe', series: 'gasEurope', name: 'Europe', color: 'var(--price-europe)' },
  { id: 'japan', series: 'gasJapan', name: 'Japan (LNG)', color: 'var(--price-japan)' },
] as const;

/** The unit of the gas prices, under their graphs: a phone has no hint to hover. */
export const MMBTU = '1 MMBtu (million British thermal units) = 293 kWh, or about 28\u00a0m³ of gas';
