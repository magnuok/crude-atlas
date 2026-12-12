# Company and Country Focus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Searching a company or a country puts it in focus on the map: its fields, facilities and pipelines
in full colour, everything else dimmed, with a chip and Explore numbers for the focus.

**Architecture:** One shared, dependency-free module maps raw company names to groups (used by the tile
build and the client). The tile build stamps `opg` (operator group) on fields/facilities/pipelines and `fid`
(field id) on facilities, and indexes one search entry per group. The client keeps a `focus` state
(company group or country); `layers.ts` turns it into one boolean expression per layer and dims every
opacity outside it.

**Tech Stack:** React 18, MapLibre GL, TypeScript, Node ESM build scripts, `node --test` for the pure module,
Playwright scripts for UI checks.

**Spec:** `docs/superpowers/specs/2026-12-12-company-country-focus-design.md`

## Global Constraints

- No new npm dependencies.
- Dimmed = opacity × 0.15 (fills, lines, circles, icons, text); full colour otherwise unchanged.
- `['zoom']` expressions stay top-level: dimming goes inside interpolate/step outputs.
- Group ids are slugs (`equinor`, `shell`, `exxonmobil`); unknown names fall back to the name with legal
  suffixes stripped, slugged.
- Copy in English (UI language of the app).

## Review Focus

- Old `?company=equinor-energy-as` URLs → resolve to the entity's group, not a blank focus.
- A field shared by two entities of one group (Equinor Energy AS + Equinor UK) → shares add up, max 100.
- Country focus on a cross-border pipeline → shown dimmed in the other country (its `country` is one value); acceptable, not a crash.
- Focus while History or World energy mode is on → focus chip still clears; no stale dim layers after ✕.
- Data built before this change (no `opg`/`fid` in tiles) → company focus still highlights fields by share; facilities/pipelines just stay dimmed.

---

### Task 1: Company groups module

**Files:**
- Create: `src/lib/companyGroups.mjs`, `src/lib/companyGroups.d.mts`
- Test: `scripts/companyGroups.test.mjs`

**Interfaces:**
- Produces: `groupOf(name: string): { id: string; name: string }`, `GROUPS: { id, name, match: RegExp }[]`

- [ ] **Step 1: Failing test** – `node --test scripts/companyGroups.test.mjs` asserting:
  `groupOf('Equinor Energy AS').id === 'equinor'`, same for `'Equinor UK Limited'`, `'Equinor Canada'`, `'Statoil ASA'`;
  `'A/S Norske Shell'`, `'Sarawak Shell'`, `'Shell PLC'`, `'BG Karachaganak'` → `shell`;
  `'XTO Energy Inc'`, `'ExxonMobil Guyana'`, `'Exxon Mobil Corp'`, `'Esso Norge AS'` → `exxonmobil`;
  `'TotalEnergies EP Norge AS'` → `totalenergies`; `'Eni; Sonatrach'` → `eni` (first listed);
  `'Saudi Arabian Oil Co'` → `saudi-aramco`; `'BPX Operating Co'` → `bp`; `'Aker BP ASA'` → `aker-bp` (not bp);
  `'Cox Operating LLC'` → `{ id: 'cox-operating', name: 'Cox Operating' }` (fallback strips LLC only).
- [ ] **Step 2:** run, expect FAIL (module missing).
- [ ] **Step 3:** implement: ordered `GROUPS` list (~40: majors, NOCs, big independents; specific before
  generic, e.g. Aker BP before BP); fallback strips `AS|ASA|A/S|AB|Ltd|Limited|Inc|Corp|Co|LLC|LP|SA|S.A.|SpA|PLC|GmbH|BV|NV|AG|Pty`,
  `[TO BE DELETED]`, trailing punctuation; for `;`/`/`/` and `-joined names use the first.
- [ ] **Step 4:** run, expect PASS. **Step 5:** commit.

### Task 2: Tiles carry `opg` and `fid`; one search entry per group

**Files:** Modify `scripts/build-tiles.mjs`

**Interfaces:**
- Consumes: `groupOf` (Task 1)
- Produces: tile props `opg` (fields, fieldpoints, facilities, pipelines with an operator), `fid` (facilities with
  `belongsToKind === 'FIELD'`: `${region}-field-${belongsToNpdid}`); search rows `[groupId, groupName, 'company', regions, box, '', 'N fields', equity]`.

- [ ] **Step 1:** add `opg`, `fid` to `TILE_PROPS`; derive them per feature before the prop copy.
- [ ] **Step 2:** aggregate the companies map by `groupOf(c.name).id` (sum equity, fields, union regions/bbox).
- [ ] **Step 3:** `npm run data:tiles`; verify: search.json has one `equinor` company row with regions incl. `no,uk,br,gom,ca`;
  log line counts features with `opg`. Commit.

### Task 3: Client groups companies

**Files:** Modify `src/App.tsx` (`mergeCompanies`, `companyId` resolution), `src/components/Companies.tsx` if it keys on entity id.

**Interfaces:**
- Consumes: `groupOf`
- Produces: `Company.id` = group id, `Company.name/short` = group name; fields merged per field id with share summed (≤ 100);
  `?company=<old entity slug>` resolved via `groupOf` of the matching entity name.

- [ ] **Step 1:** `mergeCompanies` keys by group (also for a single file); `tsc --noEmit` passes.
- [ ] **Step 2:** Playwright: Companies tab lists "Equinor" once; Commit.

### Task 4: Focus state, chip and dimming

**Files:** Modify `src/App.tsx`, `src/map/MapView.tsx`, `src/map/layers.ts`, `src/styles.css`

**Interfaces:**
- Produces: `type Focus = { kind: 'company'; id: string; fieldIds: string[] } | { kind: 'country'; code: string }`;
  `buildLayers(state, focus: Focus | null, time?)` (replaces the `company` boolean); `focusExpr(layerGroup, focus)`; `dimOutside(expr, inFocus)`.

- [ ] **Step 1:** App: `focus` derived from `companyId` (any tab) or a new `focusCountry`; search company → `pickCompany` (as now, but focus no longer needs the Companies tab); search country → set `focusCountry`, fly, keep current tab = explore.
- [ ] **Step 2:** layers.ts: company → fields `cshare > 0 || opg == id`, facilities/subsea/downstream `opg == id || fid in fieldIds`, pipelines `opg == id`; country → `country == code`; apply `dimOutside` to every `*-opacity` paint of those layers (fields, fieldpoints/bubbles, pipelines, facilities, subsea, downstream, labels).
- [ ] **Step 3:** chip: company "Equinor · N fields · X Mboe/d equity ✕", country "Norway · infrastructure · Energy › ✕".
- [ ] **Step 4:** Playwright: focus Equinor → Sleipner facility opacity full, a Shell facility dimmed; ✕ restores; focus Norway → UK platform dimmed. Commit.

### Task 5: Explore follows the focus

**Files:** Modify `src/map/MapView.tsx` (`viewStats`), `src/components/Explore.tsx`

- [ ] **Step 1:** `viewStats(map, focus, shares)`: company → fields with share or `opg == id`, `oe12 × share/100` (operated-only fields 0); country → `country == code`.
- [ ] **Step 2:** Explore heading "Equinor in view · equity" / "Norway in view". Playwright check of the numbers; commit; README paragraph.
