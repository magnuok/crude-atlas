#!/usr/bin/env node
/**
 * Field reserves from Global Energy Monitor's GOGET workbook (CC BY 4.0).
 *
 * GEM's map feeds carry no reserves; the Excel download (behind a form at
 * globalenergymonitor.org/projects/global-oil-gas-extraction-tracker, about once a year) does, per unit, in
 * the classes and years of whatever source GEM cites. This keeps, per unit and fuel, one figure: the
 * newest year, and of that year the best reserve class (remaining before 2P before 1P …). In-place volumes,
 * EUR and resources are left out – they are not reserves. Classes and years differ between units, so the
 * figures are shown per field and never summed.
 *
 * Usage: node scripts/gogetReserves.mjs <Global-Oil-and-Gas-Extraction-Tracker-….xlsx>
 *   → scripts/data/goget-reserves.json (committed; read by scripts/fetch-gem.mjs)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readXlsx } from './xlsx.mjs';

export const RESERVES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'goget-reserves.json');
const SHEET = 'Field-level reserves data';

/** Reserve classes kept, best first. Russian classes are written with Cyrillic or Latin letters. */
/** @type {[string, RegExp][]} */
const CLASSES = [
  ['Remaining reserves', /^(remaining( recoverable| proved| calculated| gross 2p)? reserves|current( recoverable)? reserves|residual( recoverable)? reserves|remaining economically recoverable volumes)$/],
  ['2P reserves', /^(2p( reserves)?|proved and probable reserves)$/],
  ['1P (proved) reserves', /^(1p( reserves)?|(total |estimated |gross )?prov(ed|en)( reserves?)?)$/],
  ['A+B1+C1 reserves', /^a\+b1?\+c1$/],
  ['Reserves', /^(reserves?|recoverable reserves|estimated( recoverable)? reserves|commercial reserves|total reserves)$/],
];
const CYRILLIC = { а: 'a', в: 'b', с: 'c', А: 'a', В: 'b', С: 'c' };

/** The kept class of a GEM "Reserves classification" → { label, rank } | null. */
export function classOf(raw) {
  const s = String(raw ?? '')
    .replace(/[авсАВС]/g, (ch) => CYRILLIC[ch])
    .toLowerCase()
    .replace(/\s*\+\s*/g, '+')
    .replace(/\s+/g, ' ')
    .trim();
  const i = CLASSES.findIndex(([, re]) => re.test(s));
  return i < 0 ? null : { label: CLASSES[i][0], rank: i };
}

/** @type {[string, RegExp][]} */
const FUELS = [
  ['Oil', /^(crude )?oil$/],
  ['Gas', /^((non-?|un)?associated |sales |coal seam |natural )?gas$|^coal bed methane$/],
  ['Condensate', /^(gas )?condensate$/],
  ['NGL', /^(ngl|lpg)$/],
  ['Liquids', /^(crude oil and condensate|oil and condensate|oil and gas condensate|liquids|liquid hydrocarbons)$/],
  ['Total', /^(hydrocarbons|oil and gas|\[not stated\])$/],
];
const fuelOf = (raw) => FUELS.find(([, re]) => re.test(String(raw ?? '').toLowerCase().trim()))?.[0] ?? null;
/** GEM's converted units → what the app shows */
const UNITS = { 'million bbl': ['million bbl', 1], 'million boe': ['million boe', 1], 'million m³': ['bcm', 1 / 1000] };
const round3 = (v) => Math.round(v * 1000) / 1000;

/**
 * One unit's reserve rows → [{ fuel, value, unit, label, year }] | null: per fuel the newest year, and of that year the
 * best class (a field can report gas as remaining reserves and oil as recoverable reserves in the same source).
 * Rows: [id, name, country, fuel, class, quantity, units, converted quantity, converted units, year] (the sheet's order).
 */
