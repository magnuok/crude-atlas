# Country emissions – design

First of three parts from the December 2026 look at open emission and CO₂ storage data. The other two (a CO₂ storage
layer, emissions per installation) get their own designs.

## Why
The atlas shows what a country produces, uses and trades, but not the emissions that follow. Its only production
emissions are Climate TRACE's modelled basins, and for Norway they are more than four times what Norway reports.

## Goals
* For every country: CO₂ from the oil and gas it burns and the gas it flares, now and through history.
* Next to it: emissions from producing oil and gas, the reported figure where there is one, else an estimate, always
  labelled as the one or the other.
* A reader who sees Norway's basins on the map learns what Norway itself reports.

## Not included
* Coal, cement, total national emissions, per person: this is an oil and gas atlas.
* CO₂ from exported oil and gas burned abroad (a possible later step; it would be our own calculation).
* A world map coloured by emissions and an emissions ranking of countries.
* Changing or hiding Climate TRACE's points on the map.

## What the user sees

**Country report** (`?report=NO`): a fourth tab, *Emissions*, for countries only.

```
Norway                                         Country report
Overview · Fields & companies · Records · Emissions

BURNING OIL AND GAS IN NORWAY, 2025
 19.8 Mt CO₂      10.8 Mt CO₂      1.4 Mt CO₂
 oil              gas              flaring
 0.1 % of the world's CO₂ from oil, gas and flaring

 [stacked areas since the first year: oil, gas, flaring]

PRODUCING OIL AND GAS, 2024
 9.6 Mt CO₂e   Reported · offshore only
               9.3 Mt CO₂ and 9.6 kt methane
 45 Mt CO₂e    Estimate, Climate TRACE
               production and transport, on land and offshore
 [reported CO₂ and methane since 2015]

 The two parts overlap: gas burned on platforms and gas flared
 count in both, so they cannot be added together.
```

* A country without a reported figure shows only the estimate, with the word *Estimate* beside the number.
* A country with no oil and gas production to speak of (estimate under 0.01 Mt) has only the first part.
* Where both exist they are for the same year, and both are shown: hiding the estimate would leave the difference from the map unexplained.

**Country page** (Energy & trade): under production and consumption, a short *Emissions* block with the same figures
for the fuel chosen there (oil, gas, or both with flaring) and the production figure, plus a link to the report's tab.

**Fact box of a Climate TRACE basin** in Norway, the UK, Denmark or the Netherlands: one line, for example "Norway
reports 9.6 Mt CO₂e for all its offshore oil and gas in 2024. Climate TRACE's estimate for the country is 45 Mt."

## Data
One new global source, `country-emissions`, writes `public/data/country-emissions.json`, rebuilt with the monthly
refresh. The app loads it only when a country, its report or such a fact box is open.

| Part | Source | Coverage | Licence |
|---|---|---|---|
| Burning oil and gas, flaring | Global Carbon Project, fossil CO₂ dataset (Zenodo 5569234, always the latest version) | about 220 countries to 2025; Russia, USA from 1860 | CC BY 4.0 |
| Production, reported | OSPAR offshore discharges and emissions, tables "Emissions to air" | Norway, UK, Denmark, Netherlands, 2015–2024, CO₂ and methane | copyright waived |
| Production, estimate | Climate TRACE API v7, `/rankings/countries`, production + transport | all countries, 2021 to the last full year | CC BY 4.0 |

Rules:
* Units are Mt CO₂ for burning and Mt CO₂e for production. Reported methane becomes CO₂e with a factor of 29.8 (100
  years), which matches the factor in Climate TRACE's own totals, so the two can be compared.
* Countries join on ISO3. International shipping and aviation belong to no country; they count in the world total, and
  the note says that a country's figure leaves them out.
* A missing value stays missing and shows as "–", never as 0.
* OSPAR also lists Germany, Ireland and Spain. They are left out: their offshore figures are tiny, and Germany produces
  mostly on land. For the Netherlands, which also produces on land, "offshore only" stands beside the number.
* The build stops, and the published file stays, when a source has changed shape: under 180 countries, a world total
  for oil or gas outside a plausible range, or one of the four countries missing from OSPAR.

Figures checked on 23 December 2026 (Mt CO₂e, 2024):

| | Reported (OSPAR) | Climate TRACE |
|---|---|---|
| Norway | 9.6 | 45.1 |
| UK | 9.6 | 15.5 |
| Denmark | 1.1 | 1.1 |
| Netherlands | 1.0 | 3.0 |

Part of the UK and Dutch gap is production on land, which OSPAR does not count. That cannot explain Norway. Climate
TRACE's 31.9 Mt CO₂ for Norwegian production and transport is as much as all CO₂ from oil, gas and flaring in the
country (32.0 Mt in 2025).

## Approaches
1. **One new file for emissions, loaded when needed (chosen).** Nothing gets slower for someone who never opens a
   country, and a source that fails cannot hold back the production figures. Costs one more entry in the source registry.
2. **Add it to `countries.json`.** One file fewer, but every visitor downloads the history, and a change at Zenodo or
   OSPAR would stop the EIA update.
3. **EIA's CO₂ series instead of the Global Carbon Project.** Already in a file the build downloads. No flaring of its
   own and a shorter history, and its Norwegian oil figure is higher (25.3 against 19.8 Mt) for reasons not established.

For Norway, norskpetroleum.no has a wider official figure (10.8 Mt CO₂e in 2025, with some plants on land). OSPAR is used
for all four countries so that they compare; the source note links to the Norwegian figure.

## Left to the builder
Component and function names, how the chart code is shared with the production chart, exact plausibility limits.
Unit tests cover the reading of each source, the methane conversion, missing values and the choice between reported
and estimate. `docs/DATA_SOURCES.md`, `docs/LICENSING.md`, `README.md` and *About the data* get the new sources.
