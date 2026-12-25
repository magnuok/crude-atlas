# Phones: swiping back and forward between the panel's pages

**Why.** A swipe to the right has gone back since 2026-12-13, but not reliably: one slanted by 25° or more lowered the
sheet, a flick was too short, and a page that did go back sprang into place as if the swipe had been cancelled. Nothing
said that it existed, and there was no way forward again.

**What.**

* The way the finger mostly moves in its first 8 px decides: sideways is the pages, up or down the text and the sheet.
* 70 px turns the page, or a flick of 24 px. Pulled back before letting go, it stays.
* The page slides out and the next one in. A label at the side says where to – "‹ Companies", "South Pars ›" – and is
  coloured once letting go turns the page. No sliding with reduced motion.
* To the left: forward to the page just gone back from. Opening anything else drops it, as in a browser.
* "←" on an object names the page it leads to. From a company's field it said "Companies" and went to the company.

**Not.**

* The tabs are not swiped between: a swipe to the right would be both "back" and "the tab before".
* Charts and what scrolls sideways keep their own drag, and 20 px at each side of the screen are Safari's.
* After a reload there is no swipe forward: how many pages are ahead is only known within a visit. The browser's own
  forward still works.

**Code.** The rules are in `src/lib/swipeCore.ts` (tests: `scripts/swipe.test.mjs`), shared with the sheet's own pull in
`src/lib/sheet.ts`, so a touch is only ever one of the two. The gesture is `src/lib/pageSwipe.ts`, the label
`src/components/SwipeLabel.tsx`; `useUrlState` keeps the depth, the last page and the pages' names.
