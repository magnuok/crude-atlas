# Panel Place Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The panel always shows a place the user chose, names it and the basis of its numbers, ranks companies within it, and goes back with the system's back and a swipe.

**Architecture:**
- Pure logic lives in two plain-JS cores with `.d.mts` types, tested with `node --test`, like `lensCore` and `browseCore`:
  - `placeCore` decides what a place is called, what it counts and on what basis.
  - `navCore` maps panel state ⇄ URL and decides push or replace.
- App holds one `place` and wires both cores.
- New components: `PlaceBar` and `PlaceSummary`. New hook: `useSwipeBack`.

**Tech Stack:** React 18 + TypeScript, Vite, MapLibre, node:test, Playwright (pre-installed Chromium).

**Spec:** `docs/superpowers/specs/2026-12-13-panel-place-design.md`

## Global Constraints

- **Place values:** `world`, `c:XX` (ISO-2, upper case), `b:<basin id>`, `view` (with a snapshot box `[w, s, e, n]`). The URL parameter is `where`, and old `?browse=…&where=…` links must keep working.
- **Companies with region-level reported data:** `no` (Sodir), `uk` (NSTA), `dk` (Danish Energy Agency), `br` (ANP), `gom` (BOEM/BSEE). Every other region is GEM estimates.
- **Net reserves** only when every field counted in the place has region `no`.
- **Copy:**
  - Data line:
    - `Reported data: <sources joined by ", ">`
    - `Estimates (GEM) – not company-reported`
    - `Reported where available, estimates elsewhere`
  - Reserves label: `Norwegian shelf only` (metric) and `MSm³ o.e. net reserves (Norwegian shelf)` (company tile).
  - Rank: `#N worldwide`.
  - Map area name: `Map area · A, B, C` + ` +N` when more than 3 countries.
- **Swipe:**
  - It fires when dx > 70 px and |dy| < dx / 2.
  - Direction is decided after 10 px of movement.
  - No start within 20 px of the left screen edge, nor on `.chart`, `.treemap`, `select`, `input`, `textarea` or a horizontally scrollable element.
  - Phone sheet only, while half or full.
- **History:**
  - pushState when the page key changes, else replaceState.
  - `history.state = { ca: true, depth }`, where depth 0 is the arrival entry.
