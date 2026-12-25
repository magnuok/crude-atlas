# One layout for every list

**Why.** The app had about ten list styles. On a phone a row was 29 to 57 px high and a name 12 to 15 px, some lists had
lines between the rows, and only Explore had cards.

**What.** Every list is a card with a line between the rows:

* Dot or icon, name, bar, number; the number is always on the right. Names 14 px, numbers 13 px, details in grey.
* Rows are at least 44 px high on a phone, 34 px on a computer.
* The heading is bold in normal letters. "Show all" / "All fields ›" is beside it, and so is a unit or period that the
  rows do not say (a company's fields: "share, net kboe/d", which stood under the last field before).
* On a phone a long name takes a second line before the "…". Facilities, licensees and pipelines are never cut off.

Explore, the browse lists, Companies, Saved, Near me, fields and facilities, tanker calls, Countries & trade, Emissions,
History and the reports. Not lists, and unchanged: tables (Reserves), rows of facts, search results, the layer menu, the
menu of a spot on the map, the sources in About the data.

**Approaches.** One shared style that all lists use (chosen), or each list adjusted on its own: quicker, but they would
drift apart again.

**Code.** `src/components/ListHead.tsx`, then `<ol className="list">`; the parts of a row and the variants (`bars`, `whole`,
`static`, `wrap`) are described at "Lists" in `src/styles.css`. The rows take their columns from the list (subgrid), so the
bars line up without a width set for each list.
