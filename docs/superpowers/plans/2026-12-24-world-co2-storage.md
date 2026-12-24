# CO₂ storage worldwide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show where the oil and gas industry puts CO₂ underground worldwide, with storage and oil recovery told apart.

**Architecture:** The London Register's SQLite file becomes a fifth part of the `storage` source. A hand-kept list joined on the register's project id gives position, links and plain words. The tiles, search, map, list and fact box of the existing layer learn one more stage, `Oil recovery`.

**Tech Stack:** Node ≥ 22.18 (`node:sqlite`, `node:test`), React 18 + TypeScript, MapLibre, Recharts. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-world-co2-storage-design.md`

## Global Constraints

- A project is shown when its CO₂ goes into an oil or gas field, or comes from producing or processing oil and gas, and it has a figure from 2022 or later: 42 projects, 11 countries.
- Stages: `Storing`, `Oil recovery`, `Permitted`, `Exploring`. Colour `#0d9488` for all; diamond for oil recovery.
- Norway's three projects in the register are skipped; Sodir's data stays.
- A year without a figure is a gap, never 0. The latest year is named everywhere.
- Credit: London Register of Subsurface CO₂ Storage, CC BY 4.0. UI copy in English. No new dependencies.
- The North Sea sites do not change.

## Review Focus

- A new edition renames or drops a project id: the project is reported, the rest still build.
- The register's file cannot be read or has other tables: its projects stay as last published, the four regulators still update.
- A project whose earlier years measure something else than the latest: the total says it is a mix.
- Data published before this change (no `Oil recovery`, no `years`): list, map and fact box work as before.
- A project with a figure for one year only: no chart, and the total does not repeat the figure.

---

### Task 1: The register as data

**Files:** Create `scripts/storageRegister.mjs` (pure), `scripts/storageProjects.mjs` (hand list), `scripts/storageRegister.test.mjs`. Modify `scripts/fetch-storage.mjs`, `scripts/storageCore.mjs` (`combine`), `scripts/countriesCore.mjs`, `scripts/sources.mjs`.

**Interfaces – produces:**
- `PROJECTS: Record<projectId, {id, country, name, operator, at:[lon,lat], place, from, field?, plant?, note?, natural?, reviewed?}>`; `field`/`plant` = `{id,name}`; `place` = where the position is from (not published); `from` completes "CO₂ from"; `natural` = link that confirms natural deposits.
- `LEFT_OUT: Record<projectId, {why, ended?: true}>`; `SKIPPED = ['Norway']` by country.
- `register(rows, {url, today?}) → {features, problems}`; `rows = [{id, name, country, type, years:[{year, mt, method, basis}]}]`.
- Feature properties: `id, kind:'storage', stage, country, name, operator, at, from→'origin', field, plant, note, natural, latest` (Mt), `year, since` ("2016"), `total` (Mt), `years:{from, mt:(number|null)[]}, spread:number[], measure:'net'|'gross'|'unknown', mixed:true, url, credit:REGISTER_CREDIT`.
- `combineCountries(results, previous, {one, many, partOf?})`.

- [ ] **Step 1: failing tests** (`storageRegister.test.mjs`): the hand list has 42 projects, 14 + 28 by stage, 11 countries, unique ids, a `place`, `from` and operator each, and no id in both lists; a project becomes a feature with latest/year/since/total/years and a gap as null; method `cumulative_distributed` → `spread`; the basis table (null and `net_stored`, `program_net` → net; `gross_injected`, `co2_received` → gross; `not_stated` → unknown; from the latest year) and `mixed`; Norway skipped without a word; left-out project silent; unknown project not shown and reported; listed project gone from the register, or without figures, reported; last figure more than four years old reported, unless `reviewed` within four years; an `ended` project with a figure from 2022 on reported; a failed register keeps its own published projects while a country with the same code updates.
- [ ] **Step 2:** `node --test scripts/storageRegister.test.mjs` → FAIL, module not found.
- [ ] **Step 3:** implement; `readRegister()` in `fetch-storage.mjs`: Zenodo `records/15147435/versions/latest`, its one `.db` file, `node:sqlite`, the two queries. index.json gets `counts.recovering`.
- [ ] **Step 4:** tests pass; `node scripts/build.mjs storage` → 42 projects beside the regulators' areas, no problems.
- [ ] **Step 5:** commit.

### Task 2: Shared texts, tiles, search, previews

**Files:** Modify `shared/storageCore.ts`, `scripts/build-tiles.mjs`, `shared/previewCore.mjs`; test `scripts/storageApp.test.mjs`.

**Interfaces – produces (`storageCore.ts`):**
- `StorageStage` with `'Oil recovery'` second in `STAGES`; `StorageSite` gains `latest?`, `year?`.
- `storageInView(...) → {sites, more, exploring}`: at most `LIST_LIMIT = 10` of each stage, `more` = the rest.
- `storedText({latest, year, stored, since})` → "1.3 Mt in 2024" where there is a yearly figure.
- `storageAlso` also holds the field's or plant's name.
- `measureText(p): string | null`, `spreadText(years: number[]): string | null`.

- [ ] **Step 1: failing tests:** list order storing → oil recovery → permitted, largest first, Northern Lights' tonnes compared as Mt; ten of each, the rest in `more`; the three sentences, none for storage; `mixed` sentence; "2016–2019 and 2021"; search words; preview "Denver Unit – oil recovery with CO₂, United States" with the figure; tiles keep `latest` and `year`.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5:** commit.

### Task 3: Map, legend, list

**Files:** Modify `src/map/icons.ts` (`addStorageIcon`, a distance-field diamond so that hover and selection can widen its outline), `src/map/layers.ts` (`storage-recovery-marker`), `src/map/pickCore.ts`, `src/map/MapView.tsx`, `src/components/MapLegend.tsx`, `src/components/Emissions.tsx`, `src/components/LayerControl.tsx`, `src/types.ts`, `src/styles.css`; test `scripts/storageApp.test.mjs`.

- [ ] **Step 1: failing tests:** a click takes the diamond over fields and platforms, the circle over the diamond.
- [ ] **Step 2–4:** fail → implement → pass; typecheck, lint. **Step 5:** commit.

### Task 4: Fact box, sources, docs

**Files:** Create `src/components/StorageYears.tsx`. Modify `src/components/FeatureDetail.tsx`, `src/lib/creditsCore.ts`, `src/lib/glossary.ts`, `scripts/sources.mjs`, `README.md`, `docs/DATA_SOURCES.md`, `docs/LICENSING.md`; test `scripts/storageApp.test.mjs`.

- [ ] **Step 1: failing test:** *About the data* credits the register with CC BY 4.0.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** build tiles; look at the world, Texas, a fact box of each kind, dark, light and phone.
- [ ] **Step 6:** commit.

## Closing checks

`npm test`, `npm run typecheck`, `npm run lint`, a production build and `node scripts/check-data.mjs`: all pass.
