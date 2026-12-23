# Country Emissions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each country's CO₂ from burning oil and gas and from flaring, and its emissions from producing oil and gas, reported or estimated.

**Architecture:** A new global data source builds one file, `country-emissions.json`, from three downloads. Pure readers (`scripts/countryEmissionsCore.mjs`) and pure figures for the app (`src/lib/countryEmissions.ts`) carry the logic and the tests; the app loads the file only when a country, a country report or a fact box needs it.

**Tech Stack:** Node ≥ 22.18 build scripts, React 18 + TypeScript, Recharts via `Charts.tsx`, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-23-country-emissions-design.md`

## Global Constraints

- Oil and gas only: no coal, cement, national totals or per-person figures anywhere in the file or the UI.
- Burning is Mt CO₂; production is Mt CO₂e; reported methane (kt) counts × 29.8 (GWP100).
- A missing value is `null` and shows as "–", never 0.
- Reported figures: Norway, UK, Denmark, Netherlands only (NOR, GBR, DNK, NLD), always marked "Reported · offshore only". Climate TRACE is always marked "Estimate".
- The burning and production figures are never added together, and the page says they overlap.
- Climate TRACE activity, capacity and emission factors are not used (licence-restricted). Its points on the map stay as they are.
- No new dependencies. UI copy in English. Downloads only through `fetchRetry` (a test forbids bare `fetch(`).
- Checks before each commit: `npm test`, `npm run typecheck`, `npm run lint`. In this cloud session, prefix data builds with `NODE_USE_ENV_PROXY=1`.

## Review Focus

1. The file is not published yet, as on the first deploy, or fails to load: the report tab says the numbers arrive with the next data update; the country page and fact box simply show nothing extra. Nothing else breaks. (Task 3)
2. A country with no gas figure (89 of 222 in 2025): gas shows "–", and the chart and world share still work. (Task 2)
3. OSPAR and Climate TRACE have different last years: both figures are for the reported year, and if there is no estimate for that year only the reported one shows. (Task 2)
4. OSPAR writes "NI", "NA" or "ND" instead of a number: read as missing, not 0 and not NaN. (Task 1)
5. A country with emissions but no production (Iceland): only the burning part, with no empty production heading. (Tasks 2 and 3)

---

### Task 1: The data source

**Files:**
- Create: `scripts/countryEmissionsCore.mjs`, `scripts/fetch-country-emissions.mjs`, `scripts/countryEmissions.test.mjs`
- Modify: `scripts/sources.mjs` (world group), `scripts/build.mjs` (`GLOBAL_COUNTS`), `scripts/r2.mjs` (`APP_FILE` and header comment), `scripts/r2.test.mjs`, `package.json` (`fetch:country-emissions`), `src/lib/sourceCredits.ts` (`WORLD`), `docs/DATA_SOURCES.md`, `docs/LICENSING.md`

**Interfaces:**
- Consumes: `fetchRetry`, `parseCsv`, `round`, `dataDir`, `makeLog`, `runIfMain` (`lib.mjs`); `zipEntries`, `readXlsx` (`xlsx.mjs`).
- Produces, in `countryEmissionsCore.mjs`:
  - `readBurning(rows)`: `parseCsv` rows with header → `{ world: Series, countries: Map<iso3, Series & { name }> }`, with `Series = { from, oil, gas, flaring }` (aligned arrays, 3 decimals, `null` = missing), starting at the first year with a value above 0 in any of the three.
  - `readOspar(rows)`: rows of sheet `PtBTb6` → `Map<iso3, { from, co2: (Mt|null)[], ch4: (kt|null)[] }>` for the four countries.
  - `readRankings(json)`: Climate TRACE answer (tonnes) → `Map<iso3, Mt>`.
  - `emissionsProblems(file)`: `string[]`, empty when the file is plausible.
- Produces `public/data/country-emissions.json`:

```ts
{ fetchedAt, unit, note, sources: { name, url, licence }[],
  world: Series,
  countries: (Series & { code, name,
    reported?: { from, co2, ch4 },          // OSPAR
    estimate?: { from, co2e: (number|null)[] } })[] }  // Climate TRACE, Mt CO₂e
```

- [ ] **Step 1: Write the failing tests** in `scripts/countryEmissions.test.mjs`

```js
const HEAD = ['Country', 'ISO 3166-1 alpha-3', 'UN M49', 'Year', 'Total', 'Coal', 'Oil', 'Gas', 'Cement', 'Flaring', 'Other', 'Per Capita'];
const row = (name, iso, year, oil, gas, flaring) => [name, iso, '', String(year), '999', '999', oil, gas, '999', flaring, '', ''];

test('readBurning: oil, gas and flaring per country, a missing value stays null', () => {
  const { world, countries } = readBurning([HEAD,
    row('Norway', 'NOR', 1865, '', '', ''), row('Norway', 'NOR', 1866, '0.0036', '', ''), row('Norway', 'NOR', 1867, '19.78804', '10.799704', '1.375118'),
    row('Kosovo', 'KSV', 1867, '2.6', '', '0'),
    row('International Shipping', 'XIS', 1867, '700', '', ''), row('Kuwaiti Oil Fires', '', 1867, '451', '', '26'),
    row('Global', 'WLD', 1867, '12836.63', '8089.55', '461.96')]);
  assert.deepEqual(countries.get('NOR'), { name: 'Norway', from: 1866, oil: [0.004, 19.788], gas: [null, 10.8], flaring: [null, 1.375] });
  assert.deepEqual([...countries.keys()], ['NOR', 'XKS']); // the EIA's code for Kosovo; no shipping, fires or world
  assert.deepEqual(world, { from: 1867, oil: [12836.63], gas: [8089.55], flaring: [461.96] });
});

test('readBurning: a renamed column stops the build', () => {
  assert.throws(() => readBurning([HEAD.map((h) => (h === 'Flaring' ? 'Flares' : h)), row('Norway', 'NOR', 2025, '1', '1', '1')]), /Flaring/);
});

const OSPAR = [['Table 6: Emissions to air, 2015-2024*'], [null], ['CO2 (in million of tonnes)'], ['Country', 2023, 2024],
  ['Denmark', 0.9623, 1.0718, null], ['Germany', 0.001, 0.001], ['Netherlands', 'NI', 0.930526829], ['Norway', 9.79839, 9.30148], ['United Kingdom', 9.6134, 9.033], ['Total', 21, 20],
  [null], ['NOx (in thousand of tonnes)'], ['Country', 2023, 2024], ['Norway', 33, 31],
  ['CH4 (in thousand of tonnes)'], ['Country', 2023, 2024],
  ['Denmark', 0.2706, 1.8104], ['Netherlands', 3.53349, 3.097], ['Norway', 10.09643, 9.64244], ['United Kingdom', 20.9281, 19.33677]];

test('readOspar: CO₂ (Mt) and methane (kt) of the four countries; NI is missing', () => {
  const m = readOspar(OSPAR);
  assert.deepEqual([...m.keys()].sort(), ['DNK', 'GBR', 'NLD', 'NOR']);
  assert.deepEqual(m.get('NOR'), { from: 2023, co2: [9.798, 9.301], ch4: [10.096, 9.642] });
  assert.deepEqual(m.get('NLD').co2, [null, 0.931]);
});

test('readOspar: a country or a block that is gone, or another unit, stops the build', () => {
  assert.throws(() => readOspar(OSPAR.filter((r) => r[0] !== 'Norway')), /Norway/);
  assert.throws(() => readOspar(OSPAR.slice(0, 14)), /CH4/);
  assert.throws(() => readOspar(OSPAR.map((r) => (r[0] === 'CO2 (in million of tonnes)' ? ['CO2 (in tonnes)'] : r))), /CO2/);
});

test('readRankings: tonnes to Mt', () => {
  assert.deepEqual([...readRankings({ rankings: [{ country: 'NOR', gas: 'co2e_100yr', emissionsQuantity: 45050000 }] })], [['NOR', 45.05]]);
  assert.throws(() => readRankings({ rankings: [] }), /Climate TRACE/);
});

test('emissionsProblems: too few countries and an impossible world total', () => {
  const countries = Array.from({ length: 200 }, (_, i) => ({ code: `C${i}` }));
  const world = { from: 2025, oil: [12837], gas: [8090], flaring: [462] };
  assert.deepEqual(emissionsProblems({ world, countries }), []);
  assert.equal(emissionsProblems({ world, countries: countries.slice(0, 179) }).length, 1);
  assert.equal(emissionsProblems({ world: { ...world, oil: [3.5] }, countries }).length, 1);
});
```

- [ ] **Step 2: Run** `node --test scripts/countryEmissions.test.mjs`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `countryEmissionsCore.mjs`.** Columns are found by header name. Country codes must be three letters, without `XIA`, `XIS` and `WLD`; `KSV` becomes `XKS`. OSPAR blocks are found by their unit lines `CO2 (in million of tonnes)` and `CH4 (in thousand of tonnes)`, the years by the `Country` row below. Plausible world totals for the latest year, Mt CO₂: oil 9,000–16,000, gas 6,000–11,000, flaring 200–900; at least 180 countries.

- [ ] **Step 4: Run** the same command. Expected: all pass.

- [ ] **Step 5: Implement `build()` in `fetch-country-emissions.mjs`.** All requests carry a `User-Agent` (Zenodo answers 403 without one), and an answer that is not OK throws with its address.
  - Global Carbon Project: `https://zenodo.org/api/records/5569234/versions/latest` → the file whose `key` ends in `_MtCO2_flat.csv` → `links.self`.
  - OSPAR: `https://odims.ospar.org/en/submissions/ospar_discharges_offshore_<year>_01/` from last year backwards, at most four years, 404 = try the year before → the page's `.zip` link → the entry matching `/Part_?B.*\.xlsx$/i` → sheet `PtBTb6`.
  - Climate TRACE: `https://api.climatetrace.org/v7/rankings/countries?start=<y>-01-01&end=<y>-12-31&gas=co2e_100yr&subsectors=oil-and-gas-production,oil-and-gas-transport`, 2021 to last year.
  - `emissionsProblems` not empty → throw (`build.mjs` then keeps the published file). `estimate` is left out for a country that is under 0.01 Mt in every year.
  - Log the number of countries, the last year of each source and the size of the file.

- [ ] **Step 6: Register it.** `sources.mjs`, after `countries`: id `country-emissions`, label `Country emissions from oil & gas – Global Carbon Project / OSPAR / Climate TRACE`, kind `global`, group `world`, outputs `['country-emissions.json']`, `staleAfterDays: 400`. `GLOBAL_COUNTS['country-emissions.json']` = `{ countries, reported }`. Credits in `sourceCredits.ts`: Global Carbon Project (CC BY 4.0, zenodo.org/records/5569234), OSPAR Commission (copyright waived, odims.ospar.org), Climate TRACE (CC BY 4.0, climatetrace.org).

- [ ] **Step 7: Publish it.** `r2.mjs publish` uploads only the files `APP_FILE` names. First extend `scripts/r2.test.mjs`: a `public/data` with `country-emissions.json` publishes `v<version>/country-emissions.json`. Run `node --test scripts/r2.test.mjs` (expected: FAIL), add the file to the last pattern of `APP_FILE`, run again (expected: pass).

- [ ] **Step 8: Build the real file:** `NODE_USE_ENV_PROXY=1 npm run data:build country-emissions`. Expected: ✓, under 130 kB gzipped. Check in the file: Norway 2025 oil 19.788, gas 10.8, flaring 1.375; Norway reported 2024 CO₂ 9.301 and methane 9.642; Norway estimate 2024 45.05; no `reported` for Germany.

- [ ] **Step 9: Document** the three sources in `docs/DATA_SOURCES.md` (a section after "Country production and consumption") and `docs/LICENSING.md` (two new rows; the Climate TRACE row also names the country figures).

- [ ] **Step 10: Run the checks and commit:** `Country emissions: data source (Global Carbon Project, OSPAR, Climate TRACE)`.

---

### Task 2: The figures the app shows

**Files:**
- Create: `src/lib/countryEmissions.ts`
- Modify: `src/types.ts` (`CountryEmissions`, `CountryEmissionsFile`, as in Task 1's format), `scripts/countryEmissions.test.mjs`

**Interfaces, produced:**

```ts
export const CH4_CO2E = 29.8;
export interface BurningRow { year: number; oil: number | null; gas: number | null; flaring: number | null }
export function burningRows(s: EmissionSeries | null | undefined): BurningRow[];           // one per year, oldest first
export function latestBurning(s: EmissionSeries | null | undefined): BurningRow | null;    // newest year with any value
export function burningSum(r: BurningRow, fuel?: WorldFuel): number | null;                // 'total' (default) includes flaring; null if all are missing
export function worldShare(file: CountryEmissionsFile, c: CountryEmissions): number | null; // same year, oil + gas + flaring
export interface ProductionEmissions { year: number; reported: { co2e: number; co2: number; ch4Kt: number } | null; estimate: number | null }
export function productionEmissions(c: CountryEmissions): ProductionEmissions | null;
export function reportedRows(c: CountryEmissions): { year: number; co2: number | null; ch4: number | null }[];
export function reportedNote(file: CountryEmissionsFile, iso2: string): string | null;      // the fact box line
export const mt: (v: number | null) => string;  // "–", "19.8", "0.42", "4,512": 0 decimals from 100, 1 from 1, else 2
```

- [ ] **Step 1: Write the failing tests**

```js
const NOR = { code: 'NOR', name: 'Norway', from: 2024, oil: [20, 19.788], gas: [11, 10.8], flaring: [1.4, 1.375],
  reported: { from: 2023, co2: [9.798, 9.301], ch4: [10.096, 9.642] }, estimate: { from: 2023, co2e: [43.204, 45.05, 43.092] } };
const file = { world: { from: 2024, oil: [12700, 12836.631], gas: [8000, 8089.549], flaring: [450, 461.96] }, countries: [NOR] };

test('burning: the newest year, its sum per fuel and the share of the world', () => {
  assert.deepEqual(latestBurning(NOR), { year: 2025, oil: 19.788, gas: 10.8, flaring: 1.375 });
  assert.equal(burningSum(latestBurning(NOR)).toFixed(2), '31.96');
  assert.equal(burningSum(latestBurning(NOR), 'gas'), 10.8);
  assert.equal(worldShare(file, NOR).toFixed(4), '0.0015');
});

test('burning: a country without a gas figure', () => {
  const c = { code: 'XXX', name: 'X', from: 2024, oil: [1, 2], gas: [null, null], flaring: [null, 0] };
  assert.equal(latestBurning(c).gas, null);
  assert.equal(burningSum(latestBurning(c)), 2);
  assert.equal(burningSum(latestBurning(c), 'gas'), null);
  assert.equal(mt(null), '–');
});

test('production: reported and estimate for the same year, methane as CO₂e', () => {
  const p = productionEmissions(NOR);
  assert.equal(p.year, 2024);
  assert.equal(p.reported.co2e.toFixed(2), '9.59');
  assert.equal(p.estimate, 45.05);
});

test('production: no estimate for the reported year', () => {
  assert.equal(productionEmissions({ ...NOR, estimate: { from: 2025, co2e: [43] } }).estimate, null);
});

test('production: a year with CO₂ but no methane is not a reported year', () => {
  assert.equal(productionEmissions({ ...NOR, reported: { from: 2023, co2: [9.798, 9.301], ch4: [10.096, null] } }).year, 2023);
});

test('production: only an estimate is the newest one; next to nothing is null', () => {
  const only = { ...NOR, reported: undefined };
  assert.deepEqual(productionEmissions(only), { year: 2025, reported: null, estimate: 43.092 });
  assert.equal(productionEmissions({ ...only, estimate: { from: 2025, co2e: [0.004] } }), null);
  assert.equal(productionEmissions({ ...only, estimate: undefined }), null);
});

test('reportedNote: only for the four countries, by the map’s ISO2', () => {
  assert.equal(reportedNote(file, 'NO'), 'Norway reports 9.6 Mt CO₂e for all its offshore oil and gas in 2024. Climate TRACE’s estimate for the country is 45 Mt.');
  assert.equal(reportedNote(file, 'US'), null);
});
```

- [ ] **Step 2: Run** `node --test scripts/countryEmissions.test.mjs`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** ISO2 → ISO3 of the four: `NO`, `UK`, `DK`, `NL` (the atlas uses `UK`). `reportedNote` rounds the estimate to whole Mt from 10, else one decimal, and leaves its sentence out when there is no estimate.
- [ ] **Step 4: Run** the same command. Expected: all pass.
- [ ] **Step 5: Run the checks and commit:** `Country emissions: figures for the app`.

---

### Task 3: Report tab, country page and fact box

**Files:**
- Create: `src/app/useCountryEmissions.ts`, `src/components/CountryEmissions.tsx` (exports `EmissionsTab`, `EmissionsBlock`)
- Modify: `src/lib/data.ts`, `src/App.tsx`, `src/components/PlaceReport.tsx`, `src/components/Countries.tsx`, `src/components/FeatureDetail.tsx`, `src/styles.css`, `README.md`

**Interfaces:**
- Consumes: Task 2's functions and types.
- Produces:
  - `loadCountryEmissions()` in `data.ts`.
  - `useCountryEmissions(wanted: boolean): CountryEmissionsFile | null | 'missing'`: `null` while loading or waiting to try again, `'missing'` when it cannot be had (`keepTrying` says no `again`).
  - `<EmissionsTab name file country />`, `<EmissionsBlock file country fuel onReport? />`, with `country: CountryEmissions | null`.
  - `PlaceReport`: new props `emissions` (the hook's value), `emissionsOf: CountryEmissions | null`, `initialTab?: ReportTab`. `ReportTab` is exported and gains `'emissions'`.
  - `Countries`: new props `emissions`, `onEmissionsReport?: (iso3: string) => void`. `FeatureDetail`: new prop `emissions`.
  - `openReport(key: string, tab?: ReportTab)` in `App.tsx`.

- [ ] **Step 1: Loading.** `wanted` in `App.tsx` = a country report is open, or a country is open in Energy & trade, or the selected feature has `kind === 'emission'`, a `basin` and country NO, UK, DK or NL. The report's country is found by ISO3 through `iso2ByIso3`, as `usePlaceReport` does for the history.

- [ ] **Step 2: The report tab** (countries only; basins keep three tabs). Load the `dataviz` skill before the charts. Top to bottom, with this copy:
  - Heading `Burning oil and gas in <name>, <year>`; three `report-tiles`: value `19.8 Mt CO₂`, label `oil` / `gas` / `flaring`.
  - `<x> % of the world's CO₂ from oil, gas and flaring.` (`< 0.1 %` as elsewhere in the report)
  - Stacked areas of `burningRows`: `HC_COLORS.OIL`, `HC_COLORS.GAS`, `FLARE_COLOR`, legend and tooltip in Mt CO₂. The production chart in `PlaceReport.tsx` becomes one shared stacked chart that takes its series and unit.
  - Heading `Producing oil and gas, <year>`, only when `productionEmissions` is not null. A reported row (`9.6 Mt CO₂e`, `Reported · offshore only`, `9.3 Mt CO₂ and 9.6 kt methane`) and an estimate row (`45 Mt CO₂e`, `Estimate · Climate TRACE`, `production and transport, on land and offshore; refineries not included`).
  - With `reported`: two small bar charts side by side, CO₂ (Mt) and methane (kt) since the first year. Two charts, not two axes.
  - With both parts: `The two parts overlap: gas burned on platforms and gas flared count in both, so they cannot be added together.`
  - Source line from the file's `sources`, plus `A country's figure leaves out international shipping and aviation.` For Norway also a link: `Norway's own figure, which includes some plants on land: norskpetroleum.no` → `https://www.norskpetroleum.no/en/environment-and-technology/emissions-to-air/`.
  - `null`: `Loading…`. `'missing'`: `The emission figures arrive with the next data update.` No such country in the file: `No emission figures for <name>.`

- [ ] **Step 3: The country page.** `EmissionsBlock` in `CountryDetail` under the production and consumption table: kicker `Emissions`, then one line for burning the chosen fuel (`Burning oil, 2025` / `Burning gas, 2025` / `Burning oil and gas, with flaring, 2025`), one for production (reported, else estimate, marked as such), and the button `Emissions in the country report ›` when the country has an ISO2 in `iso2ByIso3`. Renders nothing while the file is loading or missing.

- [ ] **Step 4: The fact box.** In `EmissionBody`, for `p.basin`: `reportedNote(file, String(p.country))` as a paragraph above the existing explanation; nothing when it is `null`.

- [ ] **Step 5: Run the checks and `npm run build`.** Expected: all pass.

- [ ] **Step 6: Check in the browser.** `npm run data:pull`, then build `country-emissions` again so that the file lies in `public/data`, then `npm run dev`. With Playwright, in light and dark, at 1440 px and on an iPhone:
  - `?report=NO`: tab *Emissions* shows 19.8 / 10.8 / 1.4, 9.6 reported and 45 estimated.
  - `?report=US`: only the estimate. A basin report: three tabs.
  - Energy & trade → Norway: the block follows the oil / gas / both switch and its button opens the tab. Iceland (no production): only the burning line.
  - A Norwegian Climate TRACE basin on the map: the reported line. A US basin: no line.
  - With `country-emissions.json` answering 404: the report tab shows the "next data update" text, page and fact box are unchanged, and no error covers the app.
  - No sideways scrolling on the phone, and four tabs can be reached.

- [ ] **Step 7: README:** the country report's fourth tab, and `country-emissions.json` in the list of data files.

- [ ] **Step 8: Commit** `Country emissions: report tab, country page and basin fact box` and push to `claude/quirky-mayer-y7tl3t`.

## After the merge
The numbers show up once the data refresh has run: start it by hand for `country-emissions`, or wait for the 3rd of the month.
