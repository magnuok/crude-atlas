# Names people understand, and hints that explain them

## Intent
"Oil & gas" did not tell users that the map button shows fields, platforms and pipelines, and nothing explained the
difference between Equity and Operated where the choice is made. The user wants terms that say what is shown, and
hover explanations in the desktop menus.

## Approved by the user

### Names
| Was | Is | Why |
|---|---|---|
| Oil & gas (map button) | **Fields & infrastructure** | says what is drawn |
| Energy & trade | **Countries & trade** | shows countries, trade flows and ships |
| Emissions | Emissions | already clear |
| Oil & gas (filter in Layers) | **All** | "Oil & gas" is left as a field type only |
| Add from other lenses | **Also show** | "lens" is our word, not the user's – it leaves the interface |
| Mine | **Saved** | "Mine" can read as a coal mine here |
| circle area ∝ output | **Bigger circle = more output** | no maths symbol |
| Co2 injection | **CO₂ injection** | typo |

On phones the row of map buttons is allowed to scroll a little.

### Hint cards (desktop)
- One card in the app's own style instead of the browser's `title`; opens on hover and on keyboard focus.
- On: the map buttons, the left menu, Equity / Operated / Net reserves, kboe/d, the Layers switches, and the harder
  legend terms (FPSO, landfall, condensate …).
- Equity and Operated use the same example (a 100 kboe/d field, 40 % owned) so the two can be compared.
- A one-line definition is always visible under the Equity / Operated switch: phones have no hover.
- The text no longer says "last 12 months" for places that only have yearly figures, and says where operators stand
  in for owners.

## Not changed
Addresses (`?lens=oilgas`, `?tab=mine`), stored settings, keyboard shortcuts, data keys (`Co2 injection` in the tiles),
and the word "lens" in the code.

## Approaches
1. Better `title` texts – rejected: slow, tiny, never on keyboard focus.
2. A tooltip component around each control – rejected: a wrapper, a ref and a state for each of ~50 places.
3. **One card for the whole app (chosen)**: elements carry `data-hint="<key>"`, the texts live in one glossary, and one
   layer listens and draws the card.

## Left to the builder (decided here)
- Card: opens after 350 ms (at once on focus, or when moving between hinted things); closes on leave, click, scroll or any
  key; the pointer may move onto it. Touch never opens it.
- The text is also given to screen readers as `aria-description`.
- "Near me" titles its own panel; it stays the second half of the Saved tab.
