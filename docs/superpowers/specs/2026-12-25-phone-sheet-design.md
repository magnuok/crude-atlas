# Phones: the sheet opens and closes easily

**Why.** The sheet was hard to bring up and down. Only a 22 px strip answered to a finger; a tap that drifted 5 px did
nothing; a slow drag had to go about 150 px; a tap on the handle at half went to full screen, never down. With a fact box
open the lowered sheet was blank. And it opened by itself, but never closed.

**What.**

* The whole head drags the sheet: handle, tabs, the head of a fact box and the place bar (however far down the text is),
  and 12 px of map above the edge.
* About 50 px, or a flick, moves it one step. A tap may drift 12 px.
* A tap on the handle opens or closes (tabs only ↔ half). Full screen is for a drag up, and has a ✕.
* Lowered over an open object it shows its name and main figure; a tap opens it.

**When it moves by itself.**

| Event | The sheet |
|---|---|
| A field, country, search result or tab is opened | half |
| Another field or country on the map, with the sheet pulled down over an open one | stays down |
| What was opened is closed (empty map, "←", the browser's back) | the height before it was opened, unless the user moved the sheet since |
| A tap on the empty map with nothing open | down – not in a double tap, which zooms |
| The tab that is already showing | down, like the rail on a computer |
| The search box | down |
| History | down |
| The map is moved or zoomed | stays: closing would hide "use this map area" |

**Code.** The rules are in `src/lib/sheetCore.ts` (tests: `scripts/sheet.test.mjs`), the gestures and the remembered height
in `src/lib/sheet.ts`, the head in `src/components/SheetHead.tsx`, the events in `App.tsx` (`showPanelFor`, `tapTab`,
`onEmptyClick`). A tap is answered as the finger lifts, and the click after it is cancelled: the sheet has moved by then,
and the click would land on what is underneath.
