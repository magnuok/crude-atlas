# Panel: one chosen place, clear context, back that works

## Intent

The people who use Crude Atlas mostly work in or around the oil and gas industry. They come to check a fact quickly or see where something is. When they open the panel, above all on a phone, they must see at once **what the numbers are about** (which place) and **what they mean** (which measure, from which source). Today they can't:

- "In view" summarises "3 data regions". These are the source areas (Norway, UK, "Europe" …), which the map does not show, so the panel cannot be tied to what is on screen.
- Companies → "Regions in view" has the same problem.
- "Net reserves" exists only for the Norwegian shelf (28 companies from Sodir; 0 everywhere else). Under "Whole world" it reads as a world ranking with Equinor on top.
- Company production is reported in some areas (Norway, UK, Denmark, Brazil, US Gulf) and estimated in others (GEM), and the panel never says which.
- Back does not work as people expect. The panel only replaces the URL, so Android's back gesture, the browser's back button and Safari's edge swipe leave the site. The iPhone home-screen app (standalone PWA) has no back gesture at all.
- On a phone the half-open sheet spends most of its height on tabs, kickers and headings. On Companies the first number is below the fold.

## Decisions taken with the user

- **The panel always shows a place the user chose (option A).** Numbers never change because the map moved. "Map area" is one explicit choice among the places, and it is named by its countries.
- **One shared place for the whole panel (approach 1).** Explore, its lists and Companies all use the same place. Choosing Norway in Explore means Companies shows Norway too.
- **Back:** every page of the panel is an entry in the browser's history, and swiping right on the phone sheet goes back. The tabs are not swipeable.

## Goals

1. A **place bar** at the top of the panel on every Oil & gas page: `📍 Whole world ▾`. It names the place and shows where its numbers come from in one line.
2. A **place summary** as the Explore start page, for any place, replacing the "In view" page.
3. **Companies** ranked within the place. "Net reserves" is shown only where there is reserves data, and labelled.
4. **Back** works with the system: Android back, the browser button, Safari's edge swipe, a right swipe on the sheet, and the panel's own "←".
5. **More content above the fold on phones**: the place bar replaces the kicker and h2 on these pages.

## Non-goals

- Other lenses. Energy & trade keeps its country picker; Emissions and History keep their current panels.
- New data. Reserves outside Norway and reported company shares elsewhere are not added.
- Desktop layout changes beyond the place bar and history (no new desktop gestures).
- Swiping between tabs.

## Anti-goals

- A number on screen whose place or basis the user has to guess.
- A world ranking built from one country's data.
- Back that leaves the site while the panel still has somewhere to go back to.
- A swipe that fires while the user scrolls a list, drags a chart or pans a horizontal row.

## The place

`place` is one of:

| value | name in the bar | what is counted |
|---|---|---|
| `world` | Whole world | everything |
| `c:XX` (ISO-2) | the country | rows with that country |
| `b:<id>` | the basin | rows with that basin |
| `view` + snapshot box | Map area · Norway, UK, Denmark (+N) | rows inside the box taken when chosen |

- **It lives in App state and in the URL** as `?where=` (the parameter the lists already use; old list links keep working). `?where=c:NO` alone opens Explore with Norway.
- **Lists (`BrowseQuery.where`) take the place from it.** The list's own Where select moves into the place bar.
- **Changing the place on any page changes it everywhere** in the panel.
- **The map follows the place:**
  - A country place puts that country in focus (the existing `focusCountry`) and flies there.
  - A basin flies there.
  - Map area does nothing to the map.
  - Clearing the focus chip on the map (✕) sets the place back to Whole world.
- **Searching for a country, or clicking one on the map in the Oil & gas lens, sets the place to that country**, as `focusOnCountry` does with the focus today.
- **Map area is named by the countries in the box**: the top 3 by production of the browse fields inside it, then "+N". "↻ Use current map area" appears when the map has moved since it was taken (the existing `moved` logic).
- **The data line under the name** depends on the place's data regions, from the browse rows' `region`:
  - every region is reported → `Reported data: Sodir` (the source names from `regionById(id).sourceShort`)
  - none is → `Estimates (GEM) – not company-reported`
  - a mix → `Reported where available, estimates elsewhere`

  An ⓘ opens About data.

### Place bar (sketch, phone)

```
 ───────────────  (sheet handle)
 Explore   Companies   Near me   More        ← tabs as today
 📍 Norway ▾                    Show on map
    Reported data: Sodir ⓘ
```

- Tapping the name opens the same native `<select>` the lists use today: Whole world, Map area, Countries (with production), Basins.
- "Show on map" is the existing `showPlace`, and is hidden for Whole world.

## Explore start page = place summary

For any place:

1. **Figures:**
   - production (Mboe/d or kboe/d)
   - share of the world (not for Whole world)
   - producing fields
   - countries (only for Whole world, a basin or Map area)
2. **Largest fields (5):** each row opens the field; "All fields ›" opens the list with this place.
3. **Largest operators (5):** "All companies ›" switches to the Companies tab.
4. **Official statistics.** Only when the place is a country with its own data region (Norway, UK, Denmark, Brazil …) or a basin inside one: "Production history and reserves (Sodir) ›" opens the existing `Overview` for that region. That is the only way to reach Overview after this change.
5. **Browse:** the type chips and top lists as today. The top lists keep their world scope. Opening one from a non-world place opens it within the place, and its title says so ("Largest fields in Norway").
6. **The near-me prompt** stays where it is, on phones.

The "In view" page (`Explore.tsx`), its "Data regions here" list and the start page's in-view line are removed. The live in-view numbers (`ViewStats`) remain in use by the Emissions lens and anything else that reads them.

## Lists

