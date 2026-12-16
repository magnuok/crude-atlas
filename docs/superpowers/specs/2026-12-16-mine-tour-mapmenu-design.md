# Mine, Tour, map menu, shortcuts – design

Inspired by a review of rundtnorge.no (a live map of Norway with a left rail of *Lag / Nå / Mitt*, an
*Omvisning* tour, a right-click menu and one-letter shortcuts). What fits Crude Atlas, in its own terms.

## 1. Mine (★)
* A ☆ in the head of every fact box – field, facility, discovery, pipeline, licence, flare, emission site –
  and of a tanker, a company profile and the country focus chip. ★ = saved.
* Saved items live on the device only (`localStorage`, key `crude-atlas.mine`), at most 200, newest first,
  synced between tabs. No account.
* A **Mine** rail button (phones: a tab) replaces *Near me* in the rail. Its panel has two views,
  **Saved · Near me**, switched at the top. `?tab=nearby` and the map's ⦿ button still open Near me.
  `?tab=mine` opens Saved.
* Saved lists groups in a fixed order: *Fields & infrastructure, Companies, Countries, Tankers, Places*.
  Each row: name, a sub line, a live figure where we have one, ✕ to remove. A click opens it as search would.
  * Field: current production (kboe/d) and the change since it was saved ("▲ 4 % since saved", shown
    when the change is at least 1 %).
  * Company: equity production now and the change since saved (only once company data is loaded).
  * Tanker: live status from AIS – laden/in ballast, underway/moored, destination; "not in latest AIS" if gone.
* Empty state: "Click ☆ on a field, platform, company, country or tanker to keep it here. Right-click the
  map (long-press on a phone) to save a spot."

## 2. Tour
* A **Tour** rail button (phones: *Start tour* in More; any device: `?tour` in the URL, for screens on a wall).
* Everything but the map is hidden. The map flies through: first the whole world ("The world's oil & gas ·
  N basins · X Mboe/d"), then the 12 largest producing basins from west to east, 9 s each, looping.
* A caption bottom-left: kicker *THE WORLD'S OIL & GAS*, the basin name large, "10.8 Mboe/d · 1 234 fields ·
  United States", its largest fields. Controls: ‹ ❚❚/▶ › · Full screen · ✕ End tour.
* Esc, ✕ or a click on the map ends the tour and brings the app back as it was.
* With *prefers-reduced-motion* the camera jumps instead of flying.

## 3. Map menu
* Right-click on the map (desktop) or a long press (~550 ms, touch) opens a small menu at that point:
  * the coordinates ("59.6175° N, 5.5031° E") with *Copy*;
  * *Nearest here*: the five nearest fields, platforms, pipelines or discoveries within 50 km, with
    distance and direction – a click opens it;
  * *★ Save this spot* (a Place in Mine; ☆ again removes it);
  * *Copy link to this spot* (`#map=9/lat/lon`).
* Esc, a click outside it or moving the map closes it. It never runs off the screen.

## 4. Keyboard shortcuts and help
* `/` search · `E` Explore · `C` Companies · `M` Mine · `L` Layers · `T` Tour · `?` this list.
  Not while typing in a field, nor with Ctrl/⌘/Alt held. History keeps ← → and Space.
* `?` opens a *Keyboard shortcuts* dialog (also linked from Settings).

## 5. Search: Jump to
* The empty search box gets a *Jump to* row of the 8 largest basins (from `basins.json`); a click flies there.

## Later (separate plans)
Layer panel quick picks and per-layer counts; country report pages on full width; tanker replay of the last
48 h; a live status line ("412 tankers at sea · AIS 14 min ago").
