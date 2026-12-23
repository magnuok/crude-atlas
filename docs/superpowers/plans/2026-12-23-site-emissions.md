# CO₂ per site – implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reported CO₂ per site in the UK, Norway, Denmark and the Netherlands, in the fact boxes and in *Emissions*, in place of the estimates there.

**Architecture:** A new layer source `site-emissions` (target `emissions`) writes one point per site. `build-tiles.mjs` drops the estimates it replaces and hangs each site's figures on its field, platforms or plant in the lookup, so the fact boxes need no extra download. The app tells reported from estimated by one property, `reported`.

**Tech stack:** Node ≥ 22.18 scripts, React 18, TypeScript, MapLibre, Recharts. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-23-site-emissions-design.md`

## Global constraints
* English UI copy. CO₂ only, never "CO₂e", for reported figures. Sites that are not oil and gas stay out.
* A reported 0 is 0, a missing year is `null` and a gap. Only sites in the hand-kept list are shown.
* UK carbon × 44/12 = CO₂. Values in the data are Mt CO₂, rounded to 1 t (6 decimals).
* Each of the four countries fails on its own and keeps what was last published.
* Data is never committed. Develop and push only on `claude/quirky-mayer-y7tl3t`.

## Review focus
1. A country's sites missing from the published data: its estimates must still show. (Task 2)
2. A site whose last figure is older than its country's latest year: figures in the fact box, no circle, not in totals. (Tasks 1, 2)
3. A saved or shared link to a replaced refinery (`ctrace-…`). (Task 2)
4. Several UK sites on one field, several fields behind one Norwegian figure. (Tasks 2, 4)
5. A platform on the list that has left the atlas. (Task 1)

## Feature (the contract between the tasks)
```js
{ id: 'no-emission-86', kind: 'emission', reported: true, country: 'NO', name: 'Gullfaks', type: 'Reported CO₂',
  from: 2008, vols: [1.059788, …, null, 0.551800], year: 2025, latest: 0.5518, // latest = 0 when there is no figure for `year`
  covers: 'the whole Gullfaks field area', on: 'no-field-43686', also: ['no-field-…'], replaces: ['ctrace-…'], land: true,
  credit: 'EU emissions trading register', url: 'https://…' }
