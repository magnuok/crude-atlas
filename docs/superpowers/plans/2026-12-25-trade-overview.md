# Countries & trade: regions first (step 1) – plan

Spec: `docs/superpowers/specs/2026-12-25-trade-overview-design.md`. Carried out in one session, task by task.
Checks after every task: `npm test`, `npm run typecheck`, `npm run lint`; at the end `npx vite build` and the browser.

1. **tradeCore** (`src/lib/tradeCore.ts`, `scripts/trade.test.mjs`, test first), pure and without the map:
   `TRADE_REGIONS`, `regionOf(id)` (ISO3 or the source's own sums → region), `tradeArcs(trade, fuel, scope)` (largest first),
   `shownArcs(arcs, all)` with `MAIN_FLOWS = 12`, `regionTotals(trade, fuel)` (out, in, inside), `drawnScope(trade, fuel, scope)`
   (a country without flows → its region), `unlisted(trade, country)` (oil / gas not listed on its own),
   `arcLine(a, b, group)`, `arcMark(line)` (arrowhead: place and angle), `arcsBox(arcs)`, `topPair(arcs)` (headline), `toMtoe(twh)`.
   `scope` = `{ kind: 'world' } | { kind: 'region', id } | { kind: 'country', code }`.
2. **Map** (`src/map/world.ts`, `src/map/MapView.tsx`): sources for lines, arrowheads with figures, and ends; width from
   the volume; colours per theme; region circles with "n Mtoe inside"; a click on a circle; ships from zoom 4.
3. **State and link** (`src/types.ts`, `src/app/layerPrefs.ts`, `src/lib/navCore.ts`, `scripts/nav.test.mjs`, `src/App.tsx`): `allFlows`
   in place of `minFlowMtoe`; `trade` in `NavState`; one effect that frames a new scope.
4. **Panel** (`src/components/TradeFlows.tsx` new, `Countries.tsx`, `WorldControls.tsx`, `MapLegend.tsx`, `styles.css`): headline, the
   step's flows with Main / All, regions, region page, country page with flows first, Mtoe, method last.
5. **Words**: `glossary.ts`, `README.md`, `docs/DATA_SOURCES.md`.
6. **Browser**: three steps on desktop and phone, light, dark and satellite; back; links; each fuel; flows off.

Review focus (each has a test in 1 or 3, or a line in 6):
country without flows in the chosen fuel (region instead, and a note) · an end the region table does not know (left out,
never a crash; the test covers every end in `fetch-trade.mjs`) · unknown `?trade=` (world) · lines over the date line (framed
once, not around the globe) · old saved preferences with `minFlowMtoe` (ignored).