- **Commits:** subject, blank line, then the two trailer lines (`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, `Claude-Session: https://claude.ai/code/session_01PUqwPbYd19gvudeedXpGHA`). Push to `claude/gifted-shannon-iq21rb` after each task.

## Review Focus

1. **A deep link `?id=…` followed by "←"** must land on the parent page and stay on the site, not call `history.back()` out of it. Covered in Task 5's Playwright step.
2. **A vertical scroll of a long list on the phone** must never trigger back, even with a diagonal finger. Covered in Task 6's Playwright step.
3. **Clearing the map's country focus (✕)** must reset the place to Whole world on every tab, and Companies must update. Covered in Task 3's Playwright step.
4. **Net reserves selected in Norway, then the place changed to the world**, must fall back to Equity rather than show an empty ranking. Covered in Task 4's unit test of `metricsFor`.
5. **Map area chosen at zoom 2 (the whole world in the box)** must still name its countries and not throw. Covered in Task 1's test `areaCountries handles a whole-world box`.

---

### Task 1: placeCore

**Files:**
- Create: `src/lib/placeCore.mjs`, `src/lib/placeCore.d.mts`
- Test: `scripts/place.test.mjs`
- Modify: `src/components/Browse.tsx` (the companies case calls `companiesInPlace`)

**Interfaces:**
- Consumes: `inWhere(row, where, viewBox)` and `rowsOf` from `browseCore.mjs`; `regionById(id).sourceShort` is passed in as a map, not imported (the core stays free of Vite imports).
- Produces:
  - `type Place = { where: string; viewBox?: [number, number, number, number] }`
  - `placeRows(rows: BrowseRow[], place: Place): BrowseRow[]`
  - `areaCountries(fields: BrowseRow[], box): { names: string[]; more: number }`. Names are country codes, top 3 by `oe12`.
  - `placeLabel(place, { countryName: (c) => string, basinName: (id) => string, area?: { names: string[]; more: number } }): string`
  - `dataBasis(regionIds: string[], sources: Record<string, string>): { kind: 'reported' | 'estimates' | 'mixed'; text: string }`
  - `reservesAvailable(fields: BrowseRow[]): boolean`
  - `companiesInPlace(companies: Company[], fields: BrowseRow[] | null): { c: Company; equity: number; operated: number; n: number; reserves: number }[]`. `fields === null` means the world: use the company totals, with `reserves = c.remainingNet`. For a place, sum the fields in it; `reserves` is the share of `c.remainingNet` that falls in the place, counting a company as in the place only if it has a field there.
  - `REPORTED_REGIONS: string[]` = `['no', 'uk', 'dk', 'br', 'gom']`

- [ ] **Step 1: Write the failing tests** in `scripts/place.test.mjs`:
  - `placeRows keeps only rows in a country, a basin, a box`: rows `{country:'NO',basin:'north-sea',lon:3,lat:60}` and `{country:'GB',basin:'north-sea',lon:1,lat:57}`.
    - `c:NO` → 1 row.
    - `b:north-sea` → 2.
    - `view` with box `[2,59,4,61]` → 1.
  - `areaCountries names the top three by production and counts the rest`: 5 countries → `names.length === 3`, `more === 2`, order by summed `oe12`.
  - `areaCountries handles a whole-world box`: box `[-180,-85,180,85]` → all countries counted; no throw.
  - `placeLabel`:
    - `world` → `Whole world`
    - `c:NO` → `Norway`
    - `view` with area `{names:['NO','GB','DK'],more:1}` → `Map area · Norway, United Kingdom, Denmark +1`
  - `dataBasis`:
    - `['no']` → `{kind:'reported', text:'Reported data: Sodir'}`
    - `['no','uk']` → `Reported data: Sodir, NSTA`
    - `['me']` → `{kind:'estimates', text:'Estimates (GEM) – not company-reported'}`
    - `['no','me']` → `kind:'mixed'`
    - `[]` → `estimates`
  - `reservesAvailable`:
    - all `region:'no'` → true
    - one `uk` → false
    - empty → false
  - `companiesInPlace`, with company A holding field f1 (NO, share 50, oe12 10, operator) and f2 (GB, share 100, oe12 4), `remainingNet` 20:
    - world → equity = `c.equity12`
    - place fields `[f1]` → equity 5, operated 10, n 1
    - place fields `[]` → A excluded

- [ ] **Step 2: Run** `node --test scripts/place.test.mjs`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `src/lib/placeCore.mjs` and its `.d.mts`.
  - The `Company` and `BrowseRow` types are imported in the `.d.mts` from `../types` and `./browseCore.mjs`.
  - Countries in `placeLabel` use the passed `countryName`; tests pass a small map.

- [ ] **Step 4: Replace the companies computation** in `Browse.tsx`'s `rows` memo with `companiesInPlace(companies.companies, q.where === 'world' ? null : placeFields)`.

- [ ] **Step 5: Run** `node --test scripts/*.test.mjs && npx tsc --noEmit`. Expected: all pass.

- [ ] **Step 6: Commit** `Place core: place names, map-area countries, data basis, reserves availability, companies in a place`.

### Task 2: navCore

**Files:**
- Create: `src/lib/navCore.mjs`, `src/lib/navCore.d.mts`
- Test: `scripts/nav.test.mjs`

**Interfaces:**
- Produces:
  - `type NavState = { tab: 'explore'|'companies'|'nearby'|'more'; lens: string; where: string; browse: BrowseQuery|null; id: string|null; company: string|null; about: boolean; focus: string|null; country: string|null; year: number|null }`
  - `pageKey(s: NavState): string`. Built from tab, lens, `browse?.what`, `browse?.type`, whether a list is open, id, company and about. It does not include where, sort, filters, focus, country or year.
  - `paramsFromState(s: NavState): Record<string, string>`: the exact parameters App writes today, plus `where` whenever it is not `world` (also without a list), and `tab=companies` for the Companies tab. Keys with nothing to say are omitted.
  - `stateFromParams(p: URLSearchParams, fallback: NavState): NavState`. It is the inverse, and reuses `queryFromParams` for the list.
  - `shouldPush(prev: NavState, next: NavState, opts?: { fromMap?: boolean }): boolean`. It is true when `pageKey` differs, except that a feature-to-feature change with `fromMap` is false.

- [ ] **Step 1: Write the failing tests:**
  - `a sort change is not a new page`: two states that differ only in `browse.sort` → `shouldPush` false.
  - `list → feature is a new page`.
  - `a map click from one feature to another replaces`: `id:'a'` → `id:'b'` with `{fromMap:true}` → false; without the flag → true.
  - `where round-trips without a list`: `paramsFromState({…, where:'c:NO', browse:null})` gives `{where:'c:NO'}`, and `stateFromParams` gives back `where:'c:NO'`.
  - `old list links still parse`: `?browse=fields&where=c:BR` → `browse.what==='fields'`, `where==='c:BR'`.
  - `tab=companies round-trips`.

- [ ] **Step 2: Run** `node --test scripts/nav.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement** `navCore.mjs` and its `.d.mts`.

- [ ] **Step 4: Run** `node --test scripts/*.test.mjs`. Expected: all pass.

- [ ] **Step 5: Commit** `Nav core: panel state ⇄ URL and push-or-replace by page`.

### Task 3: Place in App, PlaceBar, PlaceSummary

**Files:**
- Create: `src/components/PlaceBar.tsx`, `src/components/PlaceSummary.tsx`
- Modify: `src/App.tsx`, `src/components/Browse.tsx`, `src/styles.css`
- Delete: `src/components/Explore.tsx`

**Interfaces:**
- Consumes: placeCore (Task 1).
- Produces:
  - App: `place: Place` state (init from `?where=`), `setPlace(where: string)` (takes the view snapshot for `view`), `placeFields: BrowseRow[] | null` (null for world), `placeRegions: string[]`.
  - `PlaceBar` props: `{ place, label, basis, countries, basins, onPlace(where), onShow?: () => void, onAbout: () => void, moved: boolean, onUseArea: () => void }`
  - `PlaceSummary` props: `{ place, fields: BrowseRow[] (place rows, sorted oe12), worldTotal: number, countriesCount, officialRegion: string | null, onPickField(row), onAllFields(), onAllCompanies(), onOfficial(), onQuery, nearMe }`
  - `BrowseQuery.where` is always set from `place.where` by App.

- [ ] **Step 1: App state.**
  - Add `place` and `setPlace`.
  - The list query takes `where` from `place` when rendered.
  - `setPlace('c:XX')` calls the existing `showPlace` (focus + fly); `b:` flies; `view` stores `view.bounds`; `world` clears `focusCountry`.
  - `focusOnCountry(iso3)` and the map's country click in the Oil & gas lens call `setPlace('c:'+iso2)`.
  - The focus chip's ✕ calls `setPlace('world')`.

- [ ] **Step 2: Build `PlaceBar`** from the spec sketch.
  - Its select holds the options Browse's Where select has today. Move that markup and delete it from Browse.
  - It shows the data line from `dataBasis(placeRegions, sources)` and an ⓘ that opens About data.
  - It renders "↻ Use current map area" when `moved`.
  - It shows on the Explore tab in Oil & gas and on the Companies tab in every lens.

- [ ] **Step 3: Build `PlaceSummary`.** It contains, in order:
  - the figures row
  - top 5 fields with "All fields ›"
  - top 5 operators with "All companies ›"
  - the official statistics link when `officialRegion`
  - the near-me slot
  - type chips and top lists (moved from Browse's `StartPage`); they open within the place, and a top list's title names it ("Largest fields · Norway")

  `officialRegion` is the place's single region when the place is a country or basin whose rows all share one region that has a summary. It opens `Overview` (rendered by App with `← <place name>` back).

  Delete `StartPage` and `PlaceHeader` from Browse, and the in-view branch and `Explore` import from App. Delete `Explore.tsx`.

- [ ] **Step 4: Countries / Basins rows** call `setPlace(…)` and close the list (`setBrowse(null)`).
  - A list title becomes `Fields · Norway`.
  - The Countries list ignores the place.
  - The Basins list filters to basins with fields in the place.

- [ ] **Step 5: Styles.** Add `.place-bar` (a sticky top row inside `.panel-scroll`), `.place-basis` and `.place-summary`. On the pages with the bar, remove the kicker + h2.

- [ ] **Step 6: Verify** with `npx tsc --noEmit && node --test scripts/*.test.mjs && npm run build`, then a Playwright run (phone 390×844 and desktop):
  - The start page shows `📍 Whole world`.
  - Choosing Norway shows Norway's figures, and the map gets the focus chip.
  - ✕ on the chip returns to Whole world.
  - Countries → Brazil sets the place to Brazil.
  - Map area names its countries.

- [ ] **Step 7: Commit** `Panel: one chosen place – place bar and place summary replace "In view"`.

### Task 4: Companies in the place

**Files:**
- Modify: `src/components/Companies.tsx`, `src/App.tsx`, `src/lib/placeCore.mjs` (+ `.d.mts`, test)

**Interfaces:**
- Consumes: `companiesInPlace`, `reservesAvailable`, `dataBasis` (Task 1); `place`, `placeFields` (Task 3).
- Produces:
  - `metricsFor(fields: BrowseRow[] | null): Metric[]` in placeCore. It returns `['equity12','operated12']`, plus `'remainingNet'` only when `reservesAvailable(fields)`. The world (`null`) never gets reserves.
  - `CompanyList` props: `{ ranked: ReturnType<typeof companiesInPlace>, placeName: string, basis: string, metrics: Metric[], cutoff, note, onPick }`. The scope props are removed.

- [ ] **Step 1: Failing test** `metricsFor drops reserves outside Norway`:
  - null → no `remainingNet`
  - all-`no` fields → includes it
  - mixed → not

- [ ] **Step 2: Implement `metricsFor`** and run the tests to pass.

- [ ] **Step 3: Rework `CompanyList`:**
  - Heading `Who produces in <place>?` (`in the world` for world); no kicker, no scope toggle.
  - The metric segment comes from `metrics`. A selected metric not in `metrics` falls back to `equity12`.
  - The reserves segment reads `Net reserves` with the subline `Norwegian shelf only`.
  - The hint is `<metric hint> · <basis text>`.
  - Treemap and ranking use `ranked`.

  App passes `companiesInPlace(allCompanies.companies, placeFields)` and loads `browse.json` whenever the place is not world.

- [ ] **Step 4: `CompanyDetail`:**
  - Show the reserves tile only when `remainingNet > 0`, labelled `MSm³ o.e. net reserves (Norwegian shelf)`. When there is none, the tile row shows equity and operated only.
  - The kicker reads `Company · #N worldwide`.

- [ ] **Step 5: Verify:**
  - `npx tsc --noEmit && node --test scripts/*.test.mjs`
  - Playwright: on world, Net reserves is absent. On Norway it is present and Equinor ranks first. Switching back to world while it is selected shows Equity.

- [ ] **Step 6: Commit** `Companies: ranked within the place; net reserves only on the Norwegian shelf, labelled`.

### Task 5: History and back

**Files:**
- Modify: `src/App.tsx`, `src/components/FeatureDetail.tsx`, `src/components/Companies.tsx`, `src/components/Browse.tsx`, `src/components/Overview.tsx`, `src/components/VesselDetail.tsx` (wherever a "←" calls its own handler)

**Interfaces:**
- Consumes: navCore (Task 2).
- Produces:
  - App: `goBack(): void`. It calls `history.back()` when `history.state?.depth > 0`. Otherwise it calls `parentOf(current)()`, which does what that page's "←" does today, then `replaceState`.
  - `pick(id, entry?, opts?: { fromMap?: boolean })`; the map's `onSelect` passes `fromMap: true`.

- [ ] **Step 1: Write the URL with navCore.** Replace the body of the URL effect with `paramsFromState(navState)`. Use `shouldPush(prevNav.current, navState, { fromMap: lastPickFromMap.current })` to choose `pushState({ ca: true, depth: d + 1 })` or `replaceState({ ca: true, depth: d })`. On first load, `replaceState({ ca: true, depth: 0 })`.

- [ ] **Step 2: Handle `popstate`.**
  - `stateFromParams(new URLSearchParams(location.search), navState)` sets tab, lens, place (without flying), browse, selectedId, companyId and aboutOpen.
  - Mark the change so the URL effect does not push it again (`restoring.current = true` for one run).

- [ ] **Step 3: Route back buttons through `goBack`.** Every "←" in FeatureDetail (`onClose`), VesselDetail, CompanyDetail (`onBack`), Browse's list "← Explore", Overview's back, and About data's close.

- [ ] **Step 4: Verify** with a Playwright run on desktop:
  - list → field → company, then:
    - "←" goes to the field
    - `page.goBack()` goes to the list
    - `page.goBack()` goes to the start page
  - A fresh page on `?id=<field>` with "←" lands on the start page with the same origin, and `page.url()` is still the app.
  - Changing the sort, then `page.goBack()`, leaves the list rather than undoing the sort.

- [ ] **Step 5: Commit** `Panel pages in browser history: system back, browser back and "←" agree`.

### Task 6: Swipe back and phone density

**Files:**
- Create: `src/lib/swipeBack.ts`
- Modify: `src/App.tsx`, `src/styles.css`

**Interfaces:**
- Consumes: `goBack` and `canGoBack: boolean` (App: a page with a parent) from Task 5.
- Produces: `useSwipeBack(el: RefObject<HTMLElement>, { enabled: boolean, onBack: () => void }): void`. It uses pointer events, sets `transform: translateX()` on the element while dragging, and respects `prefers-reduced-motion`.

- [ ] **Step 1: Implement the hook** with the constraints in Global Constraints. Attach it to `sheet.scrollRef`, with `enabled = mobile && sheet state ≠ peek && canGoBack`.

- [ ] **Step 2: Density.** On a 390×844 phone with the sheet half open:
  - Explore: the production figure is in view.
  - Companies: the first two ranking rows are in view.

  Tighten paddings and the place bar until they are.

- [ ] **Step 3: Verify** with a Playwright phone (iPhone 13) run, using touch via `page.touchscreen` / dispatched pointer events:
  - A right swipe on a field detail returns to the list.
  - A vertical swipe with 30 px of sideways drift on a long list scrolls and does not go back.
  - A swipe starting on the production chart does nothing.
  - Screenshots: start page and Companies, half open.

- [ ] **Step 4: Run everything:** `node --test scripts/*.test.mjs && npx tsc --noEmit && npm run build`.

- [ ] **Step 5: Commit** `Phone: swipe right to go back; place bar replaces headings so figures show half-open`.
