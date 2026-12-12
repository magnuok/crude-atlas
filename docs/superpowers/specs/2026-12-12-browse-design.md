# Browse: find your way through the data, then see it on the map

## Intent
The Explore panel today only follows the map: its numbers and lists change whenever the map moves, the scope is easy
to miss ("In view"), and nothing outside the screen can be browsed. Many users like to start from the data – a
ranking, a place or a kind of installation – and then see it on the map. The user wants all three ways in to work
well: **rankings** ("largest fields"), **places** ("what is in Brazil / the Permian") and **types** ("all LNG
plants").

## Decided (with the user)
- One list with three choices – **Where · What · Sort by** – and a start page of shortcuts that fill them in
  (approach 1 below).
- "In view" stays, but as one of the places, not as the hidden rule behind the whole panel.

## Goals
- Each of the three questions is one tap from the start page, and lands in the same list.
- From a list row: the map flies there and highlights it; the list stays, with its place and scroll, behind "← back".
- Changing one choice keeps the others (Brazil · Fields → Brazil · Facilities).
- A list can be shared as a link.

## Non-goals (this round)
- Highlighting every row of a list on the map at once (beyond the country focus that exists today).
- New statistics pages with charts for basins (a basin gets a header with numbers, not a page of its own).
- Changing Energy & trade, Emissions or History – their panels stay as they are.

## Anti-goals
- The panel changing under the user without being asked (the problem with today's Explore).
- A large download at start: the start page uses what is already loaded; the list data comes when a list is opened.

## Approaches
1. **One shared list (Where · What · Sort) with shortcuts – chosen.** One behaviour for all three questions; new
   types and top lists are just new shortcuts. A place gets a header card when "Where" is one country or basin.
2. Separate pages per way in (country page, basin page, type page, top lists) – richer, but four things to build and
   keep consistent.
3. Search with filters – least to build, but hidden: people who want to browse do not find it.

## Design

### Start page (Explore tab, Oil & gas lens)
```
In view: North Sea · 4.3 Mboe/d · 312 fields ›        ← the only live line, labelled
Places      Countries ›   Basins ›   In view ›
Types       Fields · Discoveries · FPSOs & ships · Platforms · LNG plants · Refineries · Terminals · Pipelines · Companies
Top lists   Largest fields · Newest on stream · Largest undeveloped discoveries · Largest basins · Largest LNG plants
```
- "Countries ›" / "Basins ›" open the list with What = Countries / Basins (ranked by production); picking one sets
  Where to it.
- A type sets What, Where = whole world, sort = its default. A top list sets all three.

### The list
- Header: three dropdown chips `[Where ▾] [What ▾] [Sort ▾]`, then the rows; 50 at a time with "Show more".
- **Where:** Whole world · a country · a basin · In view. "In view" is a snapshot of the map when chosen; when the map
  has moved since, a button "Update to this area" appears – the list never changes by itself.
- **What** and its sorts (default first):

| What | Row shows | Sort by |
|---|---|---|
| Fields | name, country/basin, hc dot, kboe/d | production · start-up year (newest) · name |
| Discoveries | name, country, hc, discovery year | discovery year · name |
| Facilities: FPSOs & ships, platforms (fixed), onshore plants, LNG, refineries, terminals, gas plants | name, type, country, capacity or start-up | capacity · start-up (newest) · name |
| Pipelines | name, medium, diameter, length | length · diameter · start-up · name |
| Companies | group name, equity kboe/d in the place | equity production · operated production · fields |
| Basins | name, kboe/d, fields | production |
| Countries | name, kboe/d, fields | production |

- Filters inside the list, only where they apply: Oil / Gas (fields, discoveries), Producing / all (fields), In
  service / all (facilities, pipelines).
- **Place header** when Where is one country or basin: production, number of producing fields, share of the world,
  three largest operators, "Show on map" (a country: the existing country focus; a basin: fly to its box), and for a
  country "Energy & trade ›".
- **Row click:** opens the feature (as from search) – the map flies there, the right layer is switched on (existing
  behaviour) – with "← <list title>" back to the list where it was. Companies open their company page.
- URL: `?browse=<what>&where=<world|c:BR|b:permian|view>&sort=<key>` – opening such a link opens the list.

### Data
- New `tiles/lookup/browse.json`, written by `scripts/build-tiles.mjs` next to search.json, one compact array per
  kind, for features the search index keeps (named): fields and discoveries (id, name, region, country, basin id,
  hc, status, oe12, start-up year, discovery year, operator group, lon, lat), facilities (+ category, capacity
  kboe/d, start-up, active), pipelines (+ medium, diameter, length km, phase, start-up). Basin = `basinOf` from
  scripts/basins.mjs. Sub-units (company assets of a field) are left out of rankings as in the basin sums.
- Facility types map from `category`: floater + ship → FPSOs & ships; fixed → platforms; onshore → onshore plants;
  lng, refinery, terminal, gasplant as named. Subsea, compressor, wind, landfall, loading, other: not a type of
  their own (still reachable by search).
- Countries and basins need no new data: country production from the regions' `perCountry` summaries (as the
  country filter does), basins from basins.json – both already loaded at start.
- Size budget: browse.json under ~2 MB compressed (my call; drop pipelines without a name or length if needed).
- Loaded the first time a list is opened (not at start). Companies come from the companies files as today; their
  production in a place = Σ share × field production over the place's fields.
- Needs one "Refresh data" after merge; until then the start page and Countries/Basins/In view work, the other
  lists say the data is being rebuilt.

### Where it lives
- The Oil & gas lens's Explore panel becomes the start page; today's in-view statistics become the "In view" place
  (its numbers, largest fields and operators, data regions).
- The Companies tab stays as it is (its treemap and scope); "Companies" in the list opens the same company pages.
- Phones: the same, in the bottom sheet; a list opens the sheet to half, a row click lowers it so the map shows.

## Left to the builder
Row layout details, the dropdown component, how many rows per page, exact copy of hints.

## Testing
Unit: browse index rows from a small fixture (basin assignment, sub-units out); list filter/sort per kind; place
production sums for companies. Playwright desktop + phone: each start-page shortcut lands in the right list; Brazil ·
Fields → Facilities keeps Brazil; row → map flies, back returns to the same scroll position; "In view" does not
change when the map moves until "Update to this area"; a `?browse=` link opens the list.
