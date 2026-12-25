# One way to write production, one tile, one button, one way back

**Why.** The same figure looked different from page to page: "1,907.3 kboe/d" on Equinor's page and "1.9 Mboe/d" in Saved,
"5.0 Mboe/d" in Explore and "1 Mboe/d" in the lists. Reports had tiles of their own. "Show on map" was a square box beside the
round Save and Share. The way back was a grey "← Explore" or an orange "‹ World".

**What.**

* **Production.** A figure on its own is in Mboe/d from a million barrels a day, with one decimal (none from 100 million), and
  in kboe/d below that. A row of a list is always in kboe/d, so that rows can be compared.
* **Tiles.** One tile on every page, reports too: the number, then its unit and what it is, then a line under it if needed.
* **Buttons.** `.btn.primary` for the one thing to do, `.btn` (round, grey) for the rest, `.link-btn` for text that leads on.
  Chips that choose what is shown keep their look, and so do the controls on the map, the Tour and the timeline.
* **Way back.** "← Explore" in the accent colour at the top left. It stays in view while the page scrolls; the name of the place
  above it scrolls away.

**Not changed.** The map's labels for fields (a MapLibre expression with the same rule), the units of the charts, CO₂ and
energy figures. Text sizes and corner radii are a step of their own.

**Code.** `oeText`, `oeRow` and `oeNumber` in `shared/placeCore.ts` (app, map and link previews), `src/components/Tile.tsx`,
`src/components/BackRow.tsx`, and "Buttons" in `src/styles.css`.
