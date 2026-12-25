# Countries & trade: flow diagram and supplier shares (step 2)

Status: built 2026-12-25; what differs from the design is at the end. Follows `2026-12-25-trade-overview-design.md` (step 1: world, region, country).

## Intent
The map answers *where*; it is poor at *how much* and *how dependent*. Step 2 adds the two pictures that answer those: a
flow diagram (who sells, who buys, how much) and, for a country, how its purchases are divided between suppliers.

## Approved by the user
A flow diagram with exporters left, importers right, bands by volume, where a click on a band highlights it on the map;
supplier shares ("China gets x % of its oil imports from Russia"); both in the panel and on the full page.

## What the data allows (oil 2024, gas 2025; sketched at panel width, 367 px, with the real figures)
- World: 7 sellers, 7 buyers, 66 bands. Region: up to 12 sellers and 13 buyers, up to 87 bands per fuel. Both readable.
- A country has one end on one side: a flow diagram of it says nothing its list does not. Shares do.
- Many suppliers are sums. The largest in China's oil is "Other Middle East" (20 %), then Russia (17 %).
- Shares of the listed volume are only right where the list is whole. Italy, France, Spain, Belgium, the United Kingdom and
  Turkey have LNG alone (`onlyLng`): "47 % of Italy's gas comes from the United States" would be wrong, "of its LNG" is right.
- Oil buyers listed on their own: 8 countries; gas buyers: 27.

## Approaches
1. A matrix, sellers × buyers – rejected: exact, but it has to be decoded, and 7 columns with names do not fit the panel.
2. A chord diagram – rejected: decorative; direction and size are hard to read.
3. **Two-sided flow diagram for world and region, share bars for a country (chosen)** – read left to right without a key, and
   heights add up to the totals the panel states.

A library (d3-sankey) is not needed: with two columns the layout is stacking. Written in the app and tested.

## Design
**Flow diagram** (world and region step)
- Between the oil / gas switch and the list of flows. The list stays: it has the exact figures, and is the text version.
- Sellers left, buyers right, largest on top; name and Mtoe a year on the bands beside each end's bar. Same scale both sides.
- Bands in the map's oil green and gas red, oil and gas of a pair next to each other. *All* flows of the step are drawn, so
  the heights are the true totals; those outside "Main flows" are paler, so diagram, list and map single out the same ones.
- A region or country can stand on both sides. Ends under 1.5 % of the step are joined to "n others" when there are two
  or more (region step only; the world always shows its seven).
- An end's name opens it, as its circle does on the map. In the world step this replaces the list of regions, which says
  the same with less.
- Height 400 px (world), 460 px (region); full page 560 px.

**Highlight, the same in all three**
- Pointing at a band, a row of the list or a line on the map lights that flow up in the others.
- A click (tap) keeps it: the rest dims, a line says "Middle East → Asia Pacific: 966 Mt oil · 816 Mt crude oil, 151 Mt oil
  products", and a flow outside the main ones is drawn on the map as well. The same click again, Esc, or a new step or fuel lets go.
- It is not part of the link and does not move the camera.

**Supplier shares** (country step)
- Oil and gas apart, never one percentage over both: a bar of 100 % for each, under it the six largest with their share, then
  "n others". "Buys from" first; "Sells to" the same way for sellers. They replace the plain list; the volume stands beside the share.
- One colour per fuel, no colour per supplier. Sums are paler and say "several countries". Percentages stand in the list only
  (on pale segments they are not legible).
- Headline: the largest supplier that is a *country*, per fuel, if it has at least 10 %: "China buys 17 % of its oil and 28 %
  of its gas from Russia"; two suppliers: "Japan buys 36 % of its oil from the United Arab Emirates, 40 % of its gas from
  Australia". Where only LNG is listed it says LNG. None: the country's name alone, as now.
- Where a sum is larger than the named country, the list has it on top; the headline never calls the country the largest.
- "Main flows / All" stays: six and "n others", or every one.

**Full page**: diagram left (640 px), list right; for a country, buys left and sells right. Below 900 px one column.

## Left to the builder
- Two fingers or a mouse are not needed anywhere: a tap does all. Bands thinner than 8 px get a hit area of 8 px.
- Reduced motion: no fade. The diagram is hidden from screen readers; the list says it all.

## Not included
Changes over the years (one year in the file), shares of *consumption* (production at home, stock changes and re-export
would have to be mixed in from another source), a picture to download, other goods than oil and gas.

## Built differently
- Headline: "China gets 17 % of its oil *imports* and 28 % of its gas *imports* from Russia", not "of its oil": China also
  produces oil and gas, and the shares are of what it imports. This is the wording the user approved first.
- Headline of a net seller: where its exports go ("Saudi Arabia sends 22 % of its oil exports to China"), per fuel by the
  larger direction. The largest supplier of the little it buys would mislead.
- LNG is said wherever a buyer has nothing else listed (Japan, Egypt), not only for the six European countries.
- A kept band is at 75 %, and names have a light ground of their own: on a dark band they were hard to read.
- MapView draws at once after its layers are added again. Otherwise a tile that arrives before the next frame, with a
  flow lit up or dimmed, fails and its lines are missing (MapLibre 5.24; version 6.23 has the same code).
