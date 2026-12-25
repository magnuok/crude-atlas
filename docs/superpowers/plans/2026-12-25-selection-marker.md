# The selected object stays on the map – plan

Spec: `docs/superpowers/specs/2026-12-25-selection-marker-design.md`.
Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npx vite build`.

1. **markerCore** (`src/map/markerCore.ts`, `scripts/marker.test.mjs`, test first): `needsMarker({ zoom, px, area, point })`,
   `boxPx(box, zoom)`, `boxCentre(box)` (null without a position), `nearestOnLines(lines, to)`, `nearLon(lon, centre)`,
   `DRAWN_LAYERS[kind]` → the layers that draw it as an area or line, and as a point (tested against the real layer ids).
2. **SelectionMarker** (`src/map/selectionMarker.ts`): the HTML marker; asks the map whether the object is drawn, on move and idle.
3. **MapView**: prop `marked: { id, kind, name, box }`, `onShowMarked`; ships follow their estimated position; the
   platforms' selection ring hands over with their icons; the hover label clears on zoom.
4. **App / FeatureDetail**: what is marked, "Show on map"; full page closes first.
5. **Browser**: every kind, zooming out and in; light, dark, satellite, phone; other lens; filter; pan across the date line.

Review focus: object without a position (no marker, no button, no crash) · filtered-out object (marker) · selection
replaced while zoomed out (old marker gone) · selected in a lens that does not draw it · object beyond the date line.
