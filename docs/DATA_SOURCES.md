# Data sources

Goal: open (free, redistributable) data for oil & gas **infrastructure** (fields, platforms, pipelines,
wells, licences) and **production** (per field / per well, monthly), starting with Norway and growing to
the whole world. The app works on static snapshots ("cut-off" data), not real-time feeds.

Every region is produced by one script in `scripts/` that writes the same normalised files
(`fields.geojson`, `fields/<id>.json`, `facilities.geojson`, `pipelines.geojson`, `wellbores.geojson`,
`licences.geojson`, `discoveries.geojson`, `quadrants.geojson`, `fieldpoints.geojson`, `companies.json`,
`summary.json`) to `public/data/<region>/`. Shared helpers (ArcGIS paging, GeoJSON, production
aggregation, companies, and approximate field-polygon area in km²) live in `scripts/lib.mjs`. Units
follow Sodir: liquids in million Sm³, gas in billion Sm³, 1 000 Sm³ gas = 1 Sm³ o.e. Empty files are
fine for layers a source does not have.

Downloads are kept in `.cache/` and used again for a week when building on a computer (`savedCopy` and `reusable` in
`scripts/lib.mjs`; a test keeps every source on them). The data refresh downloads everything again (`DATA_FRESH=1`), except
editions that never change; a saved copy is used only when a download fails.

Status legend: ✅ in use · 🟡 evaluated, planned · ⚪ candidate, not yet evaluated

---

## 1. In use

### ✅ Norway – Norwegian Offshore Directorate (Sodir, formerly NPD)
| | |
|---|---|
| Infrastructure | ArcGIS FeatureServer `https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer` (fields 7100, discoveries 7000, facilities 6000, pipelines 6100, wellbores 5000, licences 3000, quadrants 1002 + ~70 attribute tables) |
| Production | FactPages CSV `field_production_monthly` (oil, gas, NGL, condensate, o.e., produced water – **monthly per field**, from 1971) |
| Other | Reserves (7113), licensees (7108), operators (7110), field descriptions (7102), images (7106), expected investments (7107) |
| Licence | Norwegian Licence for Open Government Data (NLOD 2.0) – attribution "Sodir" |
| Plants on land | Kårstø, Kollsnes, Nyhamna, Sture and Mongstad list the producing fields that send them oil or gas, read from the *Transport* text of each field (`scripts/plantFeeds.mjs`). No source found for how much each plant takes in per field. Melkøya shows Snøhvit's production, because all of Snøhvit's gas goes there (`shared/facilityField.ts`) |
| LNG plants elsewhere | The fields that feed 40 LNG plants in 16 countries, from a list kept by hand with the page that names them (`scripts/plantFeedsList.mjs`); the fact box links to that page. Left out: plants on a national gas grid (United States, Canada, Mexico, Egypt, Trinidad) |
| A new source of plants' fields | One entry in `FEED_SOURCES` (`scripts/plantFields.mjs`), or `fedBy` written on the facility by the script that fetches a region. `plantFields` merges all sources; what matches no plant or field shows as a warning in the data check |
| Script | `scripts/fetch-sodir.mjs` → `public/data/no/` |
| Update | Production monthly (~2-month lag). Re-run `npm run fetch:no` |

### ✅ United Kingdom – North Sea Transition Authority (NSTA)
| | |
|---|---|
| Infrastructure | ArcGIS Online feature services (org `NSTA_GIS`, base `https://services-eu1.arcgis.com/OZMfUznmLTnWccBc/arcgis/rest/services/`): `Offshore_hydrocarbon_fields_(WGS84)` (471 fields incl. current licensees + equity %), `UKCS offshore infrastructure surface points WGS84` (platforms, FPSOs, terminals, buoys), `UKCS_offshore_infrastructure_subsea_points_(WGS84)` (templates, manifolds, wellheads …), `UKCS_offshore_infrastructure_pipeline_linear_(WGS84)` (pipelines, umbilicals, risers), `UKCS_offshore_wellbore_top_holes_(WGS84)` (13 k wells), `UKCS offshore petroleum licences WGS84`, `UKCS_quadrants_(WGS84)` |
| Production | `UKCS_hydrocarbon_field_production_reports_PPRS_polygons_WGS84` layer 6 – PPRS **monthly per field** since 1975 (oil m³, associated/dry gas 10³ Sm³, condensate, injection, flaring, water). Some units are sub-fields ("BRAE-NORTH [Part of BRAE]") and are folded onto the field polygon |
| Not available | Reserves per field, discoveries (undeveloped), field descriptions/photos, operator history |
| Licence | Open Government Licence v3 – attribution "Contains information provided by the North Sea Transition Authority" |
| Script | `scripts/fetch-nsta.mjs` → `public/data/uk/`. Licensees are legal entities; they are grouped to companies via the licence layer's `LICORGGRP` + a small alias list |
| Update | PPRS monthly (~3–4-month lag; the cut-off is the last month with ≥ 80 % of the usual number of offshore reports; onshore units report later). Re-run `npm run fetch:uk` |
| Discovery | ArcGIS Online search `https://www.arcgis.com/sharing/rest/search?q=NSTA offshore fields type:"Feature Service"` lists all ~80 services (WGS84 / ETRS89 / ED50 variants) |

### ✅ Middle East and the rest of the world – Global Energy Monitor + OOGPs (no national open data)
| | |
|---|---|
| Fields | GEM **GOGET** GeoJSON feeds used by GEM's own maps: `https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-interim-maps/main/trackers/ggit-goget/goget_areas_latest.geojson` (outlines, 26 MB) and `.../goget_map_latest.geojson` (centroids for units without an outline, 4 MB). Attributes: country, basin, status, fuel type, owner/parent with shares, operator, **latest annual production** (`ProdOil` million bbl/y, `ProdGas` million m³/y, with reference year), capacity, GEM wiki link |
| Positions | GEM puts some fields in the wrong place, and others in the middle of their state or country (57 in Queensland, 38 in Alberta, 11 in Oman). Those with a source for the right place are moved in `scripts/gemPlaces.mjs`: to the flare, platform or plant of that name in OGIM, to the project's plant in Petrinex, or to the middle of its wells in [Queensland's register](https://www.data.qld.gov.au/dataset/queensland-borehole-series) (© State of Queensland, CC BY 4.0). The fact box says where the marker is and how far away GEM has it. A field still at a point shared by ten or more says that its position is not known (*Position: Not known*); *Position: Approximate* is shown wherever GEM or the atlas is not exact. `scripts/check-data.mjs` lists new cases at every refresh (`scripts/fieldPositions.mjs`) |
| Reserves | GEM's **GOGET Excel workbook** (download form on the GOGET project page, ~1×/year; the feeds have no reserves), sheet "Field-level reserves data": per unit the classes and years of the sources GEM cites. `node scripts/gogetReserves.mjs <workbook.xlsx>` keeps per unit and fuel the newest year and of that year the best reserve class (remaining → 2P → 1P → Russian A+B1+C1 → unspecified "reserves"); in-place volumes, EUR and resources are left out. Result committed as `scripts/data/goget-reserves.json` (March 2026: 2 940 units), joined to the feeds by unit ID and shown in the field panel with class and year. Never summed – classes and years differ |
| Pipelines | GEM **GOIT** (oil/NGL) and **GGIT** (gas): `https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-data-ops/map-data/goit_map_latest.geojson` (72 MB), `.../ggit_map_latest.geojson` (67 MB) – name, status, fuel, diameter, length, capacity, owners, start year |
| Platforms | **OOGPs** – offshore platforms detected from Sentinel-1/2 2017–2023, Zenodo record 18350974 (`OOGPs_v1.0.0.zip`, 1 MB, GeoPackage). Position, country/EEZ, installation/removal date, VIIRS flaring flag – no names or operators |
| Regions | One snapshot per region, defined by a country list in `GEM_REGIONS` in `scripts/gem-regions.mjs`: `me` Middle East, `eu` Rest of Europe (excl. NO/UK), `cis` Russia & Caspian, `af` Africa, `ca` Canada, `us` United States, `mx` Mexico, `sa` South & Central America, `asia` Asia, `au` Australia & Oceania. Every GEM country belongs to exactly one region (the script warns about unassigned countries); units shared with Norway or the UK are left to the national snapshots. Field outlines and pipelines are simplified (~50 m / ~400 m tolerance) in the large regions, which cut the former single world snapshot from 25 MB of fields to ~10 MB spread over ten files (Canada alone went from 9.5 to 1.8 MB) |
| Owners | GEM's "Parent" list, the owners behind the companies that hold the licence (its "Owner" list). GEM writes 0.0 % for a parent whose share it has not worked out. `parseOwners` (`scripts/gemText.mjs`) takes it from the "Owner" list where that settles it (the part of the company that bears the parent's name, or what the others leave when one parent is left); otherwise the share stays unknown (`null`), the app says "share not known" and the field does not count in that company's equity production. For fields from state and provincial well data the "owners" are the operators with their parts of the production |
| Double listings | GEM lists some big fields twice: the field ("Spraberry Trend", "South Pars") and, as units of their own, the company assets or development phases inside it ("Spraberry (Trend Area) - Pioneer … Oil and Gas Asset", "Phantom (Wolfcamp) - XTO … Asset", "South Pars (Phase 6-8) Gas Phase"), and Texas operator units without "asset" in the name ("Spraberry (Trend Area) - Oxyrock Operating", parts only of a whole field with the same name stem). `subunitIds` in `scripts/basins.mjs` matches them by name and distance (bracketed formation names only when the parts add up to about the field's own estimate); `fetch-gem.mjs` marks them `partOf`/`sub`. Region totals, top fields, Explore, hub bubbles and basins count the field only; company equity counts a part's owners only when the field has none, operated production a part's operator only when the field has none (`sub` 1 vs 2) |
| Caveats | Production is **one annual estimate per field** (reference years differ; the script spreads it over 12 months so charts work and labels it). Covers only units GEM tracks. No wells or licences; reserves only per field and as reported (see Reserves). A pipeline between two GEM regions is shown once, in the region of its start country (`pipelineOwner`); one touching a country with a national source is left to that source |
| Estimates above the country's production | `EIA_CALIBRATED` in `calibration.mjs`, for countries whose GEM oil estimates add up to more than the country produces and that publish no field data. The estimates older than a cut-off year – all of them where the year does not tell – are scaled down (never up) so that the country's fields add up to the EIA's crude oil production; published figures (`fieldFigures.mjs`), newer estimates and gas are kept, a field's parts do not count beside it, and every scaled field's note says so. Dec 2026, against the EIA's 2025 figures: **Venezuela** before 2019 ×0.35 (estimates from 2005–2018, ~1.3 Mb/d, against 973 kb/d in all); **Libya** before 2021 ×0.20 (353 kb/d from before the end of the outages of 2011–2020; the newer estimates alone come to 1292 of 1363 kb/d); **South Sudan** before 2024 ×0.41 (all of GEM's 273 kb/d is from before the pipeline rupture of 2024, against 113 kb/d); **Yemen** before 2015 ×0.13 (one estimate from 1992, 118 kb/d, against 15 kb/d); **Iran** all ×0.72 (4.7 Mb/d without South Pars, mostly capacities – the EIA puts the country's whole crude oil capacity at 3.8 Mb/d; with South Pars' condensate, 665 kb/d, the total is 4051 kb/d); **Algeria** all ×0.79 (1438 kb/d without the fields GEM lists twice, some of it plant capacity or a field's peak, against 1143 kb/d) |
| Reinjected gas | `scripts/alaskaGas.mjs`. GEM's gas for Alaska's North Slope is gross: Prudhoe Bay 82 bcm a year, all of the slope ~95 bcm. There is no gas pipeline to the market, and nearly all of it is pumped back (EIA, 2025: 3,171 of 3,546 Bcf). The slope's gas is scaled down (~×0.09) so that Alaska's fields add up to the state's [marketed production](https://www.eia.gov/dnav/ng/ng_prod_sum_dc_sak_mmcf_a.htm) (369 Bcf = 10.5 bcm in 2025; 355–373 Bcf since 2021), which cuts Prudhoe Bay from ~1.6 to ~0.3 Mboe/d. Cook Inlet's gas is sold and kept. The EIA figure is a constant in the script – update it now and then |
| Licence | GEM: CC BY 4.0 ("Global Oil and Gas Extraction Tracker, Global Energy Monitor, <release>"). OOGPs: CC BY 4.0. The GitHub feeds are GEM's interim map data, not a formal API – downloads are cached in `.cache/gem/` |
| Script | `scripts/fetch-gem.mjs <region>|all` → `public/data/<region>/`; `npm run fetch:gem` rebuilds all regions |
| Update | GOGET feed rebuilt daily from GEM's database; GEM publishes releases ~2×/year. Re-run `npm run fetch:gem`; feeds in `.cache/gem` older than a week are downloaded again, and all of them in every data refresh (the national sources match GEM's current unit names, and the data refresh restores `.cache` from earlier runs), delete `.cache/gem` to force it. Reserves: on a new GOGET release download the workbook, run `node scripts/gogetReserves.mjs <file>` and commit `scripts/data/goget-reserves.json` |

