/**
 * One-off: the centre of every New Mexico township (PLSS, New Mexico Principal Meridian) that has a well, as
 * scripts/data/nm-townships.json – { "23S 32E": [lon, lat] }. scripts/gotech.mjs places a well from its township,
 * range, section and unit letter; a plain six-mile grid is off by up to ~12 km east of the guide meridians and
 * north of the standard parallels, so the township centres come from the wells' own coordinates instead.
 *
 * Input: GO-TECH's All Wells table (https://octane.nmt.edu/gotech/Petroleum_Data/allwells.aspx, AllWells.zip, an
 * Access database; OCD's well coordinates) exported to CSV with mdbtools:
 *   mdb-export AllWells.mdb AllWells > allwells.csv
 *   node scripts/nm-townships.mjs allwells.csv
 * Townships rarely change; run it again only when wells appear in a township the table lacks (gotech.mjs logs them).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionOffset, townshipKey } from './gotech.mjs';

const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/nm-townships.mjs allwells.csv');

/** One CSV line → fields (double quotes allowed). */
function splitCsv(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}

const lines = readFileSync(file, 'utf8').split(/\r?\n/);
const h = splitCsv(lines[0]);
const col = (n) => {
  const i = h.indexOf(n);
  if (i < 0) throw new Error(`no ${n} column`);
  return i;
};
const c = { twp: col('TOWNSHIP'), rge: col('RANGE'), sec: col('SECTION'), ul: col('OCD_UL'), lat: col('LATITUDE'), lon: col('LONGITUDE') };
const est = new Map(); // township → [[lon, lat]] township-centre estimates
for (const line of lines.slice(1)) {
  if (!line) continue;
  const r = splitCsv(line);
  const lat = Number(r[c.lat]), lon = Number(r[c.lon]);
  const k = townshipKey(r[c.twp], r[c.rge]);
  const off = sectionOffset(r[c.sec], r[c.ul]);
  if (!k || !off || !(lat > 31 && lat < 37.1) || !(lon > -109.1 && lon < -102.9)) continue;
  // the well's offset from the township centre in miles → degrees
  const cLat = lat - off[1] / 69.05;
  const cLon = lon - off[0] / (69.17 * Math.cos((cLat * Math.PI) / 180));
  if (!est.has(k)) est.set(k, []);
  est.get(k).push([cLon, cLat]);
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const out = {};
for (const k of [...est.keys()].sort()) {
  const e = est.get(k);
  out[k] = [Math.round(median(e.map((x) => x[0])) * 1e4) / 1e4, Math.round(median(e.map((x) => x[1])) * 1e4) / 1e4];
}
const dest = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'nm-townships.json');
writeFileSync(dest, `${JSON.stringify(out)}\n`);
console.log(`${Object.keys(out).length} townships → ${dest}`);