export function reservesOf(rows) {
  const kept = rows
    .map((r) => ({ cls: classOf(r[4]), fuel: fuelOf(r[3]), raw: String(r[3]).toLowerCase().trim(), value: Number(r[7]), unit: UNITS[String(r[8]).trim()], year: Number(r[9]) || null }))
    .filter((r) => r.cls && r.fuel && r.unit && r.value > 0);
  if (!kept.length) return null;
  const byFuel = new Map();
  for (const r of kept) {
    const k = `${r.fuel}|${r.unit[0]}`;
    if (!byFuel.has(k)) byFuel.set(k, []);
    byFuel.get(k).push(r);
  }
  return [...byFuel.values()].map((list) => {
    const year = Math.max(...list.map((r) => r.year ?? 0));
    const ofYear = list.filter((r) => (r.year ?? 0) === year);
    const rank = Math.min(...ofYear.map((r) => r.cls.rank));
    const seen = new Set();
    let value = 0;
    for (const r of ofYear.filter((x) => x.cls.rank === rank)) {
      if (seen.has(r.raw)) continue; // the same figure from a second source
      seen.add(r.raw); // parts of one fuel add up, e.g. associated + non-associated gas
      value += r.value * r.unit[1];
    }
    return { fuel: list[0].fuel, value: round3(value), unit: list[0].unit[0], label: CLASSES[rank][0], year: year || null };
  });
}

/** The workbook's sheets (Map name → rows) → { release, units: { unitId: reserves } }. */
export function gogetReserves(sheets) {
  const title = (sheets.get('About') ?? []).flat().find((c) => /Extraction Tracker\s*-\s*/.test(String(c ?? '')));
  const release = title ? String(title).replace(/^.*Extraction Tracker\s*-\s*/, '').trim() : null;
  const [head, ...rows] = sheets.get(SHEET) ?? [];
  if (!head) throw new Error(`"${SHEET}" missing from the workbook`);
  const col = (name) => {
    const i = head.findIndex((h) => String(h ?? '').trim() === name);
    if (i < 0) throw new Error(`column "${name}" missing from "${SHEET}"`);
    return i;
  };
  const cols = ['Unit ID', null, null, 'Fuel description', 'Reserves classification', null, null, 'Quantity (converted)', 'Units (converted)', 'Data Year'].map((n) => (n ? col(n) : -1));
  const byUnit = new Map();
  for (const r of rows) {
    const norm = cols.map((i) => (i < 0 ? null : r[i] ?? null));
    if (!norm[0]) continue;
    if (!byUnit.has(norm[0])) byUnit.set(norm[0], []);
    byUnit.get(norm[0]).push(norm);
  }
  const units = {};
  for (const [id, list] of byUnit) {
    const r = reservesOf(list);
    if (r) units[id] = r;
  }
  return { release, units };
}

/** scripts/data/goget-reserves.json, or an empty set when it has not been made. */
export function loadGogetReserves() {
  if (!existsSync(RESERVES_FILE)) return { release: null, units: {} };
  return JSON.parse(readFileSync(RESERVES_FILE, 'utf8'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/gogetReserves.mjs <GOGET workbook .xlsx>');
    process.exit(1);
  }
  const out = gogetReserves(readXlsx(readFileSync(file), { sheets: (n) => n === 'About' || n === SHEET }));
  mkdirSync(path.dirname(RESERVES_FILE), { recursive: true });
  const body = Object.entries(out.units)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, r]) => `    ${JSON.stringify(id)}: ${JSON.stringify(r)}`)
    .join(',\n');
  writeFileSync(
    RESERVES_FILE,
    `{\n  "source": "Global Energy Monitor, Global Oil and Gas Extraction Tracker, ${out.release} release",\n  "licence": "CC BY 4.0",\n  "release": ${JSON.stringify(out.release)},\n  "units": {\n${body}\n  }\n}\n`,
  );
  const counts = {};
  for (const r of Object.values(out.units).flat()) counts[r.label] = (counts[r.label] ?? 0) + 1;
  console.log(`[goget-reserves] ${out.release}: ${Object.keys(out.units).length} units with reserves → ${path.relative(process.cwd(), RESERVES_FILE)}`, counts);
}
