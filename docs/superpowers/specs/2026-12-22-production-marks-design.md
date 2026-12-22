# Production on the map: small circles far out, the field itself close in – design

**Why.** The circles show who the big producers are, but zoomed in they lie on top of the field outlines in the same
colour and hide them (Ghawar's was ~200 px wide), a field's development phases are drawn over the whole field, and in
the overview the largest basins lose their names to export terminals.

## Approaches
1. *The field carries the number*: stronger fill and larger name the more it produces. No overlap; less exact to compare,
   and the large names collide at world zoom.
2. *Small, solid circles* with the name beside them. Easy to compare; still a mark on top of the field.
3. *Columns*. Most exact; cluttered where fields are dense, small fields vanish.

**Chosen:** 2 zoomed out (basins, hubs), 1 zoomed in (single fields).

## Design
* **Basins and hubs**: solid circles, a third to half of the old width, area ∝ production, never capped. The name stands
  beside the circle. Basin names go before terminal names; around the Gulf each basin has a preferred side, so a name
  stands next to its own circle.
* **Single fields**: a field shows its circle only while the circle is larger than its outline on the screen; from
  then on the fill carries the production. 37 % of the production is in fields without an outline (Greater Burgan,
  Qurna West …): these keep their circle at every zoom.
* **Names** grow with production; output from 1 000 kboe/d reads "4.5 Mboe/d", as for basins.
* **Phases and company assets inside a field** (`sub`): no production circle, a faint fill, names from zoom 9. Those
  without an outline get a small dot there, so they can still be opened.
* **Company in focus**: circles for its net share stay, at the new smaller size, parts included.
* **Timeline and Emissions** keep an even fill; the timeline names the fields without today's output.
* Close in, where one field can fill the screen, the fill steps back (zoom 8 → 10.5).
* Legend and README follow.

Not included: thinning out the long asset names in general, and the pictures in link previews (`ogCore.mjs`).
