# Mine, Tour, map menu, shortcuts – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saved items (Mine), an automatic Tour of the largest basins, a right-click/long-press map menu, one-key shortcuts and a *Jump to* row in search.

**Architecture:** Pure logic in `src/lib/*Core.mjs` (+ `.d.mts` types), tested with `node --test scripts/*.test.mjs` like the rest of the repo; React components in `src/components/`; state and wiring in `src/App.tsx`. Nothing is sent anywhere: saved items are in `localStorage`.

**Tech Stack:** React 18, TypeScript, MapLibre GL 5, Vite 6, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-16-mine-tour-mapmenu-design.md`

## Global Constraints

- UI copy in English, sentence case, as the rest of the app.
- No new dependencies.
- `localStorage` access always in `try/catch` (Safari private mode throws), as elsewhere in `App.tsx`.
- Old links keep working: `?tab=nearby`, `?tab=more`, `?tab=companies`, `#map=`.
- `npm run build` (tsc + vite) and `node --test scripts/` pass after every task.
- Production in the UI is kboe/d: browse rows' `oe12` and companies' `equity12` are MSm³/yr → `msm3ToKboed(v, 365)`.

## Review Focus

1. **Corrupt or old `crude-atlas.mine` in localStorage** (not JSON, not an array, items missing id/name, unknown kind, duplicates, 10 000 items) → the app starts with what is valid, never a blank screen. Test in Task 1 (`parseMine`).
2. **A saved field whose data has no production any more / browse index not loaded** → row shows no figure and no delta, not "NaN" or "▼ 100 %". Test in Task 1 (`changeSince`).
3. **Tour with no basins file (older data) or < 2 basins** → Tour button disabled / `?tour` ignored; no crash. Test in Task 3 (`tourStops([])`).
4. **Shortcuts while typing in search or a select** → letters go into the field, no tab switch. Test in Task 5 (`shortcutAction` with `inField: true`).
5. **Map menu near the screen edge on a phone** → menu stays on screen. Test in Task 4 (`clampMenu`).

---

### Task 1: Saved items core (`mineCore`)

**Files:**
- Create: `src/lib/mineCore.mjs`, `src/lib/mineCore.d.mts`
- Test: `scripts/mine.test.mjs`

**Interfaces:**
- Produces:
  ```ts
  export type SavedKind = 'feature' | 'company' | 'country' | 'vessel' | 'place';
  export interface SavedItem {
    kind: SavedKind; id: string; name: string; sub?: string;
    /** feature kind (field, facility …) for features */ fk?: string;
    bbox?: [number, number, number, number]; region?: string; country?: string;
    added: number; /** figure when saved (MSm³/yr): field oe12, company equity12 */ snap?: number;
  }
  export const MINE_MAX: 200;
  export const MINE_KINDS: SavedKind[]; // display order: feature, company, country, vessel, place
  export function isSaved(list: SavedItem[], kind: SavedKind, id: string): boolean;
  export function toggleSaved(list: SavedItem[], item: Omit<SavedItem, 'added'>, now?: number): SavedItem[];
  export function removeSaved(list: SavedItem[], kind: SavedKind, id: string): SavedItem[];
  export function parseMine(raw: string | null): SavedItem[];
  export function groupMine(list: SavedItem[]): { kind: SavedKind; items: SavedItem[] }[];
  export function changeSince(then: number | undefined, now: number | undefined): number | null;
  ```

- [ ] **Step 1: Write the failing tests** (`scripts/mine.test.mjs`)
  - `toggleSaved adds at the front with added=now, and removes when saved` — `toggleSaved([], {kind:'feature',id:'a',name:'A'}, 5)` → `[{…, added:5}]`; toggling again → `[]`; a second item goes first.
  - `toggleSaved caps at MINE_MAX` — 200 items + 1 → length 200, newest first, oldest dropped.
  - `parseMine is tolerant` — `null`, `'x'`, `'{}'` → `[]`; drops items without id/name or with kind `'bogus'`; dedupes on kind+id keeping the first; caps at 200; keeps valid `bbox` only if 4 finite numbers.
  - `groupMine orders kinds and leaves out empty groups` — places, features, companies → `['feature','company','place']`.
  - `changeSince` — `(100, 104)` → `0.04`; `(0, 5)`, `(undefined, 5)`, `(5, undefined)`, `(NaN, 5)` → `null`.
- [ ] **Step 2:** `node --test scripts/mine.test.mjs` → FAIL (module not found).
- [ ] **Step 3:** Implement `src/lib/mineCore.mjs` and `.d.mts`. `toggleSaved` is immutable.
- [ ] **Step 4:** `node --test scripts/mine.test.mjs` → PASS.
- [ ] **Step 5:** Commit `Saved items core: add, remove, parse, group`.

### Task 2: Mine panel, ☆ buttons and the Mine tab