- **Unchanged**, except:
  - The Where select is gone (it is the place bar).
  - The country/basin `PlaceHeader` card is gone (its numbers are the summary page's).
  - The title reads "Fields · Norway 141".
- **A row in the Countries or Basins list sets the place** and returns to the summary, not to a fields list. Choosing a place is a place change.

## Companies

The Companies tab uses the place. It replaces the "Whole world / Regions in view" toggle.

- **Ranking within the place.**
  - Whole world uses each company's totals.
  - Any other place computes them from the company's fields in the place (the computation Browse already does for `what: 'companies'`). For that it needs `browse.json`.
- **Metrics:**
  - Equity production
  - Operated
  - Net reserves — only when the place is Norway or a basin or map area wholly on the Norwegian shelf (all its browse fields have region `no`). Otherwise the segment is not shown, and if it was selected, the view falls back to Equity.

  The hint under the metric states the basis, as the data line does: "Field production × licence share, last 12 months · Reported (Sodir)" or "… · GEM estimates".
- **Heading** becomes "Who produces in Norway?" / "… in the world?". The kicker goes.
- **Company detail:**
  - The net reserves tile shows only when `remainingNet > 0`, and reads "MSm³ o.e. net reserves (Norwegian shelf)".
  - The "#N by equity production" rank is the world rank, and says so ("#4 worldwide").

## Navigation and back

- **The URL already describes the panel.** Make every change of page a `history.pushState`, and every other change a `replaceState`.
  - **A page** is: the tab, the selected feature (`id`), the company (`company`), the open list (`browse` + `type`) or the start page, the About data overlay (`tab=data`), and the lens.
  - **Everything else is replaced, not pushed:** sort, filters, the place, and the map camera.
- **`history.state` carries a depth counter.** Depth 0 is the entry the user arrived on.
- **On `popstate`, App reads the URL back into state.** That covers tab, lens, place, list, selected id, company and overlay; the camera stays where it is. Opening a feature by `id` from the URL reuses the code path a deep link uses at load.
- **Every "←" button calls one function, `goBack()`.**
  - It calls `history.back()` when depth > 0.
  - Otherwise it goes to the page's parent in place (as the buttons do now) with `replaceState`. That covers a shared deep link where there is no earlier entry of ours.
- **Swipe right on the phone sheet** (`.panel-scroll` while the sheet is half or full):
  - A horizontal pan with dx > 70 px and |dy| < dx / 2 calls `goBack()`, if the page has a parent.
  - The content follows the finger (translateX, capped at the screen width) and slides out on release past the threshold, or springs back below it. Reduced motion: no slide, just the change.
  - The swipe does not start on `.chart`, `.treemap`, `select`, `input`, `textarea`, a horizontally scrollable element, or within 20 px of the left screen edge (iOS Safari's own edge swipe takes that, and it now goes back too).
  - No vertical scroll is lost: the gesture is decided only after 10 px of movement.

## Phone density

- On the pages above, the place bar replaces the kicker + h2. Lists keep their title row, smaller.
- **Goal for the half-open sheet on a 390×844 phone:** on Explore, the production figure is visible without scrolling; on Companies, the first two ranking rows are.

## Where things live

- `src/lib/placeCore.mjs` (+ `.d.mts`, tests in `scripts/place.test.mjs`): pure functions.
  - `placeName(place, ctx)`, `placeRows(rows, place)` (uses `inWhere`), `areaCountries(fields, box)`, `dataBasis(regionIds)`, `reservesAvailable(fields)`, `companiesInPlace(companies, fields)`.
  - Move the companies computation out of `Browse.tsx` into it.
- `src/lib/navCore.mjs` (+ tests): the URL ⇄ state mapping and the push-or-replace decision (`pageKey(state)`, `stateFromParams`, `paramsFromState`), so App's effect and `popstate` share one mapping.
- `src/components/PlaceBar.tsx`, `src/components/PlaceSummary.tsx`.
- `src/lib/swipeBack.ts`: a hook on the sheet's scroll element.
- `Browse.tsx` loses its Where select and `PlaceHeader`. `Companies.tsx` loses its scope toggle and takes the place. `Explore.tsx` is deleted. App wires the place, history and swipe.

## Testing

- **Unit (node --test):**
  - place names, including the map-area name
  - data basis for all-reported, all-GEM and mixed places
  - reserves availability for Norway, the North Sea basin (UK + Norway → no) and a map area off Bergen (yes)
  - companies in a place
  - page keys: a sort change is not a new page, a list → feature is
- **Playwright, phone and desktop:**
  - The start page shows the place bar and figures; choosing Norway updates Explore and Companies.
  - Net reserves appears for Norway and not for the world.
  - Open list → field → company, then go back three times: once with the "←" button, once with the browser's `page.goBack()`, once with a swipe on the phone. You land on each previous page in order; one more back leaves the site.
  - A vertical scroll of a list does not trigger back.
  - A deep link `?id=…` with "←" goes to its parent without leaving the site.

## Calls made in the builder check (mine, to confirm)

- **Companies is a tab in every lens, so the place bar shows on Companies in every lens.** On Explore it shows only in Oil & gas.
- **Lists that are themselves places ignore the place.** Countries is always worldwide. Basins within a country place shows the basins that have fields in it.
- **A feature picked on the map while another feature is open replaces the entry.** Ten clicks on platforms do not become ten backs. A feature opened from a list, a detail page's link, search or Near me is pushed. `pick` gets an origin flag for this.
- **On desktop the place bar sits at the top of the panel body, under the existing panel head.**

## Left to the builder

- Exact styling of the place bar and summary, following the existing panel styles.
- Animation timing of the swipe.
- How Overview's own "← back" reads when opened from the summary.
