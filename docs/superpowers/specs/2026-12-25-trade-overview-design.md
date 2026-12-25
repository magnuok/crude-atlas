# Countries & trade: regions first, then countries (step 1)

## Intent
Zoomed out, Countries & trade draws 146 lines at its default setting. The user asked for a way to get an overview, as the
basins give it for fields, and for a view that invites exploring. It is for curious people who want to grasp who
depends on whom, more than for analysts looking up single figures.

## What was found (live app and data: oil 2024, gas 2025)
- 483 lines in the data, 146 at the default "minimum flow" of 5 Mtoe, 26 at its maximum (48 % of the trade).
- Opening a country leaves every line on the map.
- Thin pale lines; the arrowheads pile up. Oil and gas between the same two places lie exactly on top of each other.
- The panel opens with the method and a box of settings. Countries are in TWh, flows in Mt or bcm, the slider in Mtoe.
  A partner can stand twice in a country's list (crude, products).
- Between 7 regions there are 66 lines; the 12 largest carry 75 % of that trade. 27 % of all trade stays within a region.
- The source lists oil trade for some countries only: Norway, Brazil, Iran, Nigeria and others are inside a regional sum.

## Approved by the user
- **Three steps on the map.** *World*: 7 regions and the 12 largest flows between them, thick, with figures. *Region*
  (click its circle): its main flows, split by country. *Country* (click it): its own flows only.
- Trade inside a region is a figure on the region's circle.
- **"Main flows / All"** replaces the minimum-flow slider.
- The panel opens with a headline and the largest flows; the method goes to the bottom.
- A country the source does not list says what its trade is counted in, instead of looking empty.
- Flow diagram and supplier shares are step 2, with a design of their own.

## Approaches
1. Keep country lines and hide more of them by volume – rejected: a cut-off drops trade without saying so, and the largest
   26 lines still cross each other.
2. Bundle lines along sea routes – rejected: the data has no routes; drawn ones would be made up.
3. **Sum the ends up to regions, and split them again on request (chosen)** – nothing is lost, every step adds up, and it
   needs no new data: the app sums `trade.json` itself.

## Design
- **Regions**: North America, South & Central America, Europe, Russia & CIS, Middle East, Africa, Asia Pacific – the
  source's own division (Mexico in North America, Turkey and Ukraine in Europe, Egypt in Africa).
- **Lines**: one per pair and fuel; width in proportion to volume, the largest of the step always equally thick. One arrowhead
  and one figure per line, in the source's unit (Mt oil, bcm gas). Oil and gas between the same places run side by side.
- **Region step**: the region's ends are its countries, the other ends whole regions. Flows inside it are included.
- **Main flows** = the 12 largest of the step. Panel and map show the same ones, with "12 of 66 · 75 % of the trade".
- **Clicks**: a region's circle opens the region, a country's circle or area the country. Lines are hover only, as before.
- **Camera**: a step frames the lines it draws, whichever way it was opened, also on back.
- **One unit in the view**: everything that is compared is in Mtoe (million tonnes of oil equivalent), also production and
  consumption; single flows keep Mt and bcm.
- **Ships** wait until zoom 4 while flows are on, as they do for the basins.
- **Link**: `?lens=energy&trade=eu`; a country opened from a region keeps it (`?country=NOR&trade=eu`), so back leads there.

## Left to the builder (decided here)
- "All" stays within the step: in the world step all 66 lines between regions, not all 483 between countries.
- No flow for the chosen fuel (Norway, oil): the map shows the region's flows instead, and the panel says so.
- Regions are also a list in the panel, so they can be opened by keyboard and on a phone.
- A colour pair of its own for each theme: green oil and red gas stay, with enough difference in lightness to tell them
  apart without the hue; the unit in the figure says it too.
- "Other Middle East & Africa" (gas buyers only) is counted in Africa.
- Found while building: the source lists pipeline gas to Europe as "European Union" and "Non-EU Europe" only. Italy, France,
  Spain, Belgium, the United Kingdom and Turkey therefore show LNG alone; their pages say so.
- MapLibre 5 can draw circles and lines that a click does not find (maplibre-gl-js #8064, fixed in 6; also in the version
  before this change). `src/map/findable.ts` checks after each change and sets the data again. It can go with version 6.
- Another fuel moves the map only where it changes whose flows are drawn (Norway, gas to oil). Back leads to the place in
  the list one came from.

## Not included
Routes and chokepoints (no data), changes over time (only one year in the file), other goods than oil and gas.