### ✅ Country production and consumption – U.S. EIA International Energy Statistics
| | |
|---|---|
| Data | EIA's international bulk file [`INTL.zip`](https://www.eia.gov/opendata/bulk/INTL.zip) (~25 MB zip, JSON lines; no API key). Series in quadrillion Btu, annual: `INTL.4415-1-<ISO3>-QBTU.A` / `4415-2` total energy production / consumption from petroleum and other liquids, `INTL.4413-1` / `4413-2` from natural gas |
| Measure | TWh/year (quad Btu × 293.071), an energy-equivalent measure that allows oil and gas to be compared and summed; it is not a physical barrel or cubic-metre volume. EIA's "petroleum and other liquids" includes NGL, biofuels and refinery gain, so oil figures run ~5 % above the Energy Institute's (USA 10 778 vs 10 350 TWh in 2024) |
| Coverage | 218 countries/territories with a value since 2000 (EIA aggregates such as World, OPEC and regions, and stopped entities such as East Germany, are dropped); each series uses its latest year (2024 in the Nov 2026 file) |
| Licence | U.S. federal government data, public domain (the copyright field is "None" for every series) – replaced OWID / Energy Institute in Dec 2026 because the EI terms do not allow commercial reuse without permission |
| Cache | `.cache/eia/INTL.zip`, re-downloaded when older than a week |
| Script | `scripts/fetch-countries.mjs` → `public/data/countries.json`; run `npm run fetch:countries` |
| In the app | Countries tab (rankings by production, consumption, net exports, net imports; country detail) and the **World energy → Producers & consumers** map layer: a choropleth of net balance / production / consumption for oil, gas or both, joined at runtime with the Natural Earth outlines below |