```
`on` = the main object (field, platform or plant); absent for a site without one. `year` = the country's latest year.
Attached to atlas objects in the lookup: `co2: [{ id, name, from, vols, year, latest, covers, credit, url, main }]`,
`main: true` on the object in `on`.

---

### Task 1: data source
**Files:** create `scripts/siteEmissionsCore.mjs`, `scripts/siteEmissionsList.mjs`, `scripts/fetch-site-emissions.mjs`, `scripts/countriesCore.mjs` (the `combine` of `storageCore.mjs`, moved), `scripts/hosts.mjs` (`fieldHosts`, `bboxOf`, moved from `build-tiles.mjs`); modify `scripts/sources.mjs`, `scripts/storageCore.mjs`, `scripts/build-tiles.mjs`, `package.json`; test `scripts/siteEmissions.test.mjs`.

**Interfaces – produces:**
* `readRegister(rows) → Map<'NO|86', {name, activity, years: Map<year, Mt|null>}>`; `readInventory(rows) → Map<'11426', {name, operator, sector, offshore, at, years}>`
* `sitesOf(country, list, records, { place, previous }) → { features, problems }`; `place(id) → [lon, lat] | null`
* `latestYear(records) → number`: the last year for which at least half of the listed sites have a figure
* `unlisted(country, records, { sites, ignore }) → string[]`, `againstOspar(country, features, countryEmissions) → string | null`
* `combine(results, previous, { one: 'area', many: 'areas' })`
* `SITES` rows: `{ country, no: '86' | ['8051', '11971'], name, on, also?, covers?, land?, replaces? }`; `IGNORE: Record<country, string[]>`

- [ ] Tests first: carbon → CO₂; `n/a`, `Excluded` and blanks → `null`, `0` → 0; two inventory lines for one site and year are added, two numbers too; easting/northing → lon/lat within 200 m of a known platform; `latestYear` ignores a year only a few sites have; a closed site gets `latest: 0`; no `on` → inventory position; `on` gone from the atlas → last published position and a problem; unlisted site reported, ignored one not; > 15 % from OSPAR reported, the Netherlands never; one country failing keeps the published sites; every `SITES` number unique per country.
- [ ] Run `node --test scripts/siteEmissions.test.mjs`. Expected: FAIL, module not found.
- [ ] Implement. Register: the workbook with the highest year on the Commission's Union Registry page, header row = the one that has `REGISTRY_CODE`. Inventory: the workbook on its point source page; the parsed oil and gas rows are cached under `.cache/naei/<file name>.json`, so a known edition is not downloaded again.
- [ ] Fill `SITES` from both workbooks: every oil and gas site with a figure in one of the last three years. A UK site without a sure platform has no `on`.
- [ ] Build it: `NODE_USE_ENV_PROXY=1 node scripts/build.mjs site-emissions --no-tiles`. Expected: 4 countries, UK offshore 2024 ≈ 9.2 Mt, Norway ≈ 8.8, Denmark ≈ 1.09, no unexplained problems.
- [ ] `npm test`, commit "CO₂ per site: data from the EU register and the UK inventory".

### Task 2: tiles, lookup, search, link previews
**Files:** modify `scripts/build-tiles.mjs`, `src/lib/search.ts`, `shared/previewCore.mjs`, `functions/share-image.js` if needed; create `shared/siteEmissionsCore.ts`; test `scripts/siteEmissions.test.mjs`, `scripts/search.test.mjs`.

**Interfaces – produces (`shared/siteEmissionsCore.ts`):**
* `mergeEmissions(estimates, reported) → { features, aliases: Map<oldId, siteId> }`: drops basins of countries that have reported sites and refineries named in `replaces`
* `co2ByObject(sites) → Map<objectId, Co2[]>`; `co2Text(mt) → '1.5 Mt' | '552 kt' | '0.3 kt' | '0 kt'`

- [ ] Tests first: a country without reported sites keeps its basins and refineries; a refinery without a reported figure stays; alias from the old id; `main` only on `on`; two sites on one field; `co2Text` at 1.4854, 0.5518, 0.0003, 0; a site with `latest: 0` is not in the tiles or `totals`; search leaves `site-emissions` rows out while a preview finds them.
- [ ] Implement; every record under an old id is written to the lookup with the site's properties. UK sites are also hung on the field their platform belongs to (`main` absent), Norwegian and Danish ones on the field's surface platforms.
- [ ] `node scripts/build-tiles.mjs` (about 1 min). Expected: no basin circle in the four countries, `totals.emissions` lower than before.
- [ ] `npm test`, commit "CO₂ per site: tiles, lookup and link previews".

### Task 3: map, legend and list
**Files:** modify `src/map/layers.ts`, `src/map/MapView.tsx`, `src/types.ts`, `src/components/{Emissions,MapLegend,LayerControl}.tsx`, `src/lib/glossary.ts`, `src/App.tsx`; test `scripts/siteEmissions.test.mjs`.

- [ ] Tests first: `emissionOpacity`/`emissionRadius` expressions tell reported, estimated refinery and basin apart; `sourceText({ value, reported })` gives "552 kt" and marks estimates; ids `no-emission-86` resolve to the emissions layer.
- [ ] Implement. Reported 0.75, estimated refinery 0.35, basin 0.18. Sites and refineries grow faster than basins when zooming in, because a 0.3 Mt platform is otherwise always at the minimum size.
- [ ] Look at it in the browser: world, North Sea, dark, phone, legend, list, click. `npm test`, typecheck, lint, build. Commit "CO₂ per site: map, legend and list".

### Task 4: fact boxes and documentation
**Files:** create `src/components/SiteCo2.tsx`; modify `src/components/{FeatureDetail,DataAdmin}.tsx`, `src/lib/creditsCore.ts`, `README.md`, `docs/DATA_SOURCES.md`, `docs/LICENSING.md`; test `scripts/siteEmissions.test.mjs`.

**Interfaces:** `<SiteCo2 sites={Co2[]} estimate? onPick />` on fields, facilities and the site's own fact box. `co2Rows(site) → {year, v: number | null}[]`, `co2Change(site) → number | null` in `shared/siteEmissionsCore.ts`.

- [ ] Tests first: a gap stays `null`; change is `null` after a gap or a 0; the refinery's estimate sentence; credits of `site-emissions`.
- [ ] Implement: `main` → tile, change, chart, "Reported by the operator and checked. CO₂ only, without methane. Covers …", source; one other site → a line with a link; several → a list with the latest year each.
- [ ] Browser: Gullfaks, Gullfaks A, Ekofisk, Forties, Elgin PUQ, Mongstad, Kårstø, Fawley, Dan, K14, an old `ctrace-` link, phone and dark. All checks. Commit "CO₂ per site: fact boxes and sources".
