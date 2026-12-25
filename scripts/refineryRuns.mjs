/**
 * How much crude each refinery runs: Climate TRACE's estimate per year (scripts/fetch-climatetrace.mjs), given to the
 * refinery of the atlas (OGIM) it belongs to when the tiles are built. The two lists share no id, and refineries stand
 * side by side in many ports, so a refinery without a clear match gets nothing.
 */
/** Pairs whose names or places differ too much in the two lists, looked up one by one: the atlas's refinery → Climate TRACE's id */
const BY_HAND = {
  'ogim-260': '3143915', // Essar is now Nayara Energy
  'ogim-268': '3143918', // Chennai Petroleum: Manali
  'ogim-493': '712514', // Yosu: GS-Caltex Yeosu
  'ogim-491': '3144003', // Daesan: Hyundai Oilbank
  'ogim-485': '3144107', // Pulau Ayer Chawan: ExxonMobil Singapore
  'ogim-487': '3144109', // Pulau Merlimau: Singapore Refining
  'ogim-413': '712309', // Zibo: Sinopec Qilu
  'ogim-403': '3143793', // Dalian: PetroChina
  'ogim-391': '3143799', // Lanzhou
  'ogim-387': '3143798', // Jinzhou
  'ogim-411': '3143813', // Shijiazhuang
  'ogim-418': '712323', // Jinmen: Jingmen
  'ogim-434': '712447', // Gawahati: Guwahati
  'ogim-152': '3144032', // Europoort: BP Rotterdam
  'ogim-181': '3144162', // South Killingholme: Humber
  'ogim-225': '3143764', // Burgas
  'ogim-193': '712773', // Novopolotsk: Naftan
  'ogim-87': '3144079', // Ufaneftekhim
  'ogim-113': '1753960', // Afipsky
  'ogim-320': '3143952', // Basra
  'ogim-321': '3143953', // Daura
  'ogim-325': '1753951', // Qaiyarah
  'ogim-308': '1753782', // Sasolburg: Natref
  'ogim-494': '712515', // Onsan: S-Oil
  'ogim-312': '3143944', // Isfahan: Climate TRACE puts it by Tehran
  'ogim-341': '1753769', // Yanbu: Aramco-Mobil (SAMREF)
  'ogim-340': '40040650', // Yanbu: Aramco's own
  'no-facility-286701': '3144042', // Mongstad
  // Pemex names its refineries after people
  'ogim-292': '3144024', // Miguel Hidalgo: Tula
  'ogim-287': '3144025', // Héctor R. Lara Sosa: Cadereyta
  'ogim-290': '3144026', // Antonio M. Amor: Salamanca
  'ogim-288': '3144027', // Francisco I. Madero
  'ogim-289': '3144028', // Lázaro Cárdenas: Minatitlán
  'ogim-291': '3144029', // Antonio Dovalí Jaime: Salina Cruz
  'ogim-71': '3143854', // Cartagena, Colombia
  'ogim-690': '3144168', // Paraguaná (Amuay and Cardón)
  'ogim-685': '3144170', // El Palito
  // the same place and owner, but another capacity in the older list
  'ogim-408': '712329', // Jinan
  'ogim-409': '1753495', // Qingdao: Sinopec
  'ogim-407': '712328', // Cangzhou
  'ogim-361': '3143872', // Alexandria: Middle East Oil Refinery (MIDOR)
  'ogim-160': '3144121', // Huelva: La Rábida
  'ogim-163': '3144122', // Cartagena, Spain
  'ogim-328': '3144007', // Mina Abdulla
  'ogim-477': '3144020', // Melaka II
  'ogim-221': '3144149', // Kremenchuk
  'ogim-229': '3143909', // Corinth
};
/** Beside a refinery of the same town, but another one: bitumen plants of Nynas in Gothenburg and Antwerp, El-Nasr in Suez */
const NONE = new Set(['ogim-175', 'ogim-120', 'ogim-360']);
const NEAR_KM = 3;
const FAR_KM = 25;
/** a word that this many estimates have is a company or a country, not a place */
const COMMON = 4;
const GENERIC = new Set('refinery refining refineries refineria raffinerie raffineria refinaria oil crude petroleum company corp corporation inc ltd llc limited plc petrochemical petrochemicals chemical complex the and del der des plant group energy usa products partners marketing'.split(' '));

