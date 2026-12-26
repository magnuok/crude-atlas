/**
 * What the words of the interface mean: the texts of the hint cards (components/Hint.tsx). An element shows one with
 * `{...hint('equity12')}`. Tests in scripts/hints.test.mjs: every map button, tab, layer switch and measure has one.
 */
import type { HintSide } from './hintCore.ts';

export interface Hint {
  title: string;
  text: string;
  /** a worked example, on a line of its own */
  example?: string;
  /** the keyboard shortcut that does the same (shortcutsCore) */
  key?: string;
}

export const HINTS: Record<string, Hint> = {
  // the map buttons
  'view-oilgas': { title: 'Fields & infrastructure', text: 'Oil and gas fields and what they produce, with platforms, plants, terminals, pipelines and wells.' },
  'view-energy': { title: 'Countries & trade', text: 'What each country produces and uses, how oil and gas are traded between them, and tankers at sea now.' },
  'view-emissions': { title: 'Emissions', text: 'Gas burnt off at fields and plants, CO₂ and other greenhouse gases from platforms, plants and producing basins, and where CO₂ is stored.' },
  'view-history': { title: 'History', text: 'A century and a half of oil and gas, year by year.' },

  // the menu
  'menu-explore': { title: 'Explore', text: 'The figures behind the map: totals and the largest fields, countries or emitters.', key: 'E' },
  'menu-companies': { title: 'Companies', text: 'Who produces: companies ranked for the world, a country, a basin or the map area.', key: 'C' },
  'menu-mine': { title: 'Saved', text: 'Fields, companies, countries, tankers and places you have starred, and what is near you.', key: 'M' },
  'menu-nearby': { title: 'Near me', text: 'Fields and infrastructure around your current location.' },
  'menu-more': { title: 'More', text: 'Tour, history, insights, the quick guide, theme, about the data and feedback.' },
  'menu-tour': { title: 'Tour', text: 'Flies around the world’s largest oil and gas basins, one after another.', key: 'T' },
  'menu-insights': { title: 'Insights', text: 'Key takeaways from the data for the world or a country, with their period and the figures behind them.' },
  'menu-settings': { title: 'Settings', text: 'The quick guide, theme, keyboard shortcuts, feedback and where the data comes from.' },

  // the measures companies are ranked by
  equity12: { title: 'Equity', text: 'The company’s own share of what each field produces.', example: 'Owns 40% of a 100 kboe/d field → 40' },
  operated12: { title: 'Operated', text: 'Everything produced by the fields the company runs, whoever owns them.', example: 'Runs that same field → 100' },
  remainingNet: { title: 'Net reserves', text: 'The company’s share of the oil and gas left to produce, for the whole Norwegian shelf.' },

  // units
  kboed: { title: 'kboe/d', text: 'Thousand barrels of oil equivalent a day. Gas is counted as the oil that holds about the same energy, so the two can be added up.', example: '1,000 kboe/d = 1 Mboe/d (a million barrels)' },
  msm3: { title: 'MSm³', text: 'Million standard cubic metres of oil equivalent: a volume over the month or year, not a rate per day.', example: '1 MSm³ = 6.29 million barrels' },

  mmbtu: { title: 'MMBtu', text: 'Million British thermal units, the unit gas is priced in: about 293 kWh, or 28 m³ of gas.', example: 'A barrel of oil holds about 5.8 MMBtu' },
  brent: { title: 'Brent', text: 'Oil from the North Sea, the price most of the world’s crude is set by. Named after the Brent field.' },
  wti: { title: 'WTI', text: 'West Texas Intermediate, the price of US crude, delivered at Cushing in Oklahoma.' },

  // the switches in Layers
  'layer-fields': { title: 'Fields & production', text: 'The outline of each oil and gas field, and a circle that grows with what it produces.' },
  'layer-discoveries': { title: 'Discoveries', text: 'Oil or gas that has been found but not developed yet.' },
  'layer-facilities': { title: 'Facilities', text: 'Platforms, processing plants, refineries, LNG plants and terminals.' },
  'layer-pipelines': { title: 'Pipelines', text: 'Pipelines at sea and on land, coloured by what they carry.' },
  'layer-wells': { title: 'Wells', text: 'Single wells, coloured by what they found. Only some countries publish them.' },
  'layer-licences': { title: 'Licences & blocks', text: 'Areas where companies hold the right to explore and produce, and the grid they are drawn from.' },
  'layer-ships': { title: 'Ships', text: 'Tankers where they last reported their position (AIS, the radio signal ships send).' },
  'layer-flaring': { title: 'Gas flaring', text: 'Gas burnt off instead of being used or sold, measured by satellite. Latest year.' },
  'layer-emissions': { title: 'Greenhouse-gas emissions', text: 'Yearly emissions of platforms, plants and producing basins. Solid circles are figures reported by the operators, faint ones are estimates.' },
  'layer-storage': { title: 'CO₂ storage', text: 'Where CO₂ is stored underground or pumped into oil fields to get more oil out. In the North Sea also where storage is permitted or explored for.' },
  'layer-countries': { title: 'Producers & consumers', text: 'Countries coloured by what they produce, what they use, or the difference.' },
  'layer-flows': { title: 'Trade flows', text: 'Oil and gas sold between the regions of the world, or by the region or country you open. The line runs from seller to buyer, thicker for more.' },

  // the legend's harder words
  condensate: { title: 'Condensate', text: 'A very light oil that is gas down in the field and turns liquid when it comes up.' },
  processing: { title: 'Processing', text: 'Oil, gas and water are separated here before the oil and gas are sent on.' },
  'facility-fixed': { title: 'Fixed platform', text: 'Stands on the seabed, on a steel frame (jacket) or concrete legs.' },
  'facility-ship': { title: 'FPSO / FSU', text: 'A moored ship. An FPSO produces, stores and offloads oil; an FSU only stores and offloads it.' },
  'facility-floater': { title: 'Floating platform', text: 'Floats, held in place by anchors or cables: semi-submersible, tension-leg platform (TLP) or spar. For deep water.' },
  'facility-subsea': { title: 'Subsea template', text: 'A steel frame on the seabed that holds wells. They send oil and gas to a platform or to shore.' },
  'facility-landfall': { title: 'Landfall', text: 'Where a pipeline from the sea comes ashore.' },
  'facility-loading': { title: 'Loading buoy', text: 'Tankers moor here to load oil at sea.' },
  'facility-lng': { title: 'LNG terminal', text: 'Gas is cooled to a liquid (LNG) for shipping, or turned back into gas on arrival.' },
  'facility-compressor': { title: 'Compressor station', text: 'Raises the pressure to keep gas moving through a pipeline.' },
};

/** The attributes that give an element its hint. `note`: something about this very element, under the text. */
export function hint(key: string, { side, note }: { side?: HintSide; note?: string } = {}) {
  const h = HINTS[key];
  return {
    'data-hint': key,
    ...(side && { 'data-hint-side': side }),
    ...(note && { 'data-hint-note': note }),
    'aria-description': [h.text, h.example, note].filter(Boolean).join(' '),
  };
}
