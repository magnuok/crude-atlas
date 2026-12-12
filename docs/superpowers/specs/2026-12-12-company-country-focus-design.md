# Company and country focus on the map

## Intent
Searching a company (e.g. Equinor) or a country should show on the map everything that company owns or
operates – fields, facilities, pipelines – or everything in that country, so the user sees how big a player
is and where, and can drill in from there. Same goal as the basin start view: overview first.

## Decided (with the user)
- **Groups, not legal entities.** Company names are merged into groups: a hand-made list for the ~40
  largest (majors, NOCs, large independents) plus legal-suffix stripping for the rest. Search gives one hit,
  "Equinor", covering all countries.
- **Company in focus** (from search or the Companies tab, whichever tab is open):
  fields coloured by equity share as today; facilities and pipelines in full colour when the group operates
  them or they serve a field the group has a share in; everything else stays as a grey, dimmed backdrop.
  A chip shows "Equinor · N fields · X Mboe/d equity · ✕".
- **Country in focus** (from search): infrastructure in that country in full colour, the rest dimmed; the
  chip leads on to the country's energy panel.
- **Explore follows the focus**: its numbers are for the company (equity) or the country only.

## Approaches considered
1. *Filter* (hide everything else) – reuses the existing country filter, but loses the context (neighbours,
   where pipelines continue). Rejected by the user in favour of dimming.
2. *Feature-state per feature* (as the field shares today) – needs every facility/pipeline id up front;
   infeasible for operators across 30 000 pipeline segments.
3. **Data-driven dimming (chosen)**: tiles carry `opg` (operator group id) and, for facilities, `fid`
   (the id of the field they belong to); one focus expression per layer decides full colour vs dimmed.

## Constraints
- No owner data for facilities/pipelines: "owned" = serves a field the group has equity in.
- Opacity expressions with `['zoom']` must stay top-level: dimming is applied inside interpolate stops.
- Group list is curated and only covers well-known subsidiaries/name variants; M&A history beyond obvious
  cases (XTO→ExxonMobil, BG→Shell, Anadarko→Occidental, Noble→Chevron …) is out of scope.

## Non-goals
Ownership of pipelines/facilities by share, historic ownership, a company-vs-company comparison view.

## Left to the builder
Exact list of groups and patterns, dim opacity, chip wording, how the old `?company=` URLs map to groups.