### ✅ Country emissions from oil and gas – Global Carbon Project, OSPAR, Climate TRACE
| | |
|---|---|
| Burning | [Global Carbon Project](https://zenodo.org/records/5569234) fossil CO₂ dataset (Zenodo, always the latest version; answers 403 without a `User-Agent`), CC BY 4.0. Only the columns *Oil*, *Gas* and *Flaring*, Mt CO₂ a year per country, to 2025. International shipping and aviation are entries of their own and belong to no country. Kosovo is `KSV` there, `XKS` at the EIA and here |
| Producing, reported | [OSPAR](https://odims.ospar.org/) *Discharges, spills and emissions from offshore oil and gas installations*, one edition a year, copyright waived. Part B, sheet `PtBTb6`: CO₂ (Mt) and methane (kt) since 2015 for Norway, the UK, Denmark and the Netherlands – offshore only. Totals per country, not per installation. Germany, Ireland and Spain are left out (next to nothing offshore) |
| Producing, estimate | [Climate TRACE](https://climatetrace.org/) API v7 `/rankings/countries`, production + transport, CO₂e (100 years) since 2021, CC BY 4.0. Without refineries |
| Caveats | Burning and producing overlap (gas burned on platforms, flaring): never add them. Reported methane counts × 29.8, the factor in Climate TRACE's own totals. For Norway, Climate TRACE is more than four times what is reported (2024: 45.1 against 9.6 Mt CO₂e); its CO₂ alone equals all CO₂ from oil, gas and flaring in the country. [norskpetroleum.no](https://www.norskpetroleum.no/en/environment-and-technology/emissions-to-air/) has a wider Norwegian figure with some plants on land (10.8 Mt in 2025) |
| Script | `scripts/fetch-country-emissions.mjs`, readers in `scripts/countryEmissionsCore.mjs` (registry id `country-emissions`) → `public/data/country-emissions.json`, about 90 kB compressed, loaded only when a country is open |

### ✅ Country outlines – Natural Earth 1:110m
| | |
|---|---|
| Data | `ne_110m_admin_0_countries.geojson` from the [natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) repository; ISO 3166-1 alpha-3 (`ISO_A3`, falling back to `ISO_A3_EH` for France/Norway) and label points (`LABEL_X/Y`). Coordinates rounded to 0.01° → 166 KB |
| Licence | Public domain |
| Script | `scripts/fetch-trade.mjs` → `public/data/countries.geojson` |

### ✅ Oil and gas trade flows – Energy Institute Statistical Review of World Energy
| | |
|---|---|
| Data | The "all data" Excel workbook of the Statistical Review (2025 edition, `EI-Stats-Review-ALL-data.xlsx`, 15 MB; URL in `scripts/fetch-trade.mjs`). Sheets used: **Oil – Inter-area movements** (crude and products, million tonnes, exporter rows × importer columns), **Gas trade <year> – pipeline** and **Gas trade <year> – LNG** (billion cubic metres, importer rows × exporter columns). Parsed with the dependency-free reader in `scripts/xlsx.mjs` |
| Nodes | Countries are placed at their Natural Earth label point; EI aggregates such as "Other Europe", "Other CIS" or "West Africa" are placed by hand (`REGION_NODES`). Sub-total rows (Europe, CIS, Asia Pacific …) in the gas matrices are skipped. Flows < 0.05 are dropped |
| Scale | Flows carry a common `mtoe` value for widths: 1 Mt oil ≈ 1 Mtoe, 1 bcm gas ≈ 0.86 Mtoe (EI conversion factors) |
| Caveats | The oil matrix is partly regional (e.g. "Europe", "S. & Cent. America"), so intra-regional oil trade is invisible; LNG includes re-exports. Reference year is the edition year − 1. The EI download is behind a bot check – the script sends a browser-like user agent and fails loudly if it receives an HTML page instead (download manually to `.cache/ei/` in that case). The 2026 edition is currently gated behind an e-mail form |
| Licence | © Energy Institute; data may be reproduced with attribution ("Energy Institute Statistical Review of World Energy 2025") |
| Script | `scripts/fetch-trade.mjs` → `public/data/trade.json` (69 nodes, ~600 flows); `npm run fetch:trade` |
| In the app | **World energy → Trade flows**: arcs from exporter to importer (quadratic curve bowed to the right so opposite directions do not overlap), width ∝ Mtoe, oil green / gas red, moving dashes, an arrowhead and the volume on each. The app sums the file up to seven regions (`src/lib/tradeCore.ts`, divided as the EI divides the world), and splits one region or one country on request; the 12 largest flows of a step, or all. A country the EI counts only in a regional sum (Norway's or Brazil's oil) says so and shows its region. The panel draws the same flows as a diagram, in Mtoe, and divides a country's listed imports and exports between its partners, per fuel in the source's own unit (Mt, bcm). They are shares of the *trade*, not of what the country uses; partners that are sums say "several countries" and never make the headline; where only LNG is listed for a buyer it says LNG |

### ✅ Oil and gas prices – U.S. EIA, World Bank
| | |
|---|---|
| Daily | Brent, WTI and Henry Hub from the U.S. EIA, as CSV from [FRED](https://fred.stlouisfed.org/) (`DCOILBRENTEU`, `DCOILWTICO`, `DHHNGSP`; no key). Published in batches, some days late |
| Monthly and yearly | [World Bank Commodity Price Data](https://www.worldbank.org/en/research/commodity-markets) ("Pink Sheet"), the monthly Excel file from 1960. Only Brent and gas in the US, Europe and Japan (LNG, from 1977) are read; the other goods in it (coal, metals, food …) are left out. Years are averages of the months published. The file's address changes, so the script looks it up on the page |
| Before 1960 | U.S. EIA, *U.S. Crude Oil First Purchase Price*, 1859–1959. It never changes, so it is kept in `scripts/data/us-oil-price.json` |
| Inflation | US consumer prices, `CPIAUCNS` (Bureau of Labor Statistics, through FRED) from 1913; before that the estimates in the BLS's own [Handbook of Labor Statistics 1973](https://fraser.stlouisfed.org/title/handbook-labor-statistics-4025/handbook-labor-statistics-1973-499008) (Bulletin 1790, table 121, p. 287; kept in `scripts/data/us-cpi-before-1913.json`), scaled to meet the BLS in 1913. Dollars of the last full year |
| Caveats | The US price until 1959 and Brent from 1960 are two different oils ($2.90 and $1.60 at the joint), so the graph draws two lines with a labelled break. Inflation before 1913 is an estimate: studies by E. D. Hoover (1851–1890) and A. Rees (1890–1912), joined by the BLS |
| Checks | A price that is not a number or outside a sensible range is refused; a source that fails keeps its last prices, with their dates; the daily job fails visibly when daily prices are more than 14 days old or monthly ones more than 70 |
| Licence | EIA, BLS: public domain (FRED: "citation requested"). World Bank: CC BY 4.0 by its [Data Catalog entry](https://datacatalog.worldbank.org/search/dataset/0038238): give credit and say what was changed |
| Script | `scripts/fetch-prices.mjs` → `public/data/prices.json` (`npm run fetch:prices`); `scripts/fetch-live-prices.mjs` → `live/prices.json`, daily by `.github/workflows/prices.yml` |
| Not used | Free real-time feeds: their terms forbid showing the prices to others, or they put their own box into the page |

### ✅ Historical production 1859–today – U.S. EIA (from 1980) + Our World in Data (before)
| | |
|---|---|
| Data | The same OWID `fossil-fuels` Grapher CSV used for the country comparison, but the **full time series** (`?fuel=oil|gas&metric=production&per_capita=total`). Since the 2026 update OWID splices **Etemad & Luciani, *World Energy Production 1800–1985*** (machine-readable 1900–1979 for 127 countries, released by The Shift Project with the author's agreement) with the Energy Institute (1965–) and U.S. EIA, giving annual oil and gas production per country **1900–2025** in TWh, including historical entities (USSR 1900–1984, Czechoslovakia, Yugoslavia, East/West Germany, Serbia and Montenegro) |
| From 1980 | **U.S. EIA International Energy Statistics** – production in energy terms per country (`INTL.4415-1` petroleum and other liquids, `INTL.4413-1` natural gas, quadrillion Btu → TWh), the same series as the Countries panel, from the bulk file `fetch-countries.mjs` already downloads. From each country's first EIA year with production on, the timeline shows the EIA's values, so History and Countries agree. OWID's older years are scaled per country to meet the EIA over its first five years (`joinAtEia` in `scripts/historyCore.mjs`; ratios outside 0.5–2 are not applied and logged – gas in Hungary, Israel, Peru and Syria). The EIA's energy series carry zeros for 1980–1983 in many countries (not reported yet), so those join in 1984. A country the EIA reports as zero throughout (Guyana's oil, so far) keeps OWID's series. The timeline ends with the EIA's latest year (2024 at the end of 2026). **World** = the sum of the country series (the EIA's own world total lacks the USSR's oil and, for 1980–1983, everyone but the US) |
| Before 1900 | **U.S. EIA "U.S. Field Production of Crude Oil", annual (series MCRFPUS1)** – 1859 (2 000 bbl) onwards, parsed from the dnav HTML table (the XLS is legacy BIFF; the API needs a key). Thousand barrels are scaled so the series joins OWID exactly in 1900 (~1.55 TWh per million bbl). **Russian Empire (Baku)**: no machine-readable series exists, so a handful of widely cited points (0.03 Mt 1870 · 0.4 Mt 1880 · 3.9 Mt 1890 · 8.3 Mt 1898; Yergin, Mir-Babayev) are interpolated and flagged `approxUntil: 1899`. World before 1900 = sum of the available series |
| Processing | Historical entities are kept only in years when none of their successor states reports (e.g. USSR until 1984, Russia/Kazakhstan/… from 1985) so nothing is double counted. Bubble positions come from the Natural Earth label points in `countries.geojson`; historical entities and micro-states are placed by hand. Series are stored as arrays aligned to a per-country `from` year (82 kB for 117 series) |
| Storyline | `src/config/historyEvents.ts` – ~50 curated events (year, place, coordinates, 2–3 sentences, Wikipedia link, optional field id in a regional snapshot such as `no-field-43506` Ekofisk). Facts, not data: edit freely |
| Timeline filter | Regional layers are filtered by year in History mode: fields by `discoveryYear`/`startYear` (complete for Sodir and NSTA, ~6 % for GEM), facilities by `startup`, pipelines by `startYear`/`startup`. Undated features are hidden in the past and shown only at the present day. Present-day production bubbles and the world choropleth are replaced by the historical country bubbles |
| Caveats | Energy terms (TWh); barrels/day and bcm shown in the app are approximate conversions (11.63 TWh/Mtoe, 7.33 bbl/t, 10.55 TWh/bcm). EI "oil" includes NGLs and other liquids; E&L is crude. Gas before 1970 is sparse outside the US |
| Licence | EIA public domain (1980–). Before 1980: OWID CC BY 4.0 (cite "Energy Institute – Statistical Review of World Energy; Etemad & Luciani (1991); U.S. EIA – processed by Our World in Data"); the Energy Institute's part of it is 1965–1979 only |
| Script | `scripts/fetch-history.mjs` → `public/data/history.json`; `npm run fetch:history` (part of `fetch:world`). OWID CSVs and the EIA page are cached in `.cache/owid/`, the EIA bulk file in `.cache/eia/` |
| Not found | Open per-country series 1860–1899 other than the US (Etemad & Luciani's book covers 1800+ but the Shift Project release starts in 1900); field-level discovery years world-wide (GEM has ~6 %; Wikidata P575/P571 and Wikipedia's lists of oil fields are CC BY-SA candidates for a curated giant-fields layer) |

### ✅ Denmark – Danish Energy Agency (Energistyrelsen)
| | |
|---|---|
| Production | "Monthly and yearly production" page: workbook `1972-<last year>.xlsx` with **annual** oil (thousand m³), gas (million Nm³) and water per field. Monthly figures exist only as PDF reports (SI and OFU units), so the app shows the annual totals as an even monthly profile (labelled) and the cut-off is the last full year |
| Fields | Shapefile "field delineations" (ED50 / UTM 31N → WGS84 in `scripts/shapefile.mjs`); fields delineated in parts ("South Arne – western part", "Halfdan (Igor area)") are merged. Workbook names that differ: Syd Arne = South Arne, Tyra SE = Tyra Southeast; Ravn has no outline |
| Facilities | Shapefile "offshore installations" (66): name, category, function, operator, start year, status, water depth |
| Licences / ownership | Shapefile "licences" (outlines); operator and companies' shares from the page [Danish Licences and Licensees](https://ens.dk/en/energy-sources/danish-licences-and-licensees), read by `scripts/ensLicences.mjs`. A field has the owners of the licence of its name, else of the one it lies in. Global Energy Monitor's owners only where there is no such licence (it had Solsort's owners for Skjold, December 2026) |
| Pipelines | Global Energy Monitor |
| Wells | Shapefile "exploration and appraisal wells" (371, 1935–2019, ED50 lon/lat): name, well number, licence, operator, rig, spud/completion, onshore/offshore. The agency has not updated the file since Aug 2019 and has no development wells |
| Script | `scripts/fetch-ens.mjs` → `public/data/dk/`; Denmark leaves the GEM "Rest of Europe" region while enabled |

### ✅ Colombia – Agencia Nacional de Hidrocarburos (inside the `sa` GEM region)
| | |
|---|---|
| Production | "Producción fiscalizada" workbooks on the ANH's [production statistics page](https://www.anh.gov.co/es/operaciones-y-regal%C3%ADas/sistemas-integrados-operaciones/estad%C3%ADsticas-de-producci%C3%B3n/), one for crude oil (barrels per calendar day) and one for gas (million cubic feet per day) per year since 2013. The first sheet has one row per department, municipality, operator, field and contract and one column per month (daily averages); the gas workbooks add one sheet per month with the use of the gas. Read by `scripts/xlsx.mjs`, cached in `.cache/anh` (this year's and last year's again after a week). 2026: ~735 kb/d oil, ~1 100 MMcf/d gas |
| Fields | The rows have no coordinates. GEM's Colombian units are built from the same register and named after the field and, where the ANH splits it, the municipality and/or operator ("Castilla Norte (Acacias)", "Cuerva Oeste (Perenco - Paz de Ariporo)"): `anhFields()` matches rows to units by field name and those qualifiers, most specific unit first, every row to one unit. GEM's outline and owners stay; the reported monthly production (2013 onwards), the ANH's operator and, for fields it no longer reports, "Production suspended" / "Shut down" replace GEM's annual estimate. A unit whose rows all belong to more specific units ("Castilla Oil Project" next to "Castilla (Castilla Nueva)") gets no production of its own – GEM counted those twice (Colombia went from 76 to 52 MSm³ o.e./y). Unified fields drop the word ("UNIFICADO PALOGRANDE" = Palogrande); renamed ones are in `ALIASES` (NARE UNIFICADO → Jazmín, …) |
| Not covered | ~100 small fields GEM has no unit for (~31 kb/d, largest Mateguafa, Abejas, Namero) – no location, logged and left out |
| Gas | The fiscalised volume, which includes gas re-injected or used on site (more than the gas sold) |
| Licence | ANH site terms (2014): personal, non-profit use with the ANH named as the source; commercial use needs written permission (docs/LICENSING.md) |
| Script | `scripts/anh.mjs`, called by `scripts/fetch-gem.mjs sa`; if the ANH cannot be reached Colombia keeps GEM's estimates (logged as a warning) |

### ✅ Texas – Railroad Commission of Texas (inside the `us` GEM region)
| | |
|---|---|
| Production | The **Production Data Query dump** (`PDQ_DSV.zip`, ~3.7 GB, 36 GB unzipped, CSV with `}` as separator) listed on the RRC's [data sets page](https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/), refreshed on the last Saturday of each month and served from the RRC's GoAnywhere share (`mft.rrc.texas.gov`: the script reads the share page, posts its form and downloads `/link/godrivedownload`). `OG_LEASE_CYCLE_DATA_TABLE` (~80 M rows, one per lease and month since 1993: oil, gas-well gas, condensate and casinghead gas, operator and field) is streamed through `unzip -p` and summed per field, operator and month from 2015 (~2.5 min). Only the sum is cached (`.cache/rrc/pdq-<dump date>.json.gz`, ~17 MB); the zip is deleted. Nov 2026 dump: ~5.7 Mb/d oil and condensate, ~38 bcf/d gas statewide |
| Cut-off | The RRC calls a month substantially complete after about six months; months whose statewide o.e. is under 90 % of the median of the six before are left out (Nov 2026 dump → to Aug 2026) |
| Fields | GEM's 415 Texas units are RRC fields split by operator ("Briscoe Ranch (Eagleford) - Javelin Energy Partners Mgmt Oil and Gas Asset") plus three play-wide projects. `rrcFields()` matches field names (punctuation, spaces and N/S/E/W spelled out ignored) and operator names (legal forms and words such as Energy, Operating, Resources dropped); each field-operator pair goes to one unit, an exact operator match before a prefix. **Spraberry Trend** and **Barnett Shale** (Newark East) get every operator's leases in their field – their operator units are shown as parts of them (`scripts/basins.mjs`) and not counted twice; **Eagleford** gets the leases in Eagle Ford fields no operator unit covers. GEM's outlines and owners stay; the reported monthly production, the RRC's operator and, for units without production, "Production suspended" / "Shut down" replace GEM's estimate. The Wolfcamp and Bone Spring projects span Texas and New Mexico: their Texas and New Mexico operator units are their parts, and since every part has reported production the project is their sum (`rollUpParts` in `fetch-gem.mjs`) instead of GEM's estimate |
| Not covered | Leases in fields and of operators GEM has no unit for: ~550 kb/d oil and condensate and ~48 bcm/y gas (Nov 2026) – no location, logged and left out |
| Licence | Public information (Texas Public Information Act); the data sets are free, the RRC disclaims warranties and they are not an official record. Credit: Railroad Commission of Texas |
| Script | `scripts/rrc.mjs`, called by `scripts/fetch-gem.mjs us`; needs `unzip` on the PATH. The RRC's file server refuses GitHub's runners (Dec 2026), so the data refresh uses the newest summed dump in `.cache/rrc` – `node scripts/r2.mjs pull` puts it there from `inputs/rrc/pdq-<date>.json.gz` in the data bucket; upload the file a build that reaches the RRC leaves in `.cache/rrc` (17 MB) to refresh Texas. With neither, Texas keeps GEM's estimates (logged as a warning) |

### ✅ North Dakota and New Mexico – state regulators (inside the `us` GEM region)
| | |
|---|---|
| North Dakota | The DMR Oil and Gas Division's **Monthly Production Report**, one Excel workbook per month ([index](https://www.dmr.nd.gov/oilgas/mprindex.asp), `mpr/YYYY_MM.xlsx`, ~3 MB, about two months behind), sheet `Oil`: per well its operator, field, pool, oil (bbl), gas as produced (mcf) and latitude/longitude. The `SkimmedCrudeRecovery` sheet (oil skimmed at disposal sites) is left out. The newest 14 workbooks are read; each is parsed once and cached (`.cache/ndic/`), the three newest again after a week. Oct 2026: ~1.02 Mb/d oil, ~35 bcm/y gas |
| New Mexico | The OCD's production per well (ONGARD) as **GO-TECH** (Petroleum Recovery Research Center, New Mexico Tech) publishes it: one zipped CSV per county and year ([county search](https://octane.nmt.edu/gotech/Petroleum_Data/county.aspx), `county/<County><Year>.zip`), updated monthly – operator (OGRID name), township/range/section/unit, pool ("PURPLE SAGE;WOLFCAMP (GAS)"), oil, gas and water per month. The OCD's own bulk files are on an FTP server (port 21), which the build cannot reach. This year and last year for the 11 producing counties (~10 MB), cached a week (`.cache/gotech/`). Carbon dioxide pools (Bravo Dome) are left out. Wells are placed from their township, range, section and unit letter with township centres from the OCD's well coordinates (`scripts/data/nm-townships.json`, made once by `scripts/nm-townships.mjs` from GO-TECH's All Wells table; median error 0.1 km). Oct 2026: ~2.3 Mb/d oil and condensate, ~126 bcm/y gas |
| Cut-off | Months whose statewide boe is under 90 % of the median of the six before are left out (late reports) |
| Fields | GEM's units there are a field (North Dakota) or a pool's formation (New Mexico: "Bone Spring", "Wolfcamp, South") split by operator. `wellFields()` (`scripts/statewells.mjs`) sums the wells per field and operator; each pair goes to the unit of that field whose operator matches – the operator in the unit's name first, then GEM's current operator, exact before prefix. A unit whose field the state reports but whose operator reports nothing there gets **no production** (operators change: Grayson Mill's wells are Devon's now – keeping GEM's estimate would count them twice); a unit whose field the state does not know keeps GEM's estimate. The wells no unit takes become **points of their own** per North Dakota field or New Mexico pool ("Sorkness", "Purple Sage; Wolfcamp (Gas) (other operators)") at the production-weighted middle of their wells, with their operators as stand-in owners, when they produce at least 100 boe/d. Oct 2026: ND 621 kb/d in 147 units, 398 kb/d in 288 fields added; NM 2035 kb/d in 167 units, 270 kb/d in 305 pools added |
| Not covered | Fields and pools under 100 boe/d: ~5 kb/d (ND) and ~9 kb/d (NM) – logged and left out |
| Licence | North Dakota: public information of the State of North Dakota, free, no warranty ([disclaimer](https://www.dmr.nd.gov/oilgas/disclaimer.asp)). New Mexico: public records of the Oil Conservation Division; GO-TECH states no licence. Both named as sources |
| Script | `scripts/ndic.mjs`, `scripts/gotech.mjs` and `scripts/statewells.mjs`, called by `scripts/fetch-gem.mjs us`. If a state cannot be read its units keep GEM's estimates (logged as a warning) |

### ✅ British Columbia – BC Energy Regulator (inside the `ca` GEM region)
| | |
|---|---|
| Production | [`prod_csv.zip`](https://iris.bcogc.ca/download/prod_csv.zip) (124 MB) from the BCER's [Data Centre](https://www.bc-er.ca/data-reports/data-centre/): `zone_prd_*.csv`, one row per well completion event and month since 1954 – gas (e3m3), oil, condensate and water (m3), with the field area code. Read from 2016 (`zone_prd_2016_to_2024.csv`, `zone_prd_2025_to_present.csv`), cut where a month falls under 80 % of the median of the six before. Dec 2026: ~86 bcm/y raw gas, ~49 kb/d oil and condensate, to Oct 2026 |
| Fields | GEM has **no units in British Columbia**. Each BCER field area with production since 2016 becomes a field (169, 94 producing): name from `area.csv`, outline from the BCER's field boundaries on DataBC (`OGC Oil and Gas Fields` and, for Heritage/Northern Montney, Deep Basin, Horn River and Liard, `OGC Oil and Gas Regional Fields`, MapServer layers 75 and 53 on `maps.gov.bc.ca`; one code can have several polygons). An area without an outline sits at the median of its producing wells (`wells.csv`, NAD83 lat/long as packed degrees-minutes-seconds) |
| Operators | `wells.csv` gives each well's operator id, `clients.csv` its name. The field's operator is the one with the most production over the last 12 months; the BCER publishes no equity, so the operators' shares of that production stand in for owners (company totals are operated, not equity, production in BC). Gas storage withdrawals (Aitken Creek Gas Storage) are left out |
| Licence | BC Energy Regulator Open Data Licence (based on the Open Government Licence – British Columbia 2.0): commercial use allowed with the attribution "Contains information licensed under the BC Energy Regulator Open Data Licence". The DataBC outlines are under the Open Government Licence – BC |
| Script | `scripts/bcer.mjs`, called by `scripts/fetch-gem.mjs ca`; downloads cached in `.cache/bcer` for a week (outlines 30 days). If the BCER cannot be reached BC has no fields (logged as a warning) |

### ✅ Trinidad and Tobago – Ministry of Energy and Energy Industries (inside the `sa` GEM region)
| | |
|---|---|
| Production | The MEEI's [Consolidated Monthly Bulletins](https://www.energy.gov.tt/category/publications/energy-industry-bulletins/): one Excel workbook per year, republished as months are added (Dec 2026: Jan–Dec 2025 and Jan–Jun 2026). Table **1A** crude oil and condensate in bbl/d per month and company (Shell by area, Heritage – "HPCL" – by offshore and land areas), table **3A** natural gas in MMscf/d per company and month. The two newest years are read; each year's newest workbook wins. Dec 2026: ~54 kb/d oil and condensate, ~2.4 bcf/d (~25 bcm/y) gas |
| Fields | The bulletins report companies, not fields. `scripts/meei.mjs` (`COMPANIES`) links each company to the GEM units it operates (bp, Shell incl. BG, EOG, Perenco incl. the former Woodside/BHP areas, Touchstone incl. Shell's former Central Block, Proman/DeNovo; Heritage's offshore production → the Soldado fields) and spreads its volume over them in proportion to GEM's estimates – a unit without one counts as the operator's average field. **The country's and each operator's production are the reported ones; the split between an operator's fields is an approximation** (said in every field note). The bulletins cover the whole country, so GEM units no reporting company operates get no production. Heritage's onshore areas and the small onshore operators have no GEM unit (~18 kb/d oil, logged and left out) |
| Licence | MEEI Terms of Use: the statistics may be reproduced for all purposes, commercial included, with the source acknowledged; graphics may not be copied |
| Script | `scripts/meei.mjs`, called by `scripts/fetch-gem.mjs sa`; workbooks cached in `.cache/meei`. The site serves GitHub's runners a page without the bulletins' links (Dec 2026), so the tables read last are kept in `.cache/meei/production.json` and committed in `scripts/data/meei/production.json` (`node scripts/meei.mjs --snapshot` after a new bulletin); without them T&T keeps GEM's estimates (logged as a warning) |

### ✅ Angola – EITI (inside the `af` GEM region)
| | |
|---|---|
| Production | The [EITI database](https://eiti-database.eiti.org/) (table `view_project_production`, Datasette JSON, no key): crude oil and gas per licence block as Angola's EITI reports disclose them – Bloco 0, 14, 14 K, 15, 15/06, 17, 18, 31, 32, 2/05, 3/05, 4/05 and the onshore FS/FST/Cabinda Sul. Annual and late: the newest year is 2022 (Dec 2026). Gas is in Sm³ o.e. (1 Sm³ o.e. = 1000 Sm³), gross of re-injection; the Angola LNG row is left out (its gas comes from the blocks) |
| How it is used | For the split, not the level: Angola's crude oil today (EIA `crudeKbd`, `public/data/countries.json`) is spread over the blocks in the EITI year's proportions, and the EIA's dry gas likewise (Dec 2026: oil ×0.91, gas ×0.27 against 2022). Without countries.json the EITI year's volumes are used as they are. Each block's share goes to the producing GEM fields inside it, in proportion to GEM's estimates (a field without one counts as the block's average field); GEM's "Block N" project units (and Greater Plutonio for Block 18) get nothing when fields of theirs produce, so the blocks are no longer counted twice. A field's block: its name, `ALIASES`, else the same owners as a block project. **Block totals follow the EITI; the split inside a block is an approximation** (said in every field note). Units outside the EITI's blocks (Block 17/06, started after 2022) keep GEM's estimates |
| Licence | EITI Open Data Policy: data released under an open licence, preferably CC BY 4.0; the EITI is named as source |
| Script | `scripts/eiti.mjs`, called by `scripts/fetch-gem.mjs af`; rows cached in `.cache/eiti`. The database answers 403 to GitHub's runners (Dec 2026), so a snapshot of the rows is committed in `scripts/data/eiti/angola.json` and used when neither the database nor the cache can be read; refresh it with `node scripts/eiti.mjs --snapshot` when the EITI publishes a new year. Without any of them Angola keeps GEM's estimates (logged as a warning). Other EITI countries were checked (Dec 2026): Nigeria (2021, per company/OML, no gas) and older or coarser data elsewhere – not used, GEM's estimates there are newer. Iraq: below |

### ✅ Iraq – EITI (inside the `me` GEM region)
| | |
|---|---|
| Production | The same EITI table: crude oil in barrels a year per field of the federal government, 2018–2020 for all of them and 2021 for the fields of the licensing rounds. Kurdistan's fields are not in it. The gas (75 bcm a year) is several times what Iraq produces and is not used |
| How it is used | Each field gets the oil of the latest year it is reported for, unscaled, instead of GEM's estimate however new (`FIELDS` in `scripts/eiti.mjs`: name in the reports → field). GEM's came to 5.23 million b/d against the EIA's 4.39, with West Qurna 2 at 969,000 b/d (400,000 reported) and Zubair at 321 (471,000 reported); now 4.73 – the reports are from other years than the total. GEM's estimate stays for Kurdistan, for a field reported below 1000 b/d in its latest year, and where another source gives about the same (`KEPT_ESTIMATES`: Ratawi, Faihaa, Nahr Bin Umar). Every field's note says which figure it is and which estimate it replaces |
| Limits | 2020 was a year of OPEC+ cuts, felt most in the national companies' fields: Luhais (14,000 b/d) and Tuba (7,000) produced several times that in 2018 |
| Licence, script | As for Angola; snapshot `scripts/data/eiti/iraq.json` (`node scripts/eiti.mjs --snapshot Iraq`). Another country reported per field starts with its own list in `FIELDS` |

### ✅ Mexico – Secretaría de Energía (inside the `mx` GEM region)
| | |
|---|---|
| Production | Dataset [*Volumen de producción nacional de hidrocarburos*](https://www.datos.gob.mx/dataset/produccion_hidrocarburos_2026) (SENER, Dirección General de Monitoreo de la Producción y Balance): one CSV per month since January 2026, one row per well – contract or assignment (`denominacion`), field, well, month, oil, condensate and water (barrels) and associated and non-associated gas (million ft³) for the month. A month published again replaces the earlier file's rows. SENER took over the CNH's production database when the CNH was dissolved (2025); the years before 2026 are not on datos.gob.mx. Dec 2026: ~1.74 Mb/d oil and condensate, ~51 bcm/y gas, Jan–Oct 2026 |
| Fields | `scripts/sener.mjs` matches the field names to GEM's Mexican units (accents, case and spaces ignored; `ALIASES` for the few GEM spells otherwise, e.g. Ébano → Ébano Chapacao): 359 of 547 units, ~99 % of the oil. SENER covers every producing well, so a GEM unit it has no field for gets **no** production (its GEM estimate would count production SENER reports under a neighbouring field twice). New fields without a GEM unit (Sejkan, Popte, Puk, Iklum … ~7 kb/d) are logged and left out. Assignments (`Asignación`) are Pemex's; the contracts name no operator, so GEM's operator and owners stay. While fewer than 12 months are published the annual figures are the published months scaled to a year (noted per field) |
| **Manual upload** | The CSVs are served from `repodatos.atdt.gob.mx`, which often refuses data-centre addresses ("Access Denied"). Download every CSV on the dataset page in a browser and upload it unchanged to the data bucket under **`inputs/mx/`**; the refresh workflow's `r2.mjs pull` puts them in `.cache/mx/`. The script still tries the download first and logs the files it could not fetch. A new month appears as a new CSV on the same page – upload it too |
| Licence | Creative Commons Attribution 4.0 (datos.gob.mx), SENER named as the source |
| Script | `scripts/sener.mjs`, called by `scripts/fetch-gem.mjs mx`; without any CSV Mexico keeps GEM's estimates (logged as a warning) |

### 🟡 Netherlands – NLOG (TNO)
Production per field/well/facility is behind NLOG's datacenter app (`/nlog-mapviewer-api/rest/…`); that API is not
documented for public reuse, so it is not used, and NLOG notes (Dec 2026) that production per licence is unavailable
during a database migration. What is open: the GDN geoserver (`www.gdngeoservices.nl/geoserver/nlog/ows`, WFS/WMS,
also as shapefile/KML/GML/GeoPackage) with 567 fields (`gdw_ng_field_utm`: status, operator, production start,
discovery well and year), licences, boreholes and trajectories – enough to replace GEM's Dutch fields, but without
production. NLOG's `release_annual_report.zip` has monthly production per well and field, but only 2003–2016
(released after the confidentiality period).

### ✅ USA – Gulf of America federal offshore – BOEM / BSEE
| | |
|---|---|
| Production | OGOR-A (www.data.boem.gov/Main/OGOR-A.aspx): **monthly per well completion since 1947** – oil (bbl), gas (mcf), water, lease, field code, operator. One zip per period; the current year's file is fetched even before the page links it. 2025: 1.95 million bbl/d oil, 2.1 bcf/d gas (matches EIA) |
| Fields | Field & Reserves appendix A (field ↔ area/block ↔ lease, 1 486 fields), appendix C (278 field names, e.g. MARS-URSA = MC807). Outlines = the field's lease blocks from `Mapping/Files/Blocks.gdb.zip`, merged into one polygon |
| Facilities | `Platforms.gdb.zip` (7 317 structures with install/removal dates), `platstru` (type: TLP, spar, semi, FPSO, fixed, caisson, well protector) and `platloc` (names such as "A (Mars)") |
| Pipelines | `Pipelines.gdb.zip` (15 589 segments; product, size, status, operator). Service lines (gas lift, umbilicals, chemicals, water) and removed segments are left out → ~11 500 |
| Wells | BSEE borehole register `Well/Files/5010delimit.zip` (~55 000 boreholes since 1947, updated weekly). Boreholes are grouped per well (first 10 digits of the API number; sidetracks counted) → ~37 500 wells at the original surface location; cancelled and permitted-but-not-drilled ones are left out. Type (development / exploration / relief), status (P&A, TA, completed, drilling), spud and TD dates, deepest MD, water depth, bottom lease, operator (company register) and field (bottom field code) |
| Companies | Current lease owners (`lseown`, normalised per lease – ownership is recorded per aliquot) + company register, weighted by what each lease of a field produced in the last two years |
| Files | Esri File Geodatabases are read by `scripts/filegdb.mjs` (no GDAL). Coordinates are NAD27 as published |
| Overlap | The `gom` entry in `scripts/sources.mjs` has an `area` (US, Gulf bbox, offshore): GEM "federal offshore" units, OOGPs and OGIM platforms there are left to this region; GEM keeps onshore and state waters |
| Licence | Public domain (US federal government) |
| Script | `scripts/fetch-boem.mjs` → `public/data/gom/` |

### ✅ Canada – Newfoundland & Labrador offshore – C-NLOER
| | |
|---|---|
| Production | Statistics page <https://www.cnloer.ca/information/statistics/>: one PDF per field and year since 2002 (Hibernia, Terra Nova, White Rose, North Amethyst, Hebron) with **monthly** oil (m³), gas (10³ m³) and water per reservoir, plus "Monthly Production Totals". Text via poppler's `pdftotext -layout` (`scripts/cnloer-pdf.mjs`, three table layouts); every month is checked against the regulator's totals (298/298 match). North Amethyst 2010 is a dead link → filled as total minus the other fields. Pre-2002 Hibernia (from Nov 1997) is not published as tables |
| Gas | Produced gas is almost all re-injected (no gas export), so oil equivalents count **oil only**; gas is still shown per field |
| Fields | Production licence shapefile (14 PLs) grouped by `ComDisArea` → 5 field outlines; licensees + shares of each field's largest licence; operator = licence representative; first oil from the installations shapefile |
| Discoveries | Significant discovery licences (61) grouped by discovery well → 29 discoveries (Bay du Nord, Ben Nevis, Mizzen …) |
| Facilities / wells / licences | Installations (Hibernia, Hebron, Terra Nova FPSO, SeaRose FPSO); development, exploration, delineation and dual-classified wells (563; recent wells without a shape use the decimal position in the attributes); production + exploration licences |
| Files | Shapefiles from the regulator's ArcGIS Hub (home-cnlopb.hub.arcgis.com), downloaded from ArcGIS Online by item id (`SHAPES` in the script). NAD83 ≈ WGS84 |
| Overlap | The `nfl` entry in `scripts/sources.mjs` has an `area` (Canada, NL offshore bbox, `province: 'Newfoundland'`): GEM units whose province names Newfoundland, and OOGPs/OGIM platforms in the box, are left to this region |
| Licence | Public information; no licence stated ("for illustrative and reference purposes only") – see docs/LICENSING.md |
| Script | `scripts/fetch-cnloer.mjs` → `public/data/nfl/`; needs `pdftotext` (the refresh workflow installs poppler-utils) |

### ✅ Canada – Alberta oil sands – Alberta Energy Regulator (inside the `ca` GEM region)
| | |
|---|---|
| Production | Two statistical reports, Excel 97 workbooks read by `scripts/xls.mjs` (no dependency): **ST39** *Alberta Mineable Oil Sands Plant Statistics* – a monthly balance per plant; the crude bitumen produced by the eight plants that mine oil sands (Horizon, Muskeg River, Jackpine, Fort Hills, Kearl, Suncor Base, Syncrude Mildred Lake and Aurora, ~1.8 Mb/d). **ST53** *Alberta In Situ Oil Sands Production Summary* – bitumen m³/day per scheme and month, by AER approval number (~2.0 Mb/d). The current workbook and last year's give the last 12 months; links are read from the report pages and cached in `.cache/aer` for a week |
| Fields | The mines are not in GEM (two placeholder units without production are replaced): they are added as points at the plant site with owners from the companies' reports (`MINES` in `scripts/aer.mjs`; an unknown plant in ST39 is logged). GEM names its in-situ units after the approval ("8623FFFFF/Athabasca Oil Asset"): the unit with the largest GEM estimate per approval gets the reported production, the scheme's name and today's operator; ~50 small schemes (~150 kb/d, largest Narrows Lake) have no GEM unit: they are placed from Petrinex (next section) |
| Not covered | Conventional oil and gas: Petrinex (next section) |
| Licence | AER copyright – non-commercial use with the AER named as the source; commercial use needs permission (docs/LICENSING.md) |
| Script | `scripts/aer.mjs`, called by `scripts/fetch-gem.mjs ca`; if the AER cannot be reached Canada keeps GEM's estimates (logged as a warning) |

### ✅ Canada – Alberta and Saskatchewan – Petrinex (inside the `ca` GEM region)
| | |
|---|---|
| Production | Petrinex public data, *Conventional Volumetric Data*: one zipped CSV per province and month (`https://www.petrinex.gov.ab.ca/publicdata/API/Files/{AB,SK}/Vol/{YYYY-MM}/CSV`, ~8 MB Alberta, ~3 MB Saskatchewan; no key). Every facility's monthly activities; the production (`PROD`) of oil, condensate, water (m³) and gas (10³ m³) at the **batteries** (type BT) is read – receipts, deliveries and plants would count it again. The battery's legal location (LSD-section-township-range-meridian) gives its position (`dlsPoint`: Dominion Land Survey arithmetic, good to a kilometre or two). The 12 months up to two months back are read (later months are still being filed); parsed months are cached in `.cache/petrinex` (~50 MB), the three newest refreshed weekly. Dec 2026: Alberta ~0.62 Mb/d oil and condensate and ~139 bcm/y raw gas outside the oil sands, Saskatchewan ~0.43 Mb/d and ~3 bcm/y |
| Fields | GEM's Alberta and Saskatchewan units are the AER's and the province's field outlines: each battery goes to the outline it lies in (the smallest when outlines nest), else to the nearest outline or GEM point within 10 km. Every GEM unit there then has Petrinex's production instead of GEM's estimate – none when no battery reports to it. Batteries farther than 10 km from any GEM field are left out (~1 400 batteries, ~55 kb/d, ~2 bcm/y, logged). Owners stay GEM's; the batteries' operators are listed in the field note |
| Oil sands | Alberta's oil sands batteries (in-situ, thermal and primary bitumen) are left to the AER's ST53 (previous section), except for its schemes without a GEM unit: an operator the AER reports on no GEM unit gets its batteries as schemes of their own (grouped within 15 km, named after the largest battery, Petrinex's volumes); the other schemes of an operator that has GEM units get the AER's volumes, placed at the middle of the operator's batteries in the scheme's oil sands area (Narrows Lake, ~60 kb/d, is processed at Christina Lake). Dec 2026: 59 schemes, ~170 kb/d |
| Licence | Petrinex Terms of Use: Government of Alberta Crown copyright – "may be used, reproduced, stored or transmitted for non-commercial purposes", Crown copyright acknowledged; commercial use needs the Government of Alberta's consent (docs/LICENSING.md) |
| Script | `scripts/petrinex.mjs`, called by `scripts/fetch-gem.mjs ca`. If Petrinex cannot be read (and a month is not cached), Alberta and Saskatchewan keep GEM's estimates (logged as a warning) |

### ✅ Brazil – ANP (Agência Nacional do Petróleo, Gás Natural e Biocombustíveis)
| | |
|---|---|
| Production | *Produção de petróleo e gás natural por poço* – **monthly per well since 1941**, one CSV per period for offshore (`pm/producao-mar-*.csv`) and onshore (`pt/…/producao-terra-*-trim.csv`), ~130 files linked from <https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/fase-de-desenvolvimento-e-producao>. Oil, condensate (m³), associated + non-associated gas ("Mm³" = thousand m³), water, injection; field, basin, state and production unit (FPSO) per row |
| Fields | `informacoes-sobre-campos/extracao-campo.csv` (register: operator, contract, round, status, start), `extracao-vertices.csv` (outline vertices, D:M:S), `extracao-campo-concessionarios.csv` (**licensees with shares** and operator flag) |
| Wells | `arquivos-acervo-de-dados-tecnicos/tabela-pocos.csv` (12 MB, `;`-separated): **all ~30 500 wells**, onshore and offshore, SIRGAS 2000 base coordinates – category (development, wildcat, appraisal, injection …), status (producing, injecting, shut in, P&A …), result (commercial producer, dry with shows …) → content, spud/completion, operator, field, block, basin, measured depth, water depth, formation at TD, rig, pre-salt flag |
| Not available | Platform/FPSO positions (units are placed on the field they produce most from, flagged as approximate), reserves per field |
| Quirks handled | Some files are Latin-1, some quote every whole line; overlapping periods are read once; renamed/unitised fields (Lula → Tupi, Baleia Azul/Franca → Jubarte) and "_ECO" surplus contracts (Búzios, Sépia, Itapu) are folded into the base field with licensee shares weighted by output |
| Licence | ANP open data (attribution) |
| Script | `scripts/fetch-anp.mjs` → `public/data/br/` (pipelines from GEM). Brazil is removed from the GEM `sa` region automatically while the source is enabled |
| Update | Monthly, ~2-month lag. Files for the current and previous year are re-downloaded on every build |

### ✅ Plants, terminals, platforms and gas flaring – OGIM v3.1 (supplementary layers)
| | |
|---|---|
| Data | [OGIM v3.1](https://zenodo.org/records/24505991) (EDF / MethaneSAT, 2026-11, CC BY 4.0), a 3.8 GB GeoPackage. `scripts/remote-sqlite.mjs` reads only the needed tables with HTTP range requests (~20 MB, cached in `.cache/ogim/<record>/`); the newest version is resolved through the concept record 7466757 |
| Layer `ogim` | Refineries (692), LNG terminals, gas processing plants (gathering *systems* left out), petroleum terminals, compressor stations (transmission, active only; shown from zoom 5) and offshore platforms → `extra/ogim/<region>.geojson`, merged into *Platforms & plants*. Duplicates within OGIM (same name < 5 km) and facilities a national snapshot already has are skipped; a named OGIM platform within 1 km of an unnamed OOGPs satellite detection replaces it (`supersedes`) – 1 500 platforms gained a name |
| Corrections | Known errors in OGIM's plants are put right when the tiles are built, and said in the fact box: closed, in use, wrong place, country or kind in `scripts/facilityFixes.mjs`; the whole capacity of LNG plants that OGIM gives with one train in `scripts/lngCapacity.mjs`, a source per plant. Plants that OGIM lacks (Qatargas 3 and 4) are added from `scripts/addedPlants.mjs`, and say so |
| Layer `flaring` | `Natural_Gas_Flaring_Detections`: VIIRS Nightfire flare sites with **annual flared gas 2012–2025** (sum 2025: 166 bcm, cf. World Bank GGFR 167 bcm). Sites with < 0.5 million m³ in each of the last three years are dropped (10 700 of 27 000 kept) → `extra/flaring/<region>.geojson`, its own map layer *Gas flaring* |
| Script | `scripts/fetch-ogim.mjs facilities|flaring` (registry ids `ogim`, `flaring`) |

### ✅ Greenhouse-gas emissions – Climate TRACE (supplementary layer)
| | |
|---|---|
| Data | [Climate TRACE](https://climatetrace.org/) API v7 (`https://api.climatetrace.org/v7/sources?subsectors=…&year=…&gas=…`, no key), CC BY 4.0. Subsectors `oil-and-gas-refining` (one source per refinery, ~730), `oil-and-gas-production` and `oil-and-gas-transport` (one source per country × basin × resource type, ~730 each – modelled basin totals placed at the basin centre, not single fields; Climate TRACE rates their confidence *low*) |
| Layer `emissions` | CO₂e (100-year GWP) per year from 2021 to the last full year, plus methane for that year. Production + transport of a basin are merged into one point; sources under 10 kt in every year are dropped (1 220 kept: 695 refineries, 525 basins; 5.2 Gt CO₂e in 2025) → `extra/emissions/<region>.geojson`, map layer *Greenhouse-gas emissions*. Activity, capacity and emission factors of production and transport are marked "license restricted" in the API and not used; those of refineries are not marked |
| Crude processed | Each refinery's `activity` (barrels a year) and `capacity`, read only when their unit is barrels: a figure that becomes restricted has no unit and is left out. Mostly the country's utilisation × the refinery's capacity, so an estimate, and shown as one. The two lists share no id: `scripts/refineryRuns.mjs` pairs them with OGIM's refineries by distance, name and capacity, with a list by hand; 419 have a pair, unclear ones get nothing |
| Names | `Norway_Northern North Sea_Conventional shelf`, but in the USA `Williston Light Oil ND (Bakken)`: `basinName` reads both, and shows a name it cannot read as it is |
| Script | `scripts/fetch-climatetrace.mjs` (registry id `emissions`) |

### ✅ Pipelines at plants and terminals (derived)
Refineries, terminals, gas plants and LNG plants list the pipelines in use whose line ends within 2 km (`scripts/plantPipelines.mjs`,
when the tiles are built): oil lines at refineries and terminals, gas lines at gas and LNG plants, each at the nearest one only. About
920 places. It follows from the map, not from a register, and the fact box says so.

### ✅ CO₂ per site – EU emissions trading register, UK inventory (supplementary layer)
| | |
|---|---|
| Norway, Denmark, Netherlands | [EU emissions trading register](https://climate.ec.europa.eu/areas-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en), the yearly workbook of verified emissions, CC BY 4.0: tonnes a year per installation since 2008, no positions. Norway and Denmark report per field or group of fields, the Netherlands per platform. The edition of April/May lacks some sites (all of Denmark in 2026) until the next one |
| UK | [National Atmospheric Emissions Inventory](https://naei.energysecurity.gov.uk/data/maps/emissions-point-sources), point sources, OGL v3: a workbook of 108 MB, read once per edition and kept in `.cache/naei/`. Carbon × 44/12, position on the British grid, 2005 to two years back |
| Modelled years | The UK marks each figure *O* (from the operator's report) or *M* (wholly or partly modelled). For 2023 and 2024 nearly all refineries and LNG plants are *M*: those years are marked, and a site whose latest year is *M* is drawn and listed as an estimate. The UK ETS registry has verified figures for them and is not used yet |
| By hand | `scripts/siteEmissionsList.mjs`: about 220 sites with their number in the source and their field, platforms or plant. A site with a figure since 2022 that looks like oil or gas and is not on the list is named in the refresh's report: add it, or put its number under `IGNORE` |
| In place of | Climate TRACE's basins in these countries and each refinery with a figure here (`mergeEmissions` in `shared/siteEmissionsCore.ts`), as soon as the country has sites. Old links to those refineries open the site |
| Check | The offshore sum of each country against OSPAR for the same year; more than 15 % apart is reported (not for the Netherlands, whose small platforms are below the register's limit). 2024: UK 9.2 against 9.0 Mt, Norway 8.8 against 9.3, Denmark 1.09 against 1.07 |
| Script | `scripts/fetch-site-emissions.mjs` (registry id `site-emissions`) → `extra/site-emissions/<region>.geojson` |

### ✅ CO₂ storage – Sodir, NSTA, NLOG, Danish Energy Agency, London Register (supplementary layer)
| | |
|---|---|
| Norway | Sodir [DataService](https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer) layer 3300 (storage licences; needs `outFields=*`) and table 9001 (tonnes injected per well and month), NLOD 2.0. Northern Lights is the only licence with figures; checked December 2026: they add up to 252,304 t, as Sodir's own running total |
| UK | NSTA `UKCS_current_carbon_storage_licences_(WGS84)` and `UKCS_current_carbon_storage_site_(WGS84)`, OGL v3: 24 licences and the 4 sites in them with a storage permit |
| Netherlands | NLOG licence service (WFS layer `nlog:gdw_ng_licence_utm`, product `CO2`), no licence stated. Permits (`STR`) and exploration licences (`EXP`, one record per area); no operator |
| Denmark | A zipped shapefile per licence on the agency's [CO₂ storage page](https://ens.dk/en/supply-and-consumption/licenses-exploration-and-storage-co2-including-environmental-consultation), found by the link's text; ED50 or ETRS89 by its `.prj`. No licence stated. Column names differ from file to file |
| Rest of the world | [London Register of Subsurface CO₂ Storage](https://zenodo.org/records/15147435) (Imperial College London), a SQLite file on Zenodo, CC BY 4.0, one edition a year; the build takes the newest (it needs a User-Agent, else 403). Yearly tonnes from the view `v_headline_series`, what each measures from `raw_observation.metric_basis`. `method = cumulative_distributed` is a published total spread evenly over its years. The same figure three years or more in a row is a capacity or a yearly size, not a measurement (Al Reyadah, ‘Uthmaniyah, Karamay, Yanchang …): shown faintly, as "a year", without a total. The reasons are in the register's `metric_basis_notes`: read them when a project is added. Edition of October 2026: 70 projects, of which 42 are shown |
| Which projects | `scripts/storageProjects.mjs`: shown when the CO₂ goes into an oil or gas field or comes from producing or processing oil and gas, with a figure from 2022 or later. The others are listed with the reason. The register has no positions: they come from the EPA's greenhouse gas reporting programme ([data summary spreadsheets](https://www.epa.gov/ghgreporting/data-sets)), the linked field or plant, or the page named in the list. Reported by the build: a project on neither list, one that has left the register, and a latest figure more than four years old |
| By hand | `scripts/storageSites.mjs`, each line with an official source: Sleipner and Snøhvit (store under their field's own permission, so no area), Greensand, the name Porthos, holders of the Danish offshore licences |
| Stages | *Storing* only from monthly figures or the hand-kept list, *Permitted* with a storage permit, else *Exploring*. The register's projects are *Storing* or *Oil recovery*, by its `storage_type`. Look at now and then: Greensand (inaugurated September 2026) and Porthos become *Storing* once an official source says that injection has started |
| Failures | Each country, and the register, is read on its own. One that fails, or loses more than 30 % of its areas, keeps those last published and is listed under `problems` in the manifest and in the build's failure report |
| Script | `scripts/fetch-storage.mjs` (registry id `storage`) → `extra/storage/<region>.geojson` |
| Not used | The register's three Norwegian projects (Sodir's own data is used). EPA (USA) as a source of tonnes: its list stops at 2023, and the register includes it. Areas only applied for, and capacity estimates |

### ✅ Photos – Wikimedia Commons (runtime)
Searched from the browser when a field/facility is opened (`src/lib/images.ts`). Many NCS photos are
from Norsk Oljemuseum (CC0) and Equinor/Statoil. Licence and author are shown per image.
Wikidata property **P11666** (Sodir field ID) links ~127 fields to Wikidata items (26 with an image) –
can be used for curated images later.

---

## 2. Global infrastructure

### ✅ OGIM – Oil and Gas Infrastructure Mapping database (EDF / MethaneSAT) – in use as layer sources, see section 1
* Zenodo: <https://zenodo.org/records/13259749> (v2.5.1, 2024). **Newer versions exist:** v2.7 (2025-03),
  v3.0 (2026-09) and **v3.1 (2026-11-24, `OGIM_v3.1.gpkg`, 3.8 GB)** – use the latest.
* Licence **CC BY 4.0**. Paper: Omara et al., ESSD 15, 3761 (2023), doi:10.5194/essd-15-3761-2023.
* ~6.7 M features worldwide (v2.5.1). Categories (from the v2.5.1 schema PDF): wells (4.5 M),
  offshore platforms, gathering & processing, LNG facilities, crude oil refineries, petroleum
  terminals, compressor stations, tank batteries, injection & disposal, pipelines (1.2 M km),
  **oil & gas fields, basins and licence blocks (polygons)**, and natural gas **flaring detections**
  (VIIRS, gas flared per year).
* Common attributes: country, on/offshore, region, facility name/ID, status (`OGIM_STATUS`),
  operator (not normalised to parent company), install date, capacity/throughput for some plants.
  Every record has `SRC_REF_ID` → `Data_Catalog` (which also flags sources with production data).
* **No production time series** – OGIM is an infrastructure database. Production must come from the
  national sources below (or GEM).
* Format: one GeoPackage (EPSG:4326), no per-region/per-category files (v3.1 record 24505991
  supports HTTP range requests, so GDAL `/vsicurl/` + `-spat` can extract a region without a full
  download). Zenodo returns 403 to Node's default user agent – send a curl-like UA.
* Plan: `scripts/fetch-ogim.mjs` (or a Python/GDAL step) that downloads the GPKG once, filters
  categories (platforms, processing, LNG, refineries, fields, major pipelines; wells only as density
  tiles), and builds **vector tiles (PMTiles via tippecanoe)** – far too large for GeoJSON.
  Countries with a dedicated national source (NO, UK, …) keep the richer national data; OGIM fills
  the rest of the world.

### ✅ Global Energy Monitor (GEM) – in use for all regions without a national source
* Global Oil and Gas Extraction Tracker (GOGET – fields/units with production & reserves, owners,
  operators), Global Gas Infrastructure Tracker, Global Oil Infrastructure Tracker (pipelines),
  Global Gas Plant Tracker, LNG terminals. <https://globalenergymonitor.org>
* Licence CC BY 4.0. The official download is behind a short registration form (Excel), but the
  GeoJSON feeds behind GEM's interactive maps are public on GitHub (URLs in section 1) and are what
  `scripts/fetch-gem.mjs` uses. LNG terminals / gas plants are not in those feeds yet.
* Especially valuable for the **company/ownership dimension** world-wide (parent companies,
  ownership shares) and for **field-level production estimates** outside OECD.
* Natural next step: GEM parent-company mapping for NO/UK licensees, and replacing a GEM region
  with a national snapshot (e.g. Denmark, Netherlands, US Gulf) by removing its countries from
  `GEM_REGIONS` and adding a fetch script.

### ⚪ OpenStreetMap
* `man_made=offshore_platform` (4 k world-wide), `man_made=pipeline` + `substance=gas|oil`,
  `industrial=oil|gas|refinery`, `man_made=petroleum_well` (343 k). ODbL licence (share-alike for
  derived databases). Good for onshore plants/terminals and as a gap-filler; quality varies. Query via
  Overpass or Geofabrik extracts (public Overpass mirrors were unreachable from the build machine).

### ⚪ Wikidata (CC0)
* ~5 800 oil fields (Q211748), 380 gas fields (Q1349255), 270 refineries (Q12353044) with coordinates;
  ~240 items in the Middle East. No production. Useful for names, links and photos (via Commons).

---

## 3. Production data – upstream sources by country

Production at field (or well) level is published by regulators. Priority order for the app:

| Country / basin | Publisher | Granularity | Infrastructure GIS | Licence | Status |
|---|---|---|---|---|---|
| Norway | Sodir FactPages | monthly / field | yes (ArcGIS) | NLOD | ✅ |
| United Kingdom (UKCS) | North Sea Transition Authority – Open Data hub + PPRS (Petroleum Production Reporting System) | monthly / field | yes (ArcGIS hub: fields, wells, pipelines, platforms, licences) | OGL v3 | ✅ |
| Denmark | Danish Energy Agency (Energistyrelsen) – annual production per field (monthly as PDF only) | annual / field | yes (DEA shapefiles) | open | ✅ |
| Netherlands | NLOG (TNO / Ministry of Economic Affairs) | monthly / field & well | yes | open | 🟡 |
| Germany | LBEG (Niedersachsen) annual report | annual / field | partial | open | ⚪ |
| USA – federal offshore Gulf of America | BOEM / BSEE data centers | monthly / well completion (OGOR-A since 1947) | blocks, platforms, pipelines (File Geodatabase) | public domain | ✅ (Pacific OCS not yet) |
| USA – Texas | Railroad Commission of Texas – Production Data Query dump | monthly / lease | no (GEM's outlines) | public information | ✅ |
| USA – North Dakota | DMR Oil and Gas Division – Monthly Production Report (Excel) | monthly / well | well coordinates (GEM has points only) | public information | ✅ |
| USA – New Mexico | Oil Conservation Division (ONGARD) via GO-TECH, New Mexico Tech | monthly / well | township/range/section | public records | ✅ |
| USA – other states | Colorado ECMC, Oklahoma OCC, Pennsylvania DEP, EIA aggregates | monthly / lease/well | varies | public | ⚪ |
| Canada – British Columbia | BC Energy Regulator (production per completion, wells) + DataBC field boundaries | monthly / well completion | field areas | BCER Open Data Licence | ✅ |
| Canada – Alberta and Saskatchewan | Petrinex public data (monthly volumes per battery) in GEM's field outlines; AER ST39/ST53 for the oil sands | monthly / battery | GEM (AER field outlines) | non-commercial (Crown copyright) | ✅ |
| Canada – other | Canada Energy Regulator, Manitoba | monthly | varies | open (varies) | ⚪ |
| Brazil | ANP dados abertos (production per well, field outlines, concessionaires) | monthly / well | fields (vertices CSV), wells (shapefile) | open | ✅ |
| Australia | NOPTA / NOPIMS (offshore titles and wells; no production found), Geoscience Australia, state agencies (Queensland open data; WA publishes only the reporting form) | monthly/annual | yes | CC BY | ⚪ (nopta.gov.au and data.qld.gov.au did not answer, Dec 2026) |
| Mexico | SENER (took over the CNH's database in 2025) – production per well on datos.gob.mx, since Jan 2026 | monthly / well | no (GEM outlines) | CC BY 4.0 | ✅ (files uploaded by hand) |
| Argentina | Secretaría de Energía – Capítulo IV datasets | monthly / well | yes | open | ⚪ |
| Colombia | ANH – producción fiscalizada per field (matched to GEM units, see section 1) | monthly / field | no (GEM outlines) | non-commercial | ✅ |
| Trinidad and Tobago | MEEI Consolidated Monthly Bulletins (Excel) | monthly / company | no (GEM outlines) | statistics reproducible with acknowledgement | ✅ (spread over each operator's GEM fields) |
| Angola | EITI database – production per block (2022), scaled to the EIA's total today | annual / block | no (GEM outlines) | open data (EITI Open Data Policy) | ✅ (spread over each block's GEM fields) |
| Iraq | EITI database – oil per field (2020–2021) | annual / field | no (GEM outlines) | open data (EITI Open Data Policy) | ✅ (gas and Kurdistan: GEM) |
| Thailand | Department of Mineral Fuels open data catalogue (catalog.dmf.go.th): oil, condensate and gas per field group and block | monthly since 2004 | no | Open Data Commons | 🟡 (Thai names – needs a name table to match GEM) |
| India | DGH National Data Repository (registration, fees); PNGRB publishes only PDF tables of the gas pipeline network (operator, length, capacity, status – no geometry) | – | – | – | ⚪ |
| Middle East (SA, AE, QA, KW, IQ, IR, OM, BH, YE, SY, IL, JO, LB) | no regulator data → GEM GOGET annual estimates + OOGPs platforms | annual / field (estimate) | partial (GEM outlines, GEM pipelines, satellite platforms) | CC BY 4.0 | ✅ |
| Kazakhstan, Russia, Africa, rest of Asia, Americas | rarely published at field level → GEM-based regions (`fetch-gem.mjs`: `cis`, `af`, `asia`, `ca`, `us`, `mx`, `sa`, `au`, `eu`) | annual | partial (GEM outlines, GEM pipelines, satellite platforms) | CC BY 4.0 | ✅ |

Country-level production and consumption are shown in the Countries tab and as a world choropleth,
and oil/gas trade flows as animated arcs, from the EIA and Energy Institute datasets described above.

**Company dimension:** national regulators publish licence shares (Sodir, NSTA, DEA, BOEM lease
ownership, ANP). GEM adds parent-company mapping. Equity production in the app = field production ×
licence share (current ownership; historic ownership changes are not yet applied).

---

## 4. Basemap & tiles
* Protomaps basemap (OpenStreetMap, ODbL, full planet to zoom 15) self-hosted as one PMTiles archive in our R2 bucket, styled in
  the Paper/Ink brand colours (`src/map/basemap.ts`, `.github/workflows/basemap.yml`). Free for commercial
  use. Selected with the repository variable `BASEMAP=protomaps`; until then the app uses CARTO Positron /
  Dark Matter (non-commercial only – switch before a commercial launch, docs/DEPLOY.md step 4).
  Fallback when the basemap cannot load: Natural Earth land/water.
* Satellite: Esri World Imagery – commercial use needs an ArcGIS licence (open issue before charging).
* Planned: EMODnet Bathymetry (WMTS, free) as an optional seabed layer.
