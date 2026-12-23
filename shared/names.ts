// Display forms of the shouty all-caps strings some sources use ("EDVARD GRIEG", "IN SERVICE",
// "North Sea Midstream Partners [100.00%]"). Shared by the app and scripts/build-tiles.mjs (map labels).

/** Codes and abbreviations that stay upper case */
const KEEP = new Set([
  'FPSO', 'FSO', 'FSU', 'FPU', 'FLNG', 'LNG', 'NGL', 'LPG', 'CNG', 'GBS', 'TLP', 'CPP', 'PDQ', 'DP', 'QP', 'LQ', 'PU', 'UQ', 'WHP', 'NUI',
  'UK', 'US', 'USA', 'UAE', 'AS', 'ASA', 'BP', 'NV', 'BV', 'PLC', 'LLC', 'SA', 'AG', 'CO2', 'H2S', 'OMV', 'ENI', 'TAQA', 'CNOOC', 'ONGC', 'PTT', 'KOC', 'ADNOC',
  'NOC', 'NIOC', 'SNH', 'SSE', 'EOR', 'HP', 'HT', 'HPHT', 'NAM', 'GOM', 'OCS',
  // Dutch platforms, in the names of CO₂ storage permits: K14-FAFC, L10-ALBE
  'FAFC', 'ALBE',
]);
/** two-letter words that are words, not platform codes like RP, DP, PP */
const TWO_WORDS = new Set(['AL', 'EL', 'LA', 'LE', 'DE', 'DA', 'DO', 'DU', 'DI', 'OF', 'ST', 'MC', 'OG', 'IN', 'ON', 'AT', 'TO', 'BY']);
const ROMAN = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/;
const keep = (w: string) => w.length <= 1 || /\d/.test(w) || KEEP.has(w) || ROMAN.test(w) || (w.length === 2 && !TWO_WORDS.has(w));
const shouty = (s: string) => /\p{Lu}.*\p{Lu}/u.test(s) && !/\p{Ll}/u.test(s);
const words = (s: string, f: (word: string) => string) => s.split(/([\s\-/().,&+]+)/).map((w, i) => (i % 2 ? w : f(w))).join('');

/** "EDVARD GRIEG" → "Edvard Grieg", "JOHAN SVERDRUP P1" → "Johan Sverdrup P1"; names with lower case stay as they are */
export function niceName(v: unknown): string {
  const s = String(v ?? '').trim();
  const title = (w: string) => w.charAt(0) + w.slice(1).toLowerCase();
  if (shouty(s)) return words(s, (w) => (keep(w) ? w : title(w)));
  // mixed: '16" Gas EDVARD GRIEG, SAGE-T' → '16" Gas Edvard Grieg, Sage-T' (long upper-case words only)
  return words(s, (w) => (w.length >= 4 && !keep(w) && shouty(w) ? title(w) : w));
}

/** "IN SERVICE" → "In service", "JACKET 4 LEGS" → "Jacket 4 legs", "FPSO" stays */
export function niceText(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!shouty(s)) return s;
  const out = words(s, (w) => (/\d/.test(w) || KEEP.has(w) ? w : w.toLowerCase()));
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** "North Sea Midstream Partners [100.00%]" → "North Sea Midstream Partners", "A [50.00%], B [50.00%]" → "A 50 %, B 50 %" */
export function niceOperator(v: unknown): string {
  const s = niceName(v);
  return s
    .replace(/\s*\[(\d+(?:\.\d+)?)\s*%\]/g, (_, n) => (Number(n) >= 99.995 ? '' : ` ${Math.round(Number(n) * 10) / 10} %`))
    .trim();
}

/** Same name apart from case, spaces and punctuation ("EDVARD GRIEG" and "Edvard Grieg") */
export function sameName(a: unknown, b: unknown): boolean {
  const flat = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return flat(a) !== '' && flat(a) === flat(b);
}