**Files:**
- Create: `src/lib/mine.ts` (hook), `src/components/StarButton.tsx`, `src/components/Mine.tsx`
- Modify: `src/App.tsx`, `src/components/FeatureDetail.tsx`, `src/components/VesselDetail.tsx`, `src/components/Companies.tsx` (`CompanyDetail`), `src/lib/navCore.mjs` + `.d.mts`, `src/styles.css`, `scripts/nav.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `useMine(): { items: SavedItem[]; isSaved(kind, id): boolean; toggle(item: Omit<SavedItem,'added'>): void; remove(kind, id): void }` – `localStorage['crude-atlas.mine']`, re-read on the `storage` event.
  - `<StarButton saved={boolean} onToggle={() => void} what="field" />` – `aria-pressed`, title "Save to Mine" / "Remove from Mine", ☆/★.
  - `FeatureDetail`, `VesselDetail`, `CompanyDetail` get an optional `star?: ReactNode`, rendered right-aligned in `.detail-head`.
  - `<Mine items live onOpen onRemove />` with `live: { fieldOe12(id): number | undefined; companyEquity(id): number | undefined; vessel(mmsi: number): Vessel | undefined }`.
  - NavTab gains `'mine'`; `stateFromParams` reads `tab=mine`.

- [ ] **Step 1: Failing nav test** in `scripts/nav.test.mjs`: `tab=mine round-trips` — `paramsFromState({...base, tab:'mine'})` → `{tab:'mine'}` and back to `tab: 'mine'`.
- [ ] **Step 2:** `node --test scripts/nav.test.mjs` → FAIL.
- [ ] **Step 3:** navCore: accept `'mine'` in `stateFromParams` (beside `nearby`/`more`); `NavTab` type.
- [ ] **Step 4:** `node --test scripts/nav.test.mjs` → PASS.
- [ ] **Step 5:** Hook, StarButton, Mine panel; wire in App:
  - `Tab` = `'explore' | 'companies' | 'mine' | 'nearby' | 'more'`; `TABS = ['explore','companies','mine']`; label *Mine*, ★ icon, hint "Saved fields, companies, countries, tankers and places – and what is near you". The rail button is *on* for `mine` and `nearby`; pressing it while either is showing closes the panel.
  - Above `<Mine>` and `<Nearby>` a segmented switch `Saved · Near me` (`.mine-switch`); *Near me* calls `onLocate()`.
  - Stars: feature (snap = browse row `oe12` for fields), vessel (`id` = mmsi as string, name, sub = vessel type), company (`snap` = `equity12`), country focus chip (id = ISO2).
  - `onOpen`: feature → `pick(id, entry built from item)`; company → `pickCompany(id)`; country → Explore, Oil & gas, `setPlace('c:'+id)`; vessel → ships layer on, `setSelectedId('ais-'+id)`, fly to its AIS position; place → fly to the point at zoom 8.
- [ ] **Step 6:** `npm run build` → no errors; `node --test scripts/` → all pass.
- [ ] **Step 7:** Check in the browser (Playwright, dev server): ☆ on a field → ★; Mine lists it with production; reload keeps it; ✕ removes it; `?tab=nearby` opens Near me under Mine.
- [ ] **Step 8:** Commit `Mine: save fields, companies, countries and tankers`.

### Task 3: Tour

**Files:**
- Create: `src/lib/tourCore.mjs` + `.d.mts`, `src/components/Tour.tsx`
- Modify: `src/App.tsx`, `src/components/MoreMenu.tsx`, `src/styles.css`
- Test: `scripts/tour.test.mjs`

**Interfaces:**
- Consumes: `Basin` from `src/map/basins.ts`.
- Produces:
  ```ts
  export interface TourStop { id: string; name: string; kboed: number; fields: number; countries: string[]; top: string[]; bbox: [number,number,number,number]; world?: boolean }
  export const TOUR_STEP_MS: 9000;
  export function tourStops(basins: Basin[], opts: { count?: number; world: [number,number,number,number] }): TourStop[];
  export function stepTour(i: number, n: number, dir: 1 | -1): number; // wraps around
  ```
- [ ] **Step 1: Failing tests** (`scripts/tour.test.mjs`): `tourStops` → first stop `world: true`, `id: 'world'`, `kboed` = sum of all basins, `fields` = sum; then the `count` (default 12) largest basins with `kboed > 0`, ordered by `lon` ascending; `tourStops([], …)` → `[]`; one basin → `[]` (no tour of one stop). `stepTour(11, 12, 1)` → `0`, `stepTour(0, 12, -1)` → `11`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5:** `Tour.tsx` caption + controls (props: `stop, index, count, playing, onPrev, onNext, onPlay, onExit`); App: `tour: { i: number; playing: boolean } | null` (start from `?tour`, once stops exist); fly on `i` change (`instant` when `prefers-reduced-motion`); timer while playing; Esc / map click / ✕ ends; `.app.touring` hides rail, topbar, sidebar, layer control, legend, timeline and map controls, and `leftInset` is 0 while touring. *Full screen* button uses `document.documentElement.requestFullscreen` when available. Rail button *Tour* (▶ icon) under the tabs; More menu gets *Start tour*.
- [ ] **Step 6:** build + tests pass; browser check: rail ▶ → chrome hidden, caption shows *The world's oil & gas*, › goes to the next basin, Esc restores.
- [ ] **Step 7:** Commit `Tour: the largest basins, one after another`.

### Task 4: Map menu (right-click / long press)

**Files:**
- Create: `src/lib/mapMenuCore.mjs` + `.d.mts`, `src/components/MapMenu.tsx`
- Modify: `src/map/MapView.tsx`, `src/App.tsx`, `src/styles.css`
- Test: `scripts/mapMenu.test.mjs`

**Interfaces:**
- Consumes: `findNearby(loc, radiusKm, limit)`, `formatKm`, `compass` from `src/lib/nearby.ts`; `useMine` from Task 2.
- Produces:
  ```ts
  export function formatLatLon(lat: number, lon: number): string; // "59.6175° N, 5.5031° E"
  export function clampMenu(x: number, y: number, w: number, h: number, vw: number, vh: number, margin?: number): { left: number; top: number };
  export function placeId(lat: number, lon: number): string; // "59.6175,5.5031"
  ```
  MapView prop `onContextMenu?: (p: { lon: number; lat: number; x: number; y: number }) => void`.
- [ ] **Step 1: Failing tests**: `formatLatLon(59.61751, 5.50312)` → `'59.6175° N, 5.5031° E'`; `(-22.9, -43.2)` → `'22.9000° S, 43.2000° W'`. `clampMenu(1400, 880, 260, 300, 1440, 900)` → `{ left: 1172, top: 592 }` (margin 8); `clampMenu(10, 10, 260, 300, 1440, 900)` → `{ left: 10, top: 10 }`. `placeId(59.61751, 5.50312)` → `'59.6175,5.5031'`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** MapView: `map.on('contextmenu', …)`; long press: one-finger `touchstart` starts a 550 ms timer, `touchmove`/`touchend`/`movestart` cancel it. MapMenu: coordinates + Copy, *Nearest here* (`findNearby({lon,lat}, 50, 5)`), ★ Save this spot (place item: `kind:'place'`, `id: placeId`, name = coordinates), Copy link (`#map=9/lat/lon`); closes on Esc, outside click, map move. A pick opens it like Near me (`pickNearby`).
- [ ] **Step 6:** build + tests; browser: right-click → menu with nearest fields; Save → shows in Mine → Places.
- [ ] **Step 7:** Commit `Map menu: what is here, save or share a spot`.

