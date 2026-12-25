# The selected object stays on the map

## Intent
Zooming out, a selected field, licence, flare or pipeline disappeared while its fact box stayed open, and nothing led
back to it. The user wants to keep sight of what is selected at every zoom.

## What was found (live app, one object of each kind)
Fields gone below zoom 2.5–4.2, flares below 4, licences and wells below 7, pipelines below 3; a platform left an empty
white ring; a discovery that became a field was never drawn. The hover label stuck beside the pointer on a wheel zoom.

## Approved by the user
- **Marker**: a ring with the object's name, above everything else, readable on light, dark and satellite. It takes over
  when the object is too small to see or no longer drawn, and goes when zooming back in or closing the fact box. It
  stays when the map view (lens) changes.
- **Pipelines** keep their thick line as long as the map has it, then get the marker at the middle.
- **Way back**: a click on the marker, or "Show on map" in the fact box, flies back to the object.
- **Hover label** clears on zoom.
- Basin bubbles and the rest of the zoomed-out map stay as they are. Objects without a position in the source data
  cannot be marked.

## Approaches
1. Draw the object itself at every zoom – rejected: a field is a few pixels, and the low-zoom tiles leave most objects out.
2. A marker as map layers – rejected: added again on every layer change, and its name competes with the other labels.
3. **An HTML marker (chosen)**, as the blue position dot: always on top, a real button for keyboard and screen reader.

## Left to the builder (decided here)
- "Too small" = under 28 px on its longest side. Points (platforms, flares, bubbles, ships) count as too small below zoom 4,
  where the basin overview starts; so CO₂ storage also gets its name there.
- "No longer drawn" is asked of the map itself, so filters, switched-off layers and the tiles' ranking are all covered.
- Switching between the map views used to close the fact box: it now stays open, with the marker. The view that is on
  already, clicked again, goes back to its own panel; History still starts without a selection.
- Objects without a position took the whole app down when opened (29 in the Norwegian data): fixed along the way.
- "Show on map" stands at the top of the fact box, beside the kind; ships keep the button they have.
