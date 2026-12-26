# Menus about functions and data, takeaways on a page of their own

## Intent
The user, 2026-12-26: analysis and insight statements should not be part of the standard menus, "as these will change with
time as the data gets updated"; menus should be function and data oriented. For interested users there should be a feature
with key takeaways that helps to understand the data.

What was found: the headline "33 % of the oil and gas traded between regions goes from the Middle East to Asia Pacific" rests
on oil 2024 and gas 2025 and names no year, while History says the Strait of Hormuz closed in February 2026.

## Approved by the user
**Menus.** A page is titled by what it is.

| Where | Before | Now |
|---|---|---|
| Countries & trade, world | "33 % of the oil and gas traded …" | "World", with the years of the data |
| A country's page | "China gets 17 % of its oil imports …" | "China" |
| Prices | "A barrel of Brent costs …" | "Oil and gas prices"; the change is a figure in Brent's tile |
| Country and basin report | a lead sentence | none: tiles and lists have its figures |
| Companies | "Who produces in the world?" | "Companies in the world" / "Companies in Norway" |
| Near me | "What's around you?" | "Near me" |
| History | "The oil age, year by year" | "History" |

Figures, rankings and the dated events of History stay.

**Insights.** A page beside History (desktop: the rail; phones: More) with short takeaways on production, trade, prices,
companies and emissions, for the world or a country.
- Each is calculated from the published data when the page opens, and is left out when it does not hold.
- Each names its period, in the past tense, and says so when a later event may have changed the picture.
- Each has a small chart and a way to the page with the figures behind it.
- No written explanations of why: where an event in History is the background, it links there.

## Approaches
1. Texts written for each data update – explains more, but goes stale: the very problem. Rejected by the user.
2. Calculated when the data is built, published as a file – smaller download, but another file to publish and check, and
   the prices are updated on their own schedule. Rejected.
3. **Calculated in the app from the files it already has (chosen)** – always the same figures as the other pages.

## Left to the builder (decided here)
- "Ten years" is the newest year of the production history against the one ten years before.
- Thresholds (in `insightsCore.ts`) keep small changes and tiny producers from becoming statements.
- Trade has one year in the data, so its takeaways say nothing about change.
- Which event explains or overtakes what is written on the event itself (`explains`, `shifts` in `historyEvents.ts`), with
  the last year it explains, so a link does not outlive its reason.
- World emissions takeaways are about countries, whose reports show the figures.
- A country's page in Countries & trade has a link to its insights.
- Link: `?tab=insights`, `?tab=insights&of=CHN`.
- Oil and gas only, like the rest of the atlas.
