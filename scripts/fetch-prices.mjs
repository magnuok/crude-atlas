#!/usr/bin/env node
/**
 * What oil and gas cost, one price a year from 1859 to today, and US consumer prices to take inflation out.
 *
 *   oil   the US price at the well until 1959 (U.S. EIA; scripts/data/us-oil-price.json, it does not change any more),
 *         Brent from 1960 (World Bank Commodity Price Data, "Pink Sheet"): US prices were controlled in the 1970s and
 *         do not show what the world paid
 *   gas   US (Henry Hub) and Europe from 1960, LNG to Japan from 1977 (World Bank)
 *   CPI   U.S. Bureau of Labor Statistics: from 1913 its index (through FRED); before it the estimates in its Handbook
 *         of 1973 (scripts/data/us-cpi-before-1913.json), scaled to meet the index in 1913
 *
 * Output: public/data/prices.json. The last year day by day is scripts/fetch-live-prices.mjs.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { dataDir, getBuffer, makeLog, runIfMain, savedCopy, writer } from './lib.mjs';
import { FRED_URL, RANGE, WORLD_BANK_PAGE, buildYearly, checked, monthlyFileUrl, parseFred, parsePinkSheet } from './pricesCore.mjs';
import { readXlsx } from './xlsx.mjs';

const CACHE = path.resolve('.cache/prices');
const log = makeLog('prices');
const table = async (name) => JSON.parse(await readFile(new URL(`./data/${name}.json`, import.meta.url), 'utf8'));

/** The World Bank's monthly prices of oil and gas, checked: { brent, us, europe, japan }. */
export async function fetchPinkSheet() {
  const buf = await savedCopy(path.join(CACHE, 'CMO-Historical-Data-Monthly.xlsx'), 1, async () => {
    const url = monthlyFileUrl(String(await getBuffer(WORLD_BANK_PAGE)));
    log('downloading', url);
    return getBuffer(url);
  }, log);
  const pink = parsePinkSheet(readXlsx(buf, { sheets: (name) => name === 'Monthly Prices' }).get('Monthly Prices') ?? []);
  for (const [id, points] of Object.entries(pink)) checked(`World Bank ${id}`, points, id === 'brent' ? RANGE.oil : RANGE.gas);
  return pink;
}

export async function build() {
  const [usOil, cpiOld, pink, cpi] = await Promise.all([
    table('us-oil-price'), table('us-cpi-before-1913'), fetchPinkSheet(),
    savedCopy(path.join(CACHE, 'CPIAUCNS.csv'), 1, () => getBuffer(FRED_URL('CPIAUCNS')), log).then((b) => checked('US consumer prices', parseFred(String(b)), RANGE.cpi)),
  ]);
  const file = buildYearly({ usOil, cpiOld, cpi, pink });
  await writer(dataDir())('prices.json', { fetchedAt: new Date().toISOString(), ...file });
  log(`${file.from}–${file.to} (${file.months} months of ${file.to}), in dollars of ${file.baseYear}`);
}

runIfMain(import.meta.url, build);
