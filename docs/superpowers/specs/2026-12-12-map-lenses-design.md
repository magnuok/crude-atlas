# Map lenses: one switch for what the map and the panel are about

## Intent
The chips under the search box mixed filters (Oil, Gas, Producing) with a few of the thirteen layer switches, and
World energy and History were tabs that quietly changed the map mode. Layers held the background, the legend and
data sources too; on phones it opened inside the bottom sheet, mixed up with the info panel, and Settings hid behind
a ☰ in the search bar. The user wants the chips to switch the app's main lenses, fewer switches, and a clearer
home for layers, legend and settings – especially on phones.

## Decided (with the user)

### Lenses – the chips under the search box
`[Oil & gas] [Energy & trade] [Emissions] [History]` – one is always on. A lens sets both the map and the panel:

| Lens | Map (its own layers) | Panel ("Explore" tab) |
|---|---|---|
| **Oil & gas** (start) | fields (+ discoveries), production, facilities, pipelines, wells | Explore – in view |
| **Energy & trade** | country production/consumption, trade flows, live ships | World energy (Countries) |
| **Emissions** | gas flaring, greenhouse-gas emissions; fields as a faint background | Emissions in view (new) |
| **History** | the timeline + infrastructure as it was | History, as today |

- A lens is a **preset, not a lock**: the Layers panel lists the lens's own layers first, then "Add from other
  lenses" (e.g. ships or infrastructure on top of Energy & trade, or ships on Oil & gas).
- Additions and removals are kept as overrides of the lens default and survive lens switches. A lens chip shows
  "+n" when the map differs from its default; "Reset" in Layers returns to the default.
- Oil / Gas / Producing stay as filters, inside Layers (Oil & gas lens), no longer as chips.
- Field colouring is decided by the lens (hydrocarbon in Oil & gas and History, faint grey in Emissions); the
  "Colour fields by" switch goes.
- Old links keep working: `?country=` / `?tab=countries` open Energy & trade, `?year=` opens History; new `?lens=`.

### Tabs
Explore (the lens's panel) · Companies · Near me – and on phones a fourth tab **More**: theme, About the data,
feedback, privacy, terms (the ☰ in the search bar goes). Desktop keeps the gear at the bottom of the rail.

### Fewer switches (Layers panel)
- **Fields** = outlines + production bubbles; **Discoveries** a sub-item under Fields.
- **Facilities** = platforms + refineries/LNG/terminals + subsea templates + the density glow.
- **Licences** = licences + quadrant grid.
- **Ships** = one switch; the five kinds and tracks folded underneath.
- **Pipelines**, **Wells**, **Gas flaring**, **GHG emissions**, **Producers & consumers**, **Trade flows**.
- Background (map/satellite) leaves Layers – it is on the globe map button and in Settings. Data sources move to
  "About the data". Filters (oil/gas, producing, minimum production/area, countries) stay, folded.
- A switch that is on but not yet drawn at this zoom says "appears when you zoom in".

### Zoom ladder (fixed, so nothing random appears)
Oil & gas: **world** (z < 3) basin bubbles only, plus the ~15 largest export terminals as small icons ·
**region** (z 3–5) fields, production bubbles, major in-service trunk pipelines · **near** (z ≥ 5) platforms,
plants, all pipelines · **closest** (z ≥ 7) wells, subsea templates, licences.
- No pipelines below z 3 (client minzoom at once; the tiles also stop ranking pipelines below z 3).
- Pipelines that are not in service no longer take ranking slots (they are hidden unless "Shut down" is on).
  Per-tile ranking from z 3 gives every continent its own share.

### Phones: Layers in a sheet of its own
A card from the bottom with the header "Map layers ✕" and a dim backdrop, on top of the tabs and the info panel;
the map stays visible above it. Closing it returns to whatever the panel showed.

### Legend on the map
A small collapsible **Legend** button/card – bottom-left on desktop, next to the globe button on phones. It shows only
what is on the map now (lens, extra layers and zoom: basins at world zoom, field colours and pipeline types when they
are drawn, facility icons from z 5, ship kinds, flaring/emissions circles, country ramp, trade-flow colours).
Collapsed by default; remembers when it was opened.

## Approaches
1. Keep tabs for World energy / History and only tidy Layers – rejected: two places still switch the map.
2. **Lenses as presets with overrides (chosen)** – one obvious switch, full freedom kept in Layers.
3. Hard modes (each lens shows only its layers) – rejected by the user: one should be able to combine, e.g.
   infrastructure and ships.

## Design
- `LayerState` gets `lens` and `extra: Partial<Record<Toggle, boolean>>` (overrides). `visible`, `mode`,
  `world.countries/flows` and `tankers.on` are derived by one pure function `resolveLayers(state)` in
  `src/lib/lenses.ts` (lens default ⊕ overrides → the map's layer state), so MapView keeps its current input.
  `mode` = `world` when only world layers are on, `both` with world + infrastructure, else `regions`.
- Ships are drawn whenever they are on (not hidden in `world` mode any more).
- Tab `countries`/`history` become lenses; `Tab` = explore | companies | nearby | more.
- New components: `LensChips` (replaces QuickFilters), `MapLegend`, `MoreMenu` content shared by the desktop
  menu and the phone tab, `Emissions` panel (top flaring sites and emission sources in view, from the loaded tiles).
- Stored prefs (`ogm.layers`) from before lenses start on Oil & gas with no overrides; theme, imagery and filters
  are kept.

## Testing
Unit: `resolveLayers` (defaults per lens, overrides survive a lens switch, mode derivation, "+n" count).
Playwright, desktop and iPhone: lens chips switch map + panel; add ships to Oil & gas and keep them on another lens;
Reset; phone layers sheet over the panel; More tab; legend content follows lens and zoom; no pipelines at world zoom.
