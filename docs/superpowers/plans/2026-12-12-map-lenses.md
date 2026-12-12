# Map lenses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lens chips (Oil & gas · Energy & trade · Emissions · History) that switch map and panel, with merged layer switches, a legend on the map, a phone layers sheet and a More tab.

**Architecture:** Stored `LayerState` gains `lens` + `extra` (overrides of merged switches). A pure `resolveLayers()` derives the map's `visible`/`mode`/`world`/`tankers.on`, so MapView keeps its input shape. Tabs `countries`/`history` become lenses; the Explore tab shows the lens's panel.

**Tech Stack:** React 18 + TypeScript, MapLibre GL, Vite, node:test for pure modules, Playwright for UI checks.

**Spec:** `docs/superpowers/specs/2026-12-12-map-lenses-design.md`

## Global Constraints
- UI copy in English (the app's language); lens labels exactly `Oil & gas`, `Energy & trade`, `Emissions`, `History`.
- Phone sheet header exactly `Map layers`; legend button `Legend`; phone tab `More`.
- Old links keep working: `?country=`, `?tab=countries` → Energy & trade; `?year=` → History; `?tab=settings` opens More/menu; `?tab=data` About the data.
- No pipelines drawn below z 3.
- localStorage keys: prefs stay `ogm.layers`; legend open state `ogm.legend`.

## Review Focus
- Old `ogm.layers` prefs without `lens` → load as Oil & gas, no overrides, no crash (test in Task 1).
- Picking a feature on a hidden layer (search, Near me, a field's subsea list) must turn that switch on via an override, also under Energy & trade (Task 3).
- Overrides that equal the lens default must not count toward "+n" (test in Task 1).
- Ship selected via `?id=ais-…` link with ships off → ships override on (Task 3).
- Energy & trade with only world layers: tankers still drawn (MapView no longer hides them in `world` mode) (Task 3).

---

### Task 1: Lens model

**Files:** Create `src/lib/lenses.ts`, `scripts/lenses.test.mjs` (imports via a tiny `.mjs` core: create `src/lib/lensCore.mjs` + `lensCore.d.mts`, re-exported by `lenses.ts`). Modify `src/types.ts`.

**Interfaces – Produces:**
- `type Lens = 'oilgas' | 'energy' | 'emissions' | 'history'`; `LENSES: { id: Lens; label: string }[]`.
- `type Toggle = 'fields' | 'discoveries' | 'facilities' | 'pipelines' | 'wells' | 'licences' | 'ships' | 'flaring' | 'emissions' | 'countries' | 'flows'`.
- `LENS_DEFAULTS: Record<Lens, Toggle[]>` – oilgas: fields, discoveries, facilities, pipelines, wells · energy: countries, flows, ships · emissions: flaring, emissions, fields · history: fields, facilities, pipelines.
- `isOn(lens, extra, t): boolean`; `changedCount(lens, extra): number`; `setToggle(lens, extra, t, on): extra` (drops an override equal to the default).
- `resolveLayers(state: LayerState): LayerState` – sets `visible` (fields→fields+bubbles, facilities→facilities+downstream+subsea+density, licences→licences+grid, wells→wellbores, discoveries only with fields), `world.countries/flows`, `tankers.on`, `mode` (world only → `world`; world + any infrastructure → `both`; else `regions`), `fieldColor` (`faint` in emissions lens, else `hc`).
- `LayerState.lens: Lens`, `LayerState.extra: Partial<Record<Toggle, boolean>>`, `fieldColor: 'hc' | 'production' | 'faint'`.

- [ ] Tests: defaults per lens; `setToggle('oilgas', {}, 'ships', true)` then lens energy keeps ships on; override equal to default dropped and `changedCount` 0; mode `world`/`both`/`regions`; emissions lens fieldColor `faint`.
- [ ] Run `node --test scripts/*.test.mjs` → fail, implement, pass. Commit.

### Task 2: Map changes

**Files:** Modify `src/map/layers.ts`, `src/map/MapView.tsx`, `scripts/build-tiles.mjs`.
- `fieldFill('faint')` → grey `#94a3b8` at low opacity; field labels/bubbles off in faint.
- `pipelines-line`/`-label`: `minzoom: 3`. Subsea icons `minzoom 7`, wellbores layers `minzoom 8`, licences/grid `minzoom 7` (closest rung).
- `vesselsShown()` no longer checks `mode !== 'world'`.
- Export terminals: `src/config/terminals.ts` (~15 `{name, lon, lat, kind: 'oil'|'lng'}`), drawn as small symbols below `BASIN_UNTIL` when the overview is on.
- `build-tiles.mjs`: `RANKED.pipelines.minZoom = 3` (`rankedMinzooms` starts at `spec.minZoom ?? 0`; nothing lower), and pipelines whose `phase` is set and not `IN SERVICE` are ranked out (fallback `minzoomOf` floor 6).
- `ViewStats.flares` / `ViewStats.emitters`: top 10 in view `{id,name,country,value}` from `flares` / `emissions` source layers.
- [ ] `npx tsc --noEmit`, `npm run data:tiles` log shows `pipelines by minzoom` without z0–z2. Commit.

### Task 3: App wiring

**Files:** Modify `src/App.tsx`; create `src/components/LensChips.tsx`, `src/components/Emissions.tsx`; delete `src/components/QuickFilters.tsx`.
- `Tab = 'explore' | 'companies' | 'nearby' | 'more'`; lens from `layers.lens`; `setLens(l)` flies to world for energy/history (as the tabs did) and opens the Explore panel.
- Map gets `resolveLayers(layers)`; every place that turned a layer on (`pickNearby`, selected-feature effect, `pickCountry`, `focusOnCountry`) uses `setToggle` overrides.
- Explore tab body: oilgas → Explore, energy → Countries, emissions → Emissions, history → History.
- Chips: one per lens, `aria-pressed`, "+n" badge from `changedCount` on the active lens.
- [ ] tsc, Playwright: each chip switches panel title and map. Commit.

### Task 4: Layers panel, phone sheet, More tab, legend

**Files:** Rewrite `LayersPanel` in `src/components/LayerControl.tsx`; create `src/components/MapLegend.tsx`, `src/components/MoreMenu.tsx` (shared by SettingsMenu popover and phone More tab); modify `src/styles.css`, `App.tsx`.
- Panel: "On this lens" (lens toggles), "Add from other lenses" (the rest), Ships fold (kinds + tracks), Filters fold (Oil/Gas/Producing seg, min production, min area, countries, shut down), Reset when `changedCount>0` or filters set. "appears when you zoom in" when on and `zoom <` rung (facilities 5, wells 8, licences 7, pipelines 3).
- Phone: `.layers-sheet` fixed bottom card (max 70vh) + `.layers-backdrop`, header `Map layers` + ✕, z above sidebar.
- Legend: button bottom-left desktop / beside globe on phones, items from resolved state + zoom.
- [ ] tsc, build, Playwright desktop + iPhone. Commit.