### Task 5: Shortcuts and help

**Files:**
- Create: `src/lib/shortcutsCore.mjs` + `.d.mts`, `src/components/Shortcuts.tsx`
- Modify: `src/App.tsx`, `src/components/SettingsMenu.tsx`, `src/components/MoreMenu.tsx`
- Test: `scripts/shortcuts.test.mjs`

**Interfaces:**
- Produces:
  ```ts
  export type ShortcutAction = 'search' | 'explore' | 'companies' | 'mine' | 'layers' | 'tour' | 'help';
  export const SHORTCUTS: { keys: string; action: ShortcutAction; label: string }[];
  export function shortcutAction(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; inField?: boolean }): ShortcutAction | null;
  ```
- [ ] **Step 1: Failing tests**: `/`→search, `e`/`E`→explore, `c`→companies, `m`→mine, `l`→layers, `t`→tour, `?`→help; `{key:'e', inField:true}`, `{key:'e', ctrlKey:true}`, `{key:'e', metaKey:true}`, `{key:'x'}` → `null`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** App: one `keydown` listener (`inField` = target inside `input, select, textarea, [contenteditable]`); not while touring except `t`/Esc; `/` focuses `.topbar input` and prevents default. `Shortcuts.tsx` = `Modal` with the `SHORTCUTS` table plus History's ← → Space. Link *Keyboard shortcuts* in SettingsMenu.
- [ ] **Step 6:** build + tests; browser: `?` opens the list, `m` opens Mine, typing "e" in search stays in search.
- [ ] **Step 7:** Commit `Keyboard shortcuts and a list of them`.

### Task 6: Search – Jump to

**Files:**
- Modify: `src/components/Search.tsx`, `src/App.tsx`, `src/styles.css`

**Interfaces:**
- Search props gain `jumps?: { id: string; name: string; bbox: [number,number,number,number] }[]` and `onJump?: (bbox) => void`.
- [ ] **Step 1:** With an empty box, above *Recent*, a *Jump to* row of chips (the 8 largest basins by `kboed`); `onMouseDown` preventDefault so the box doesn't blur first; a click calls `onJump` and closes the list.
- [ ] **Step 2:** App passes `basins` sorted by `kboed` and `onJump = (bbox) => setFlyTo({ bbox, key: Date.now() })`.
- [ ] **Step 3:** build; browser: click the empty search → *Jump to* chips → Permian flies there.
- [ ] **Step 4:** Commit `Search: jump to the largest basins`.

### Task 7: README and final check

- [ ] Update README *Navigation* (rail: Explore, Companies, Mine (Saved · Near me), Tour; map menu; shortcuts) and *Features*.
- [ ] `node --test scripts/` and `npm run build` pass; Playwright screenshots desktop + iPhone of Mine, Tour and the map menu.
- [ ] Commit `README: Mine, Tour, map menu and shortcuts`; push to `claude/quirky-fermi-k5333p`.
