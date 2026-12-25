# Quick guide for first-time visitors – design

**Why.** The app opens on the world map with the legend closed, and nothing says what the circles are or that they can be
clicked. The hint cards need a mouse, so phones explain nothing. A newcomer should understand the map within half a minute
and find more than the first view.

## Approved by the user

A small card over the map, four short steps, with what each one describes highlighted.

| Step | Highlighted | Says |
|---|---|---|
| 1 The map | – (the map is all around it) | bigger circle = more output; zoom in; click anything |
| 2 Search | the search box | find a field, company or country |
| 3 The map buttons | the three buttons | fields, trade, emissions |
| 4 The figures | Explore, Companies, Saved | the figures behind the map |

* *n of 4*, ✕, *Skip* and *Next*. The last step has *Take the Tour* and *Start exploring* instead.
* Opens by itself once, only on the plain front page. A shared link goes straight to what was shared, and who has used the
  app before does not get it.
* The map works while it is open. Skip, ✕ and Esc close it for good.
* *Quick guide* in Settings (phones: More) brings it back.
* Phones: the same steps in words for tapping, the card clear of the tabs.
* Called *Quick guide*: *Tour* is the flight between the basins.

## Approaches

1. **A few steps that point at the real buttons (chosen)** – teaches the layout best; some will skip it.
2. One welcome card with three things to try – quicker, explains less.
3. A help page in the menu – room for detail, few newcomers would open it.

## Left to the builder (decided here)

* The card keeps one place – the foot of the map, above the status line or the phone's sheet – so *Next* never moves. The
  highlight is an outline drawn by CSS on the real elements (`data-guide` on the app), so nothing has to be measured.
* "Used before" = the browser holds the app's layer settings (`ogm.layers`), written on every visit. No new storage key. A
  browser that does not let the app store anything never gets the guide by itself: it would come back every time.
* A link with only tracking parameters (`?utm_source=`) is still the front page.
* It waits, on the same step, while something covers the map: History, the Tour, a report, a full page, a phone's sheet
  or Layers when open.
* It never takes the keyboard focus by itself, so `/` and the other shortcuts keep working. Esc closes an open menu first.
* Opened from the menu it starts on *Fields & infrastructure*, which its first step is about.
