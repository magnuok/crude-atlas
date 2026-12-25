# Countries & trade: the way back to the world

**Why.** With a country or region open there was one way back, "‹ World" in the panel: small and grey, out of sight
once scrolled, gone with the panel closed. A click on the sea, Esc and the lens button did nothing.

**What.** All of these fly the map back to the world, unless noted:

* A label on the map, "World › Europe › Norway ✕", with the panel open or closed, on phones too. ✕ and "World" go to
  the world, "Europe" one step up. It stands where the label of a country in focus stands, and takes its place meanwhile.
* A click where the map is empty. First it lets go of what is on top: a trade line kept by a click, then an open object.
  Not when it only closes a menu, the layers or the search, and not the first half of a double click (that zooms).
* Esc: one step up. The same order, after the full page and whatever is open over the map.
* The Countries & trade button again.
* "‹ World" in the panel stays in view while scrolling, and goes where it says. (It went back in the browser's history:
  from Norway to France, "‹ Europe" led to Norway.)

The browser's back brings a country let go of by mistake back: letting go is a page of its own in the history. "‹" in the
panel still goes back in the history when the page before is the one it names, and on a page a link opened.

The world also drops a country in focus under Fields & infrastructure: its label would stand there next.

**Not.** Zooming out lets go of nothing: people zoom out to see where the lines go. Nor does a second click on the
country: a double click would undo the first.

**Approaches.** (1) The label alone: fixes the dead end, but the sea and Esc are what people try first. (2) A "World"
button among the map's controls: always there, but does not say what is open. (3) Label, sea, Esc and button together –
chosen: the label is what the rest of the app has, the others are habits.

**Code.** `letGo` and `tradeCrumbs` in `src/lib/tradeCore.ts` (tests: `scripts/trade.test.mjs`); `openedFrom` in
`src/lib/navCore.ts`; `src/components/TradeCrumbs.tsx`; the rest in `App.tsx`.
