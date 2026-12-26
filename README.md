# Crude Atlas

**The world's oil & gas, on one map.** Crude Atlas is an interactive atlas of oil & gas fields,
infrastructure, companies, production and trade. It covers the **Norwegian Continental Shelf**
(Sodir), the **UK Continental Shelf** (NSTA), **Brazil** (ANP) and – via Global Energy Monitor – the rest of the world
split into regions (Rest of Europe, Middle East, Russia & Caspian, Africa, Canada, United States,
Mexico, South & Central America, Asia, Australia & Oceania). The map always shows the whole world and gets
more detailed as you zoom in – there is no region to pick, like Google Maps or Flightradar.

**Live:** [crudeatlas.app](https://crudeatlas.app) · [Privacy](https://crudeatlas.app/privacy.html) ·
[Terms](https://crudeatlas.app/terms.html) · feedback: contact@crudeatlas.app

Hosting: Cloudflare Pages (app) and R2 at `data.crudeatlas.app` (data), deployed by GitHub Actions – see
[docs/DEPLOY.md](docs/DEPLOY.md). Licence status of every source: [docs/LICENSING.md](docs/LICENSING.md).

## Navigation
* **Search box at the top of the map** – fields, platforms, plants, pipelines, licences, flare sites, **companies**,
  **countries** and data regions of the whole world in one list (↑/↓ + Enter work). It reads a slim global search
  index (`tiles/lookup/search.json` + `search-more.json`, ~0.4 + 0.9 MB gzipped, fetched when the box gets focus);
  ranking in `src/lib/searchCore.ts`, `node --test scripts/search.test.mjs`.
* **Chips under the search box**: Oil / Gas / Producing filters and the most used layers (fields – outlines and
  production bubbles together –, platforms, pipelines, gas flaring, wells) one tap away; everything else is under **Layers** (top right).
* **Rail on the left** (desktop) or **tabs in the bottom sheet** (phones): *Explore*, *Companies*, *Saved* and, on
  desktop, *Tour*, *History*, *Insights* and *Settings* (phones: under *More*). The map buttons (*Fields & infrastructure*, *Countries & trade*, *Emissions*; "lenses" in the code)
  are under the search box; one of them, *Explore* or ✕ leads back from History to today. The panel opens only when there is something to show – a tab, a click on the map, a search
  result – and closes with ✕ or by pressing the same rail button again; the map comes first.
* **Trade flows** (*Countries & trade*): a flow diagram for the world and for a region (sellers left, buyers right,
  all flows in one scale; `src/lib/tradeDiagramCore.ts`, `node --test scripts/trade-diagram.test.mjs`), and for a country the share each supplier and
  buyer has of its oil and of its gas. A flow pointed at in the diagram, the list or on the map lights up in all three; a
  click keeps it, the same click or Esc lets go.
  With a country or region open, a label on the map (*World › Europe › Norway ✕*) leads back; so do a click on the empty
  map, *Countries & trade* again, and Esc one step at a time.
* **Full page and panel width** (desktop): *Full page* at the top of every panel and fact box (or `F`) opens it across
  the window – a company profile, a field, a pipeline, a list; for a country or basin it is their report. Two columns
  where there is room; *Show map*, `F` or Esc goes back. `?full=1` keeps it in the link. The panel's right edge can
  also be dragged wider or narrower (arrow keys work too, a double click resets it, the width is remembered); dragged
  across the map it becomes the full page (`src/lib/panelCore.ts`, `node --test scripts/panel.test.mjs`).
* **Selected pipeline**: a pipeline clicked on the map or picked from a list is drawn thick with a contrasting edge and
  a glow, the other pipelines fade, and from a list the map flies out to show the whole of it.
* **Hints** (desktop): resting on, or tabbing to, a map button, a tab, a layer switch, a measure (*Equity*, *Operated*), a unit
  or a hard word in the legend explains it. The texts are in `src/lib/glossary.ts`, the card in `src/components/Hint.tsx`;
  `node --test scripts/hints.test.mjs`.
* **Saved (★)**: a ☆ in every fact box, a tanker's, a company profile and the country chip keeps it on this device
  (`localStorage`, no account). *Saved* lists them by kind with their latest production (and the change since
  they were saved) or a tanker's AIS position and destination; *Saved → Near me* is the Near me list below. `?tab=mine`.
* **Share**: next to ☆ in every fact box, a tanker's, a company profile, a country or basin report and the country
  chip. It makes a short link that opens just that thing for anyone – `?id=<feature id>` (a tanker: `?id=ais-<mmsi>`),
  `?company=<id>`, `?report=NO` / `?report=b:permian`, `?where=c:NO`; the app flies there by itself, so no camera is
  needed. On a phone or tablet it opens the system's share sheet, elsewhere it copies the link (`src/lib/shareCore.ts`,
  `node --test scripts/share.test.mjs`).
  Pasted into Slack, Teams, Messages, LinkedIn and the like, the link shows the name and key figures of what it opens
  (*Johan Sverdrup – oil field, Norway · 665 kboe/d …*) and a map picture of it: Cloudflare Pages Functions
  (`functions/index.js` and `functions/share-image.js`, words in `shared/previewCore.mjs`, the picture in
  `shared/ogCore.mjs`, `node --test scripts/preview.test.mjs scripts/og.test.mjs`) – docs/DEPLOY.md step 6e.
* **Quick guide**: four short steps for first-time visitors – the map, search, the map buttons, the figures – on a small
  card, with what each step is about outlined. It opens by itself once, on the plain front page only (never on a shared link),
  and from *Settings → Quick guide* (phones: *More*). `src/lib/guideCore.ts`, `node --test scripts/guide.test.mjs`.
* **Tour**: everything but the map is hidden and it flies from the whole world through the 12 largest producing
  basins, west to east, 9 s each, with a caption (production, fields, countries, largest fields). ‹ ❚❚ ›, full screen,
  Esc or a click ends it. It switches to Fields & infrastructure (with the fields on) and drops a company or country in focus. `?tour` starts it – for a screen on a wall.
* **Map menu**: right-click the map (long-press on a phone) for the coordinates, the five nearest fields, platforms,
  pipelines or discoveries within 50 km, *Save this spot* (Saved → Places) and a link to the spot.
* **Emissions figures**: with the whole world in view they are the totals of the data (`totals` in `tiles/index.json`,
  added up by `build-tiles.mjs`); in a part of the map they are the sources drawn there, marked *larger sources* until
  all are in the tiles (zoom 7). Data published before the totals shows *larger sources* for the world too
  (`shared/emissionsCore.ts`, `node --test scripts/emissions.test.mjs`).
* **Unfinished years**: a year still being reported is left out of yearly volumes and of a company's history, with a
  note under the chart; kboe/d keeps it, as an average of the months so far (`src/lib/yearsCore.ts`,
  `node --test scripts/years.test.mjs`).
* **Keyboard**: `/` search · `E` Explore · `C` Companies · `M` Saved · `L` Layers · `T` Tour · `F` full page · `?` the list (also under
  Settings). Tab reaches every list row (`RowButton`) and layer switch. The empty search box offers *Jump to* the eight largest basins (the basin becomes Explore's place).
* **Country and basin report**: a full-width page about one country (*Country report* in Explore when the place is a
  country, *Report ›* on the country chip, a saved country; `?report=NO`) or basin (*Basin report* in Explore
  when the place is a basin, *Basin report ›* in the Tour's caption; `?report=b:permian` – its countries by share in
  place of the history). *Overview*: production, producing fields and the
  peak year, production since the first year (oil and gas, TWh, from `history.json`) and the largest fields with their
  share; *Fields & companies*: 15 largest fields, operators and basins by share; *Records*: oldest field still
  producing, newest field, most recent discovery, fields on stream in the last 5 years; *Emissions* (countries only,
  from `country-emissions.json`): CO₂ from burning oil and gas and from flaring since the first year, and what producing
  them emits – reported (Norway, UK, Denmark, Netherlands; offshore) beside Climate TRACE's estimate. The country page in
  The country page has a short version, and a Climate TRACE basin in those four countries says what the country reports.
  Esc or ✕ closes it.
* **Status line**: at the foot of the map, the producing fields and their production in view, and with the
  Tankers layer on, the tankers and the age of the AIS file. The fields are counted from the browse index, the same
  rows as Explore's, never from the tiles (which hold only the larger fields zoomed out). With the whole world in view
  it shows the official world production (EIA) instead of a sum of fields. A click opens Explore for the map area. On phones it
  is shorter (no AIS age), sits bottom left above the sheet and hides when the sheet is pulled up full.
* **Counts in Layers**: each layer row shows how many items the data holds worldwide (fields, facilities,
  pipelines, wells, licences, flares, emitters, from `tiles/index.json`); Ships shows the tankers in the latest
  AIS file once it has loaded.
* **Explore = what is in view**: production, producing fields and countries, the largest fields and operators
  and the data regions behind the current map view, recomputed whenever the map comes to rest.
  The whole world and countries lead with the official figures (EIA), with how much of them the fields add up to and
  which countries' field numbers are more than 20 % off; an area's figure is marked as a sum of its fields. Open a data region for its full statistics (history, reserves).
  The figures stand in tiles and each list in a card with the way to all of it beside its heading; a list has one unit
  (`oeTexts`). On a phone the ⓘ of the place bar opens what the figures rest on, with the way to *About the data*.

## Features
* Vector map (MapLibre GL) in an **Ink** (dark, default) or **Paper** (light) theme, with toggleable layers: fields with their **production**
  (circles, area ∝ output, zoomed out; the strength of the field's own fill and the size of its name zoomed in), discoveries, platforms & plants (icons by type, gold ring = processing), **refineries, LNG & terminals** (own toggle, off by default;
  smaller and fainter when zoomed out, sized by capacity – OGIM capacity converted to kboe/d),
  subsea templates, pipelines (by medium & diameter), wellbores, production licences, quadrant grid.
* **Supplementary data sources** merged into every region they cover and switchable under
  *Layers → Data sources*: OGIM refineries, LNG terminals, gas plants, petroleum terminals, compressor
  stations and named offshore platforms (replacing unnamed satellite detections), and a **gas flaring**
  layer (VIIRS, annual flared volume per site 2012–2025).
* **CO₂ per site** in the UK, Norway, Denmark and the Netherlands: what each platform, field, gas plant, oil terminal,
  LNG plant and refinery emits a year, in its fact box and as solid circles in *Emissions*. Everywhere else the fainter
  circles are Climate TRACE's estimates for refineries and whole basins.
* **CO₂ storage** in Norway, the UK, the Netherlands and Denmark, on from the start in *Emissions*: where CO₂ is being
  stored, where it is permitted and where companies are exploring, with the CO₂ pipelines and, for Northern Lights, the
  tonnes stored each month. In the rest of the world 42 projects that store CO₂ of the oil and gas industry (circles) or
  pump it into oil fields to get more oil out (diamonds), with the tonnes of every year and what the figure measures.
* Click anything → fact box: status, operator, licensees, reserves, description, photos
  (Wikimedia Commons) and monthly/yearly **production charts** (kboe/d or MSm³).
* **Companies** tab: who produces? Treemap + ranking by equity production, operated production or
  net reserves, concentration (top-3 share, HHI). Click a company → its portfolio is highlighted on
  the map and bubbles shrink to its net share.
* **World energy** tab – a mode of its own, like History: opening it puts a country choropleth coloured by net balance
  (production − consumption), production or consumption for oil, gas or both, and **animated trade
  flows** from exporter to importer with width ∝ volume on the map, and leaving it brings back the infrastructure map.
  The flows open in three steps: between the seven regions of the world, one region split by country (click its circle),
  one country (click it). Each step shows its 12 largest flows, or all. Rank the largest producers, consumers, net
  exporters and net importers. A link keeps the step (`?lens=energy&trade=eu`, `?country=CHN`).
* **Near me**: the ⦿ map button (or the *Near me* tab) uses the device's location (browser Geolocation API:
  GPS, Wi-Fi or cell) to show a live blue dot and list the fields, platforms, pipelines and discoveries within
  10–250 km, nearest first, with distance and compass direction ("You are above" for fields you are inside).
  The position never leaves the device – no account or
  server needed. The search radius is drawn as a transparent circle on the map. Requires HTTPS (GitHub Pages is) or localhost.
  * **Compass**: on phones the list gets arrows that point the way to each feature from where the phone is
    facing, and the blue dot gets a view cone (iPhone asks for Motion & Orientation access).
  * **Proximity alerts**: *Alert me within* 5/10/25 km toasts (with vibration) when you come close to a field or
    platform you have not passed yet. Works while the app is open; a system notification is shown when the tab is in
    the background and the browser allows it (no push server, so nothing arrives once the app is closed).
  * **Open in Google Maps / Apple Maps** from any feature's fact box – driving directions for onshore plants
    and landfalls, a pin (satellite view in Apple Maps) for everything offshore.
* **Live tankers (AIS)**: shuttle tankers, crude & large tankers, LNG carriers (and, switchable, LPG carriers and
  product/chemical tankers) as ship symbols that point along their course, grow with the zoom and the ship's length, and keep moving between reports
  (dead reckoning for up to an hour). Every other kind of ship is filtered out. Click a ship for destination, ETA,
  draught (laden / in ballast) and its **recent calls**: stops within a few km of an FPSO/FSO/FSU, offshore loading
  buoy, oil or LNG terminal or refinery on the map, marked *loaded* or *discharged* from the draught before and
  after – i.e. where it picks up and where it delivers. Optional 48 h tracks. Data: `scripts/fetch-ais.mjs`
  (aisstream.io worldwide and/or BarentsWatch for Norwegian waters), run every 30 minutes by `.github/workflows/ais.yml`, started by a Cloudflare Worker (`workers/ais-cron`) because GitHub starts only a fraction of the scheduled runs asked for.
* **Satellite view**: the globe button on the map (or *Background* in the Layers panel) swaps the map for
  satellite imagery (Esri World Imagery) with place names on top – Google Earth style.
* Map filters for minimum field production and minimum field-polygon area,
  useful when viewing several regions or the whole world.
* **Prices**: a row under the fuel switch of *Countries & trade* has the latest price (Brent, US and European gas) with its
  date, and opens the *Prices* page (`?lens=energy&prices=1`, also found by searching "oil price", "TTF" or "oil cost";
  "inflation" leads to the prices in *History*): Brent and WTI, and gas in the US, Europe and Japan, over the last twelve months. *History* has the price of each year since 1859, at the time and in
  dollars of today: a tile, and graphs of oil and of gas below *World production*. The prices are official ones, fetched daily;
  they are not live, and a link leads to a site that has live ones.
* **History** (in the rail under *Tour*; phones: *More*): a timeline from the first drilled wells (1846) to today. It opens in 1973, a
  year with figures for every large producer; drag the year slider, or press play for the story from the start; country bubbles grow and shrink with annual oil/gas production, a curated storyline of
  ~50 events (Drake Well, Baku, Spindletop, Masjed Soleyman, Ghawar, OPEC, Ekofisk, 1973, shale …)
  appears as markers and story cards with "follow the story" fly-overs (Play stops at every event), and dated fields, platforms
  and pipelines only appear once they existed. Per-year world totals and largest producers.
  After the last year with production figures the timeline runs on to its latest event, with that year's figures, fainter and
  labelled as such.
* **Insights** (in the rail under *History*; phones: *More*; `?tab=insights&of=NOR`): key takeaways for the world or a country. No sentence is
  written by hand: the rules in `src/lib/insightsCore.ts` (`node --test scripts/insights.test.mjs`) look at the published figures and give one
  only when they hold it, in the past tense, with its period, a chart and a link to the figures. A curated event names what it explains
  (`explains`) and which older figures it has overtaken (`shifts`) in `src/config/historyEvents.ts`; causes are never stated. The other
  pages are titled by what they are and keep to figures.
* Companies: ranked for the whole world or for the data regions in view.
* Shareable URLs (`?id=uk-field-buzzard`, `?company=aker-bp-asa`, `?country=RUS`, `?year=1973`,
  `#map=zoom/lat/lng`). Old `?region=uk,eu` links still work: the map starts framed on those regions.
* **Phone layout (iPhone first)**: search bar and chips at the top, a draggable bottom sheet with three snap
  points (tabs only, half, full – drag its head, tabs included, tap the handle to open or close it, or pull the list down
  from the top; it closes on a tap on the empty map and names what is open while it is down), a swipe to the
  right on it for "←" and to the left for the page just gone back from, safe-area
  aware for the notch and home indicator, 16px inputs so iOS does not zoom, buttons 44px high,
  pinch-zoom without accidental rotation/tilt, a full-width Layers panel, a one-row History
  timeline above the sheet, and *Add to Home Screen* support (manifest + icons, standalone mode).
* **iPad and iPhone Duo**: up to 800 px wide the phone layout, wider the side panel – with the same swipes and 44px
  buttons. Folding, unfolding or turning the screen keeps what is open and what is in the middle of the map.

## Regions
| Region | Source | Production | Infrastructure |
|---|---|---|---|
| Norway (`no`) | Sodir FactPages/FactMaps, NLOD 2.0 | monthly per field since 1971, reserves | fields, discoveries, facilities, pipelines, wellbores, licences |
| United Kingdom (`uk`) | NSTA Open Data + PPRS, OGL v3 | monthly per field since 1975 | fields (with equity), platforms/FPSOs/terminals, subsea, pipelines, wellbores, licences |
| Denmark (`dk`) | Danish Energy Agency (Energistyrelsen): production workbook, field delineations, installations, licences (shapefiles, ED50/UTM 31N) | annual per field since 1972 (monthly figures are PDF only) | fields, 66 installations, licences and their owners; pipelines from GEM |
| USA – Gulf of America federal offshore (`gom`) | BOEM / BSEE data centers (OGOR-A production per completion, field register, block/platform/pipeline GIS, platform structures, lease owners), public domain | monthly per field since 1947 | fields (lease blocks merged into one outline), platforms with type (TLP, spar, semi, FPSO …) and names, pipelines, equity from current lease owners |
| Brazil (`br`) | ANP dados abertos (production per well, field register, outlines, concessionaires) | monthly per field since 1941 | fields with licensee shares, production units (FPSOs, approximate position), GEM pipelines |
| GEM regions: Rest of Europe (`eu`), Middle East (`me`), Russia & Caspian (`cis`), Africa (`af`), Canada (`ca`), United States (`us`), Mexico (`mx`), South & Central America (`sa`), Asia (`asia`), Australia & Oceania (`au`) | Global Energy Monitor GOGET/GOIT/GGIT + OOGPs platforms, CC BY 4.0 | one annual estimate per field (GEM) | field outlines, oil & gas pipelines, satellite-detected platforms. Country lists live in `scripts/gem-regions.mjs`. Alberta's oil sands use the AER's monthly reports, Alberta's and Saskatchewan's other fields Petrinex's monthly production per battery (non-commercial use) and Colombia the ANH's monthly production per field (non-commercial use); Texas uses the Railroad Commission's monthly production per lease, North Dakota and New Mexico the state regulators' monthly production per well (the DMR's Monthly Production Report; the OCD's via GO-TECH) and British Columbia the BC Energy Regulator's field areas with monthly production (GEM has no units there); Trinidad and Tobago uses the MEEI's monthly production per company (spread over each operator's fields); Angola spreads the EIA's country total over its blocks as the EITI reports them; Mexico uses SENER's monthly production per well (CSVs uploaded by hand to `inputs/mx/` in the data bucket) |
| Country comparison / choropleth | Energy Institute / U.S. EIA via Our World in Data, CC BY 4.0 | annual oil & gas production and consumption, TWh | Natural Earth 1:110m outlines (public domain) |
| Supplementary layers (all regions) | OGIM v3.1 (EDF / MethaneSAT), CC BY 4.0 – incl. VIIRS Nightfire flare volumes | annual flared gas per site | refineries, LNG, gas plants, terminals, compressor stations, named offshore platforms, flare sites |
| Trade flows | Energy Institute Statistical Review of World Energy (reproduced with attribution) | oil inter-area movements (crude, products; Mt/yr), gas trade by pipeline and LNG (bcm/yr) | – |
| Live tankers | [aisstream.io](https://aisstream.io) (terrestrial AIS worldwide, free API key) and/or [BarentsWatch](https://www.barentswatch.no/) live AIS (Norwegian Coastal Administration, Norwegian waters incl. the shelf) | positions every 30 min, 48 h tracks, calls at loading sites | tankers only (AIS types 80–89 + gas carriers), categorised by name, size and calls |
| History timeline | Our World in Data (Etemad & Luciani 1900–1979 via The Shift Project, Energy Institute, U.S. EIA), CC BY 4.0; U.S. EIA 1859–1899 (public domain) | annual oil & gas production per country 1859–today incl. USSR/Czechoslovakia/Yugoslavia, TWh | storyline events curated in `src/config/historyEvents.ts` |
| Oil and gas prices | U.S. EIA (daily Brent, WTI and Henry Hub through FRED; the US oil price 1859–1959), public domain; World Bank Commodity Price Data ("Pink Sheet"), CC BY 4.0; inflation: U.S. Bureau of Labor Statistics, public domain | daily for a year, yearly 1859–today, $ per barrel and per MMBtu | – |

## Run
```bash
npm install
npm run dev        # shows the published data (data.crudeatlas.app): nothing to download first
```
To work on the data itself – a source, the vector tiles, the offline copy – fetch it first (17 MB, no keys needed):
```bash
npm run data:pull  # the snapshots of the live version → public/data (not in git)
npm run dev        # now shows public/data; builds its vector tiles first if they are missing (~30 s)
```
Delete `public/data` to go back to the published data.

## How the app loads data (built for phones)
The snapshots in `public/data/<region>/` (`npm run data:pull`) are the source of truth, but the app does not download them.
`scripts/build-tiles.mjs` turns them, plus the layer sources in `public/data/extra/`, into:

| File | What | When the app fetches it |
|---|---|---|
| `tiles/atlas.pmtiles` | vector tiles of every layer of every region (fields, bubbles, discoveries, facilities, pipelines, licences, grid, flares), zoom 0–10 | only the tiles in view, via HTTP range requests (PMTiles) – typically 100–400 kB per view, whatever the number of regions |
| `tiles/wells.pmtiles` | wellbores | only while the Wellbores layer is on |
| `tiles/lookup/search.json`, `search-more.json` | global search index: id, name, kind, region, bbox of every named feature + every company | when the search box gets focus (fields, discoveries, licences, companies first; platforms, pipelines, flares after) |
| `tiles/lookup/<region>.json` (+ `.wells.json`) | properties + bounding box of every feature, no geometry | on demand, per region: when one of its features is opened (click, search, shared link) |
| `tiles/index.json` | data version (part of every URL above), sizes | at start-up (1 kB) |
| `<region>/fields/<id>.json`, `summary.json`, `companies.json` | production series, region statistics, equity | when a field is opened / at start-up (all regions, ~90 kB) / Companies tab |

Switching layer sources on/off is a map filter, not a download. **Level of detail is ranked per tile**:
for fields, platforms & plants, pipelines and flare sites, every tile of zoom *z* holds only the most important
features in it (48–64 per tile: production and size for fields; production facilities with processing
(platforms, FPSOs, onshore plants) first, then refineries, LNG plants, terminals and gas plants by capacity,
then other platforms, subsea templates and compressor stations; diameter, name and length for pipelines;
flared volume for flare sites). A feature joins the map at the first zoom where it ranks in its tile, so busy
areas (Gulf of Mexico, Permian, North Sea) stay readable while sparse ones show their small fields early;
by zoom 7–8 everything is in. **Production bubbles** sit on the field's main processing installation (platform,
FPSO, onshore plant – from the facilities' *belongs to field* link) where there is one, else on the field:
production is reported per field, not per installation, so a field with several platforms keeps one bubble.
Below zoom 7 neighbouring producing fields **merge into one bubble** with their summed production
("Johan Sverdrup + 6 · 827 kboe/d"), biggest field first, so hubs and basins stand out; click one to zoom in
until its fields come apart. With an Oil/Gas, production, area or country filter, or a company in focus,
every field is shown on its own. Single bubbles keep fixed production thresholds (they also feed *Explore*),
wells start at zoom 7, shut-down features at 8. This keeps low-zoom tiles small (largest ~155 kB).
**Below zoom 4 the map is an overview of the big producing basins** (`scripts/basins.mjs`, ~50 of them: Permian,
South Pars / North Field, Ghawar, West Siberia, North Sea …): one labelled bubble per basin with the summed production
of its fields ("Permian Basin · 10.8 Mboe/d", `tiles/lookup/basins.json`, a few kB, fetched at start-up). Hovering one
lists its largest fields; a click flies in. Per-hub bubbles, platform icons and tankers take over from zoom 4. GEM units
that are parts of another field (company assets, development phases) are left out of these and all other production
sums (Explore, region totals, hub bubbles, company equity) so they are not counted twice. With a filter, a company in focus or the timeline the basins step aside and every field is shown on its own.
**The selected object stays in sight** (`src/map/selectionMarker.ts`): when it is under 28 px on the screen, not drawn at this
zoom or filtered out, a ring with its name takes over. A click on it, or *Show on map* in the fact box, flies back. When it
shows is decided in `src/map/markerCore.ts` (`node --test scripts/marker.test.mjs`).
**Circle or fill.** A single field shows its circle only while the circle is larger than its outline on the screen; from
then on the fill carries the production (stronger = more) and nothing covers the outline. Fields without an outline
(about a third of the output: Greater Burgan, Qurna West …) keep the circle. Parts of another field (`sub`) get no
production circle: a faint fill, or a dot where they have no outline, and their name from zoom 9. With a company in focus
all circles stay and show its net share. The map expressions are in `src/lib/productionCore.ts`
(`node --test scripts/production.test.mjs`).
**Company and country focus.** Searching a company or a country puts it in focus (`src/map/focus.ts`): its fields,
the facilities and pipelines it operates or that serve its fields – or everything in the country – keep their colours,
the rest of the map is dimmed to a backdrop and only the focus keeps its labels; *Explore* counts only the focus (a
company's fields at its equity share). Company names from the different sources are merged into groups
(`shared/companyGroups.ts`: "Equinor Energy AS", "Equinor UK Limited", "Statoil ASA" → Equinor; a hand-made list for
the larger ones, with their operating companies and those merged into them; for the rest the name without legal suffixes and
words for a unit or a country, "Talos Energy Offshore LLC" → Talos Energy; `node --test scripts/companyGroups.test.mjs`). The
data check lists new names that look like one company (`company-split`): the same telling word, or an operator whose fields
all belong to one owner. Add those to the list, or to `apart` in `scripts/data-check-baseline.json`. The tiles carry
`opg` (operator group) and, for facilities, `fid` (the field they serve) for this. Links: `?company=equinor`, `?focus=NO`.
Zoomed out, a **density** heatmap (production per 0.25° cell, plus a weaker share for active platforms & plants, log-scaled)
shows where the oil and gas come from and where the hidden detail is; it fades out by zoom 7 and can be switched off under *Layers*. Measured with an iPhone profile: whole world at start
≈ 350 kB of data, Norway ≈ 420 kB (before: 7.4 MB compressed / 44 MB parsed for the whole world).

A service worker (`public/sw.js`, production builds only) keeps tile ranges and data files the phone has
already fetched, capped at 1 500 tile ranges + 400 files, oldest first; nothing is downloaded ahead of time.
A new data build has a new version, so cached tiles are never mixed with newer data and old ones are dropped.

**Published data lives in Cloudflare R2** (see [docs/DEPLOY.md](docs/DEPLOY.md)): a monthly GitHub Action
rebuilds every source, the tiles and uploads a new version folder; an app built with `VITE_DATA_URL` reads
`current.json` from the bucket and ships without data (~2 MB). If a browser cannot reach the bucket's
address, the app reads the same files through its own (`functions/mirror/`, see docs/DEPLOY.md). Without `VITE_DATA_URL` the app uses
`public/data` when it is there, else the published data.

The tiles are build output (`.gitignore`): the deploy workflow runs `npm run data:tiles`, and `build.mjs`
rebuilds them after every successful source refresh (`--no-tiles` to skip). The writer is pure JavaScript
(`geojson-vt` + `vt-pbf` + `scripts/pmtiles-writer.mjs`), so it runs on Windows, macOS, Linux and CI alike.
The data is not in git: every published version holds its own snapshots (`snapshot.tar.gz`), which `npm run data:pull`
and the monthly refresh start from.

## Refresh the data
The published data is refreshed by `.github/workflows/data-refresh.yml` (docs/DEPLOY.md). To do it on a computer, run
`npm run data:pull` first. Then open **About the data** → **Refresh data (local development)** in the running app (`npm run dev` or `npm run preview`). It lists every source with
the date it was fetched, its production cut-off and size, flags sources that are older than their usual
update interval, and has a **Refresh** button per source, per group and for everything. The build log
streams into the panel and the map reloads the affected layers when a snapshot is done – no restart needed.

Under the hood the tab calls `scripts/build.mjs` through a small Vite plugin (`scripts/data-admin-plugin.mjs`,
dev/preview servers only – a static build has no such endpoint and the tab then only shows the status).
The same thing from the command line:
```bash
npm run data:build no            # one source: no uk br me eu cis af ca us mx sa asia au ogim flaring emissions site-emissions storage countries trade history prices
npm run data:build national      # groups: national (no uk br), gem (all GEM regions), layers (ogim flaring emissions site-emissions storage), world, all
npm run data:build uk -- --force # accept a snapshot that fails the sanity checks (see below)
npm run data:index               # rebuild public/data/manifest.json from the snapshots on disk
npm run data:remove ogim         # delete a source's published files + manifest entry (after enabled: false)
npm run data:tiles               # rebuild the vector tiles + lookups from what is in public/data
npm run data:publish             # upload a new data version to Cloudflare R2 (R2_* variables, docs/DEPLOY.md)
npm run data:pull                # download the live snapshots into public/data (no keys needed)
npm run fetch:no                 # the old fetch:* names still work and route through build.mjs
```
How a refresh works (`scripts/build.mjs`):
1. the source's fetch script runs in-process and writes into the staging directory `.build/` (`DATA_OUT`);
2. the result is compared with the published snapshot – a build whose counts fell by more than 30 % or whose
   production cut-off went backwards is rejected (upstream schema change or truncated download);
3. the finished snapshot is moved into `public/data/` with a few renames, so the app never sees a half-written
   snapshot and a failed or cancelled build changes nothing;
4. `public/data/manifest.json` records what was fetched when, counts, size and the last error per source
   (`node scripts/build.mjs --failures` lists the sources whose last build failed).

### Adding or removing a data source
Everything is driven by the registry in `scripts/sources.mjs`; the app reads which sources exist from
`manifest.json`, so it needs no change for a new layer source.
* **Supplementary layer** (adds features to existing map layers in every region it covers – plants,
  platforms, flares …): write `scripts/fetch-<name>.mjs` with `build()` that writes
  `extra/<id>/<region>.geojson` + `extra/<id>/index.json` (see `fetch-ogim.mjs`), add an entry with
  `kind: 'layer'`, `target` (map source, e.g. `facilities`) and licence/attribution, then
  `npm run data:build <id>`. A feature may list `supersedes: [ids]` to hide a less detailed one.
* **National region** (replaces GEM for a country): add an entry with `kind: 'region'`, `group: 'national'`
  and `countries`; the GEM regions and the layer sources then leave those countries to it (rebuild the
  affected GEM region with `--force`, its counts drop on purpose), and add the region to `src/config/regions.ts`.
  `gemInfrastructure.mjs` exports `gemPipelines()` / `gemPlatforms()` for national sources without their own
  pipeline or platform data.
* **Remove**: set `enabled: false` on the entry (it disappears from builds, the Data tab and the map; a
  national region's countries go back to GEM) and run `npm run data:remove <id>`. Users can also switch
  layer sources off on the map.

Sodir and NSTA publish monthly production about three weeks after month end, so refreshing them monthly is
plenty; the GEM feeds and the OWID / Energy Institute series change a few times a year.
(Behind an HTTPS proxy, Node ≥ 22.21 needs `NODE_USE_ENV_PROXY=1`. GEM needs Node ≥ 22.13 for the built-in
`node:sqlite`. GEM feeds (~170 MB) and the Energy Institute workbook are cached in `.cache/`.)

`npm test` runs the tests (`scripts/*.test.mjs`, a few seconds, no network), `npm run typecheck` the type check (the app with
`tsconfig.json`, the scripts and Pages Functions with `tsconfig.node.json`) and `npm run lint` ESLint (`eslint.config.js`: rules
that find mistakes, not matters of taste). `.github/workflows/ci.yml` runs all three on every pull request and before every
deploy: a failure stops the deploy.

The built app is fully static. Pushing to `main` deploys it to GitHub Pages (`BASE=/<repo>/ npm run build`
in the workflow); Settings → Data sources on the published site shows the snapshot status but cannot refresh – that is
done locally and committed.

## Structure
```
scripts/build.mjs         refresh orchestrator: staging, sanity checks, atomic swap, manifest.json (CLI + Settings → Data sources)
scripts/sources.mjs       registry of all data sources – add/remove/enable here (kinds: region, layer, global)
scripts/build-tiles.mjs   snapshots + layer sources → tiles/atlas.pmtiles, wells.pmtiles, lookup/<region>.json, lookup/search*.json
scripts/pmtiles-writer.mjs minimal PMTiles v3 writer (gzip tiles, leaf directories)
scripts/r2.mjs            publish / pull / prune data versions in Cloudflare R2 (S3 API)
.github/workflows/ci.yml   tests, type check, lint: every pull request, and before each deploy
src/App.tsx              the app: what is open, and how map, panel and search act on each other
src/app/                  its parts: data loading, lookups, URL and browser history, timeline, tour, Near me, reports, rail
src/lib/loadCore.ts      downloads of the app's data files: retry, share, never remember a failure, keep asking
.github/workflows/data-refresh.yml  monthly: fetch all sources → tiles → new version in R2
docs/DEPLOY.md            R2 bucket, CORS, API token, GitHub secrets, Cloudflare Pages
public/sw.js              service worker: caches tile ranges + data files within a fixed budget
scripts/remote-sqlite.mjs read tables of a remote SQLite/GeoPackage with HTTP range requests (OGIM, 3.8 GB)
scripts/fetch-ogim.mjs    OGIM → supplementary layers extra/ogim (plants, terminals, platforms) and extra/flaring
scripts/fetch-site-emissions.mjs CO₂ per site (EU emissions trading register, UK inventory) → extra/site-emissions; siteEmissionsCore.mjs
                          reads both, siteEmissionsList.mjs is the hand-kept list of which site is which field, platform or plant
scripts/fetch-storage.mjs CO₂ storage (Sodir, NSTA, NLOG, Danish Energy Agency, London Register) → extra/storage; storageCore.mjs
                          reads the regulators' records, storageRegister.mjs the register's. Kept by hand: storageSites.mjs, the
                          sites and names the regulators' maps leave out; storageProjects.mjs, the register's projects shown or left out
scripts/fetch-anp.mjs     ANP (Brazil) → region snapshot br
scripts/fetch-ens.mjs     Danish Energy Agency → region snapshot dk (ensLicences.mjs: the licences' owners)
scripts/shapefile.mjs     minimal shapefile reader + UTM → WGS84 and ED50 → WGS84 conversion
scripts/fetch-boem.mjs    BOEM/BSEE (US Gulf of America federal offshore) → region snapshot gom
scripts/filegdb.mjs       minimal Esri File Geodatabase reader (BOEM blocks, platforms, pipelines)
scripts/data-admin-plugin.mjs  Vite dev/preview plugin: /__data/status|refresh|cancel|events for Settings → Data sources
scripts/lib.mjs           shared helpers: ArcGIS paging, GeoJSON, production/companies aggregation, DATA_OUT
scripts/xlsx.mjs          dependency-free .xlsx reader (zip + sheet XML) for the Energy Institute workbook
scripts/fetch-sodir.mjs   Sodir (NO) → normalised GeoJSON/JSON (fields, facilities, pipelines, companies …)
scripts/fetch-nsta.mjs    NSTA (UK) → same files
scripts/fetch-gem.mjs     Global Energy Monitor + OOGPs → one snapshot per GEM region
scripts/gem*.mjs          its parts: gemFeeds (downloads), gemText (names, owners, shapes), gemReports (regulators' production
                          in place of GEM's estimates), gemFields (added fields, sub-units), gemInfrastructure (pipelines, platforms)
scripts/gem-regions.mjs   country lists of the GEM regions (ids match src/config/regions.ts)
scripts/gemPlaces.mjs     hand-kept: fields GEM puts in the wrong place or in the middle of a state, with where they are instead
scripts/fieldPositions.mjs finds fields far from the flares, platforms and plants of their name (check-data.mjs lists them)
scripts/plantFeeds.mjs    which fields send oil or gas to Kårstø, Kollsnes, Nyhamna, Sture and Mongstad, from Sodir's field descriptions
scripts/plantFields.mjs   puts together every source of which fields feed a plant; a new source is one entry there
scripts/plantFeedsList.mjs the fields that feed LNG plants, kept by hand with a page for each
scripts/addedPlants.mjs    plants that OGIM lacks, kept by hand with a source for each; left out once OGIM lists them
scripts/lngCapacity.mjs    the whole capacity of LNG plants that OGIM gives with one train, with a source for each
scripts/refineryRuns.mjs  crude processed per refinery (Climate TRACE's estimate), paired with the atlas's refineries
scripts/plantPipelines.mjs  which pipelines start or end at a refinery, terminal, gas plant or LNG plant
scripts/fetch-countries.mjs OWID/Energy Institute/EIA → annual country production & consumption
scripts/fetch-trade.mjs   Natural Earth outlines + Energy Institute trade matrices → countries.geojson, trade.json
scripts/fetch-ais.mjs     AIS (aisstream.io / BarentsWatch) → ais/vessels.json + tracks.json: tankers only, calls at loading sites
.github/workflows/ais.yml every 30 min (started by workers/ais-cron): read BarentsWatch / listen to aisstream for 4 min, merge with the previous run, upload to R2 live/ais/
src/lib/ais.ts, src/map/vessels.ts, src/components/VesselDetail.tsx   tanker layer: loading, dead reckoning, icons, fact box
scripts/fetch-history.mjs OWID (Etemad & Luciani, EI, EIA) + EIA 1859–1899 → history.json (annual production per country)
scripts/fetch-prices.mjs  EIA + World Bank + US consumer prices → prices.json (oil and gas a year, then and in today's dollars)
scripts/fetch-live-prices.mjs  FRED + World Bank → live/prices.json (a year of daily prices), by .github/workflows/prices.yml
scripts/data/             the two old series that never change: the US oil price 1859–1959, US inflation 1859–1913
public/data/extra/<id>/   supplementary layer per source: <region>.geojson + index.json
shared/                   what both the app and the scripts or Pages Functions use: company groups, names, places, lists, lenses,
                          link previews (TypeScript that Node runs as it is; the scripts import it with its .ts ending)
public/data/<region>/     data snapshot per region (not in git: npm run data:pull); countries.json, countries.geojson,
                          trade.json, history.json, country-emissions.json are global; manifest.json describes all of them
src/config/regions.ts     region registry with continent groups (add DK, NL, US-GoM … here)
src/config/historyEvents.ts  curated storyline for the History timeline (year, place, text, Wikipedia link, field id)
src/map/                  MapLibre view, layer styles, facility icons, world layers (choropleth + animated flows), history bubbles/markers
src/components/           sidebar panels, charts, companies, countries, history + timeline bar, data tab, gallery, layer control
src/lib/dataAdmin.ts      client for the local refresh API (falls back to manifest.json when served statically)
docs/DATA_SOURCES.md      open data providers (national regulators, OGIM, GEM …) and roadmap
docs/BRAND.md             brand guide: mark, colours (Ink / Paper), typography, icon files in public/icons/
```

## Data & licences
* Norway: © Norwegian Offshore Directorate (Sodir), [NLOD 2.0](https://data.norge.no/nlod/en/2.0).
* United Kingdom: contains information provided by the North Sea Transition Authority,
  [Open Government Licence v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
* Brazil: [ANP dados abertos](https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos) (Agência Nacional do
  Petróleo, Gás Natural e Biocombustíveis), open data with attribution.
* Plants, terminals, platforms and gas flaring: [OGIM v3.1](https://zenodo.org/records/24505991), Environmental
  Defense Fund / MethaneSAT, CC BY 4.0 (flare volumes: VIIRS Nightfire, Colorado School of Mines EOG).
* CO₂ per site: [EU emissions trading register](https://climate.ec.europa.eu/areas-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en)
  (European Commission, CC BY 4.0) and the UK's [National Atmospheric Emissions Inventory](https://naei.energysecurity.gov.uk/)
  (Crown copyright, OGL v3).
* CO₂ storage: Norwegian Offshore Directorate (NLOD 2.0), North Sea Transition Authority (OGL v3),
  [NLOG](https://www.nlog.nl/en) and the [Danish Energy Agency](https://ens.dk/en/supply-and-consumption/licenses-exploration-and-storage-co2-including-environmental-consultation);
  outside the North Sea the [London Register of Subsurface CO₂ Storage](https://zenodo.org/records/15147435)
  (Imperial College London, CC BY 4.0).
* GEM regions: © [Global Energy Monitor](https://globalenergymonitor.org/) (GOGET, GOIT, GGIT) and the
  [OOGPs](https://doi.org/10.5281/zenodo.18350974) platform dataset, CC BY 4.0.
* Country production & consumption: [Our World in Data](https://ourworldindata.org/fossil-fuels) (CC BY 4.0),
  based on the Energy Institute Statistical Review and U.S. EIA.
* History timeline: Our World in Data (CC BY 4.0) – Energy Institute, Etemad & Luciani *World Energy
  Production 1800–1985* (machine-readable version by The Shift Project), U.S. EIA; U.S. 1859–1899 from
  the [U.S. EIA](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=MCRFPUS1&f=A) (public domain).
* Oil and gas prices: [World Bank Commodity Price Data](https://www.worldbank.org/en/research/commodity-markets) (CC BY 4.0;
  averaged to years and adjusted for inflation here), [U.S. EIA](https://www.eia.gov/) and [FRED](https://fred.stlouisfed.org/)
  (public domain). Inflation: U.S. Bureau of Labor Statistics (public domain), before 1913 the estimates in its
  [Handbook of Labor Statistics 1973](https://fraser.stlouisfed.org/title/handbook-labor-statistics-4025/handbook-labor-statistics-1973-499008).
* Trade flows: [Energy Institute Statistical Review of World Energy](https://www.energyinst.org/statistical-review),
  © Energy Institute, reproduced with attribution. Country outlines: [Natural Earth](https://www.naturalearthdata.com/), public domain.
* Photos: Wikimedia Commons – licence & author shown per image.
* Basemap: © [OpenStreetMap](https://openstreetmap.org/copyright) contributors, © CARTO (development, non-commercial);
  before a commercial launch the self-hosted [Protomaps](https://protomaps.com) map on R2 (see docs/DEPLOY.md step 4).

See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for the global data plan.
