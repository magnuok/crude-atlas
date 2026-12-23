# Names and hints – plan

Spec: `docs/superpowers/specs/2026-12-23-names-and-hints-design.md`.
Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npx vite build`.

1. **hintCore + glossary** (`src/lib/hintCore.ts`, `src/lib/glossary.ts`, `scripts/hints.test.mjs`, test first):
   `placeHint(anchor, card, viewport, side)` → `{ left, top }`, flips and stays on screen; `HINTS: Record<string, Hint>`
   with `{ title, text, example?, key? }`; `hint(key, opts?)` → the attributes for an element. Tests: every map button, tab,
   switch and measure has a hint; Equity and Operated share the example; no hint says "lens".
2. **HintLayer** (`src/components/Hint.tsx`): the card, and `<Term>` for words that are not buttons.
3. **Names** (`shared/lensCore.ts`, `tabs.tsx`, `LayerControl`, `Countries`, `MapLegend`, `WorldControls`, `StarButton`, `Mine`,
   `MapMenu`, shortcuts, App, README), tested in `lenses.test.mjs` and `shortcuts.test.mjs`.
4. **Hints in place**: map buttons, rail, tab bar, Layers, legend, Companies, production chart.
5. **Companies**: definition under the switch; `basisPeriod(kind)` in `placeCore.ts` for the "last 12 months" text, tested
   in `place.test.mjs`.
6. Browser: hover, focus, Esc, click, screen edges, dark and light, phone widths.
