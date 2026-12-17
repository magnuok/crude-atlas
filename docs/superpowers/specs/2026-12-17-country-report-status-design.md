# Country report and status line – design

Second round of ideas from rundtnorge.no (its full-width *Sokkel* page and the live line bottom-left).
Tanker replay is left out: the published `live/ais/tracks.json` holds no tracks today (0 tracks for 171
tankers on 17 Dec 2026), so there is nothing to play. Layer quick picks are left out: the lens chips already
are presets of layers.

## 1. Country report
A full-width page about one country's oil & gas, over the map (desktop: right of the rail; phone: full screen).
* Opened from Explore when the place is a country (*Country report ›*) and from the country chip (*Report*).
  Link: `?report=NO` (ISO2). ✕ / Esc / back closes it; *Show on map* closes it and puts the country in focus.
* Head: kicker *Country report*, the country's name, the data basis line (as Explore's).
* Three tabs, **Overview · Fields & companies · Records**.
  * **Overview**: a generated lead – "Norway produces about 4.2 Mboe/d of oil and gas from 97 producing fields in
    the data. Troll is the largest, and Equinor operates 77 % of the production." (the operator only with 20 % or
    more: operators are missing where the data is estimated) – three tiles (production, producing fields,
    peak year of oil & gas production with its TWh), production history since 1900 (oil and gas, TWh/yr, stacked area,
    from the history file), and the 8 largest fields with their share of the country (click → field).
  * **Fields & companies**: 15 largest fields (share, basin, operator), operators by share of production,
    production by basin.
  * **Records**: peak year; oldest field still producing (start year); newest field in production; most recent
    discovery; fields that came on stream in the last 5 years; fields producing / not producing.
* Numbers are the fields in the data (12 months), like Explore; the history chart is the history file
  (Energy Institute / EIA via OWID). The basis of each is named under it.

## 2. Status line
* Desktop, at the foot of the map (centred on the map area, clear of *Legend*), not while touring or on the
  timeline: what is in view and live – "103 producing fields · 4.3 Mboe/d in view · 171 tankers · AIS 2 h ago".
  A click opens Explore for the map area.
* Tankers and AIS age only while the Tankers layer is on and the AIS file is loaded.

## 3. Basin report and Mine fixes (second pass)
* The report is also about a basin: `?report=b:<id>`, *Basin report* in Explore for a basin and in the Tour's caption.
  Its countries by share take the place of the history chart (national only); the third tile is the countries.
* *Jump to* makes the basin Explore's place (framed on the map), so its report is one click away.
* A saved country in Mine opens its report.
* Fixes: a field saved before the field numbers are loaded gets its figure once they are (`fillSnaps`); a saved
  feature without a box opens through the lens it belongs to (`savedEntry`); Saved ↔ Near me replaces the history
  entry instead of adding one.
