# Countries & trade: flow diagram and supplier shares (step 2) – plan

Spec: `docs/superpowers/specs/2026-12-25-trade-flow-diagram-design.md`. **Built 2026-12-25** (what differs: end of the spec).
Task by task in one session; each task ends with a commit. Checks after every task: `npm test`, `npm run typecheck`,
`npm run lint`; at the end `npx vite build` and the browser.

**Constraints**: oil and gas only · no new dependency · figures only from `tradeCore`, so map, diagram and list agree ·
colours from `flowColors(dark)` · Mtoe across fuels, Mt and bcm within one.

1. **Layout** – `src/lib/tradeDiagramCore.ts`, `scripts/trade-diagram.test.mjs` (test first). Consumes `TradeArc`, `MAIN_FLOWS`.
   ```ts
   interface DiagramEnd { key: string; name: string; end: TradeEnd | null /* null: "n others" */; mtoe: number; y: number; h: number; labelY: number }
   interface DiagramBand { arc: TradeArc; main: boolean; h: number; y0: number; y1: number }
   diagramLayout(arcs: TradeArc[], o: { height: number; join: number }): { sellers: DiagramEnd[]; buyers: DiagramEnd[]; bands: DiagramBand[] }
   bandPath(band: DiagramBand, width: number, bar: number): string
   ```
   `join` = share under which ends are joined (0 in the world, 0.015 in a region). Gap 5 px, a slot is never under 16 px.
   Tests: the bands of an end add up to its height, on both sides · one scale for both sides · nothing below `height` with 13
   ends of which 12 are tiny · labels at least 16 px apart · ends largest first, "n others" last · one small end is not joined ·
   exactly the arcs of `shownArcs(arcs, false)` are `main` · no arcs → empty, no `NaN`.
2. **Shares** – `src/lib/tradeCore.ts`, `scripts/trade.test.mjs` (test first).
   ```ts
   interface Share { arc: TradeArc; share: number; sum: boolean }
   shares(trade, code, group: TradeGroup, side: 'buys' | 'sells'): { total: number; unit: string; rows: Share[] } | null
   shareHeadline(trade, country: { code; name }, fuel): string | null
   ```
   Tests: rows add up to 1 · crude and products of a supplier are one row · a sum never makes the headline, a country under
   10 % neither · same supplier for both fuels → one sentence, two suppliers → two halves · `onlyLng` → "LNG" · a country
   that is not listed → `null` · "the" before United States, United Arab Emirates, United Kingdom, Middle East.
3. **Highlight** – `src/App.tsx`, `src/map/MapView.tsx`, `src/map/world.ts`. App state `flowHover: string | null`, `flowPinned: string | null`
   (arc ids); MapView props `flowHover`, `flowPinned`, `onFlowHover(id | null)`, `onFlowPin(id | null)`. The map uses the
   feature states `hover` and `dim` on `world-flows`, `world-flow-marks`; `buildFlowsData` gets the pinned id and
   draws it also when it is not a main flow. New step or fuel → both `null`. A click on a line pins (step 1: hover only).
4. **Diagram** – `src/components/TradeDiagram.tsx` (new), `TradeFlows.tsx`, `Countries.tsx`, `styles.css`. SVG at the panel's own
   width (`ResizeObserver`), `aria-hidden`; names are buttons on top of it. List rows take the same hover and pin. The
   line with the pinned flow uses `volumeText` and `flowParts`. `RegionList` goes.
5. **Country page** – `src/components/TradeShares.tsx` (new), `Countries.tsx`, `styles.css`: bars, rows, headline; the notes from step 1
   (`unlisted`, `onlyLng`) stay above. A country drawn as its region shows the region's diagram.
6. **Full page and words** – two columns from 900 px; `glossary.ts`, `README.md`, `docs/DATA_SOURCES.md`.
7. **Browser** – world, region (Asia Pacific, the fullest), China, Italy, Norway (oil), Japan; each fuel; pin from map, diagram and list, let go by
   click, Esc and back; pin a flow outside the main ones; phone tap; dark; full page; flows switched off; panel dragged narrow.

**Review focus** (each has its test above, or a line in 7)
- A country with LNG only: never "of its gas".
- A sum as the largest supplier: listed, never called a country.
- A fuel or step change while a flow is pinned: nothing stays dimmed.
- Many tiny ends: names do not overlap, and the diagram does not grow out of its box.
- Trade flows switched off on the map: diagram and list work, a pin does nothing to the map.
