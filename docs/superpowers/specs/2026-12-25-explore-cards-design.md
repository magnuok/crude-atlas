# Explore: the figures and the lists stand apart

**Why.** On a phone the start page of Explore read as one block. The three headline figures were 12 px apart with their
units in the same size, "All fields ›" floated halfway between its list and the next heading, the headings were weaker than
the rows, and nothing showed where a list began. More space alone did not help: the third figure fell to a second line.
Fact boxes, companies and the official statistics already had their figures in tiles; the start page was the exception.

**What.**

* The figures are in the same tiles as elsewhere: the number, below it the unit and what it is. Four of them stand two by two
  (four in a row when the panel is wide). "1 country" is left out.
* Each list is in a card with lines between the rows. "All fields ›" / "All companies ›" is beside the heading, and what the
  operators' numbers mean is a line of its own.
* The headings, also *Lists* and *Top lists*, are in the text colour.
* One unit in a list: kboe/d for all as soon as one value is below 1 Mboe/d. "3.3 Mboe/d" over "339 kboe/d" read as less.
* A name too long for its row ends in "…", on a phone after a second line.
* The country and basin reports have the same two rules, and all bars of a list the same length to fill.
* "Fields and platforms near you" is under the lists. Above them it pushed them out of the half-open sheet, and its blue
  button was the strongest thing on the page.
* Phones: "About these figures" is behind the ⓘ of the place bar. A tap shows it above the figures (and scrolls there), a
  second tap or another place closes it; *About the data ›* is in it. In lists, Companies and on a computer the ⓘ opens
  About the data as before, and on a computer the text stands under the figures.

**Code.** `src/components/PlaceSummary.tsx` (`Tile`, `ListCard`), `figuresNote` in `App.tsx`, `oeTexts` in
`shared/placeCore.ts` (`node --test scripts/place.test.mjs`).
