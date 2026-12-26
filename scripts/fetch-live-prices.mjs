#!/usr/bin/env node
/**
 * The last year of oil and gas prices for the price row and the Prices page: public/data/live/prices.json.
 *
 *   daily     Brent, WTI and US gas (Henry Hub) – U.S. EIA through FRED, published in batches about once a week
 *   monthly   gas in the US, Europe and Japan (LNG) – World Bank "Pink Sheet", early each month
 *
 * Run every day by .github/workflows/prices.yml. Starts from the file of the run before (r2.mjs pull-live prices): a
 * source that fails keeps its last prices. The file is written first and the run fails after, so that it is seen.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fetchPinkSheet } from './fetch-prices.mjs';
import { dataDir, fetchRetry, makeLog, runIfMain } from './lib.mjs';
import { FRED_URL, RANGE, checked, livePriceProblems, mergeLive, parseFred } from './pricesCore.mjs';

const OUT = dataDir('live', 'prices.json');
const DAILY = { brent: ['DCOILBRENTEU', RANGE.oil], wti: ['DCOILWTICO', RANGE.oil], us: ['DHHNGSP', RANGE.gas] };
/** a source that does not answer in this time has failed: the others are not to wait for it */
const LIMIT_MS = 120_000;
const log = makeLog('live-prices');

async function daily(id, range) {
  const r = await fetchRetry(FRED_URL(id, new Date(Date.now() - 420 * 864e5).toISOString().slice(0, 10)), { signal: AbortSignal.timeout(LIMIT_MS) });
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
  return checked(id, parseFred(await r.text()), range);
}

/** What came, or the Error. */
const settle = (promise) => {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${LIMIT_MS / 1000} s`)), LIMIT_MS); });
  return Promise.race([promise, late]).catch((e) => (e instanceof Error ? e : new Error(String(e)))).finally(() => clearTimeout(timer));
};

export async function build() {
  const now = Date.now();
  const before = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
  const [pink, ...days] = await Promise.all([settle(fetchPinkSheet()), ...Object.values(DAILY).map(([id, range]) => settle(daily(id, range)))]);
  const { file, problems } = mergeLive(before, {
    daily: Object.fromEntries(Object.keys(DAILY).map((id, i) => [id, days[i]])),
    monthly: Object.fromEntries(['us', 'europe', 'japan'].map((id) => [id, pink instanceof Error ? pink : pink[id]])),
  }, now);
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(file));
  for (const [kind, series] of Object.entries(file)) if (kind !== 'generatedAt') log(kind, Object.entries(series).map(([id, p]) => `${id} ${p.at(-1)?.join(' ') ?? '–'}`).join(', '));
  problems.push(...livePriceProblems(file, now));
  if (problems.length) throw new Error(`some prices are not up to date:\n  ${problems.join('\n  ')}`);
}

runIfMain(import.meta.url, () => build().then(() => process.exit(0)));