const words = (s) => new Set((String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !GENERIC.has(w)));
const shared = (a, b) => [...a].filter((w) => b.has(w));
const km = (a, b) => Math.hypot((a.lon - b.lon) * 111.2 * Math.cos((a.lat * Math.PI) / 180), (a.lat - b.lat) * 111.2);
/** "404 000 bbl/d" → 404 (thousand barrels a day) */
const kbd = (capacity) => { const m = /^([\d\s,.]+) bbl\/d/.exec(capacity ?? ''); return m ? Number(m[1].replace(/[\s,]/g, '')) / 1000 : null; };

/** what may be paired: the refineries, and a plant on land that is one (Norway's register has no refineries) */
export const isRefinery = (p) => p.category === 'refinery' || p.id in BY_HAND;

/** refineries [{ id, name, operator, lon, lat, capacity }], estimates [{ id, name, lon, lat, cap }] → Map refinery id → estimate id */
export function matchRefineries(refineries, estimates) {
  const est = estimates.map((e) => ({ ...e, words: words(e.name) }));
  const count = new Map();
  for (const e of est) for (const w of e.words) count.set(w, (count.get(w) ?? 0) + 1);
  const pairs = [];
  for (const r of refineries) {
    const e = est.find((x) => x.id === BY_HAND[r.id]);
    if (e) pairs.push({ r, e, d: 0, score: 5 });
  }
  for (const r of refineries) {
    if (NONE.has(r.id)) continue;
    const name = words(r.name), all = new Set([...name, ...words(r.operator)]);
    const within = est.map((e) => ({ e, d: km(r, e) })).filter((x) => x.d <= FAR_KM);
    const near = within.filter((x) => x.d <= NEAR_KM);
    for (const { e, d } of within) {
      const ratio = kbd(r.capacity) && e.cap ? kbd(r.capacity) / e.cap : null;
      const like = (by) => ratio != null && ratio >= 1 / by && ratio <= by;
      const places = shared(name, e.words).filter((w) => count.get(w) < COMMON);
      const place = places.length > 0;
      const only = places.some((w) => count.get(w) === 1);
      if (d <= NEAR_KM) {
        const alone = near.length === 1 && refineries.filter((o) => km(o, e) <= NEAR_KM).length === 1;
        if (only || (place && like(1.6))) pairs.push({ r, e, d, score: 4 });
        else if (shared(all, e.words).length && (like(1.6) || (ratio == null && alone))) pairs.push({ r, e, d, score: 3 });
        else if (alone && like(1.6)) pairs.push({ r, e, d, score: 2 });
      } else if (only && like(1.6)) pairs.push({ r, e, d, score: 1 });
    }
  }
  const out = new Map(), taken = new Set();
  for (const { r, e } of pairs.sort((a, b) => b.score - a.score || a.d - b.d)) {
    if (out.has(r.id) || taken.has(e.id)) continue;
    out.set(r.id, e.id);
    taken.add(e.id);
  }
  return out;
}

/** Map year → barrels a year, as thousand barrels a day for each of `years`; null when nothing is known. */
export function runsOf(barrels, years) {
  const days = (y) => (new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1 ? 366 : 365);
  const runs = years.map((y) => (barrels.get(y) > 0 ? Math.round(barrels.get(y) / days(y) / 1000) : null));
  return runs.some((v) => v) ? runs : null;
}

/** The capacity to show beside the runs: not one the refinery's latest year is far above (then the figure is wrong or old). */
export const capacityOf = (cap, runs) => (cap && (runs.findLast((v) => v != null) ?? 0) <= cap * 1.25 ? cap : null);
