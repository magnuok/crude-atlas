/**
 * The world's largest oil export terminals and LNG export plants – small icons at world zoom (Oil & gas lens),
 * where the basin bubbles show where oil and gas come from and these show where it leaves by sea.
 * Positions are approximate (the jetty or plant, ±a few km).
 */
export interface Terminal {
  name: string;
  kind: 'oil' | 'lng';
  country: string;
  lon: number;
  lat: number;
}

export const TERMINALS: Terminal[] = [
  { name: 'Ras Tanura', kind: 'oil', country: 'Saudi Arabia', lon: 50.16, lat: 26.64 },
  { name: 'Basrah Oil Terminal', kind: 'oil', country: 'Iraq', lon: 48.81, lat: 29.68 },
  { name: 'Kharg Island', kind: 'oil', country: 'Iran', lon: 50.31, lat: 29.24 },
  { name: 'Fujairah', kind: 'oil', country: 'UAE', lon: 56.36, lat: 25.17 },
  { name: 'Primorsk', kind: 'oil', country: 'Russia', lon: 28.62, lat: 60.35 },
  { name: 'Novorossiysk', kind: 'oil', country: 'Russia', lon: 37.8, lat: 44.72 },
  { name: 'Corpus Christi', kind: 'oil', country: 'United States', lon: -97.4, lat: 27.81 },
  { name: 'Bonny', kind: 'oil', country: 'Nigeria', lon: 7.15, lat: 4.42 },
  { name: 'Ceyhan', kind: 'oil', country: 'Türkiye', lon: 35.93, lat: 36.88 },
  { name: 'Ras Laffan', kind: 'lng', country: 'Qatar', lon: 51.58, lat: 25.9 },
  { name: 'Sabine Pass', kind: 'lng', country: 'United States', lon: -93.87, lat: 29.73 },
  { name: 'Gorgon (Barrow Island)', kind: 'lng', country: 'Australia', lon: 115.45, lat: -20.79 },
  { name: 'Yamal LNG (Sabetta)', kind: 'lng', country: 'Russia', lon: 72.05, lat: 71.27 },
  { name: 'Hammerfest LNG', kind: 'lng', country: 'Norway', lon: 23.6, lat: 70.69 },
];
