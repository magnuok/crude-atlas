# Oil and gas prices in History and Countries & trade

**Why.** The app shows who produces and who trades, and the story cards speak of price shocks, but no price is shown
anywhere. For curious readers who want to connect prices with events and with trade, not for traders.

## Agreed with the user
- **History**: how the prices developed, with inflation-adjusted prices alongside.
- **Countries & trade**: what oil and gas cost now, market by market.
- Prices are fetched by themselves once a day. They need not be live; a link leads to a site that has live ones.
- Free, official sources.

## What was found (26 December 2026)
- Brent, WTI and Henry Hub (US gas) come daily from the U.S. EIA, also through FRED, marked "Public domain: citation
  requested". They are published in batches, it seems weekly: on the 26th the newest day was the 22nd.
- Europe's gas and Japan's LNG are free only as monthly averages (World Bank "Pink Sheet", published early each month,
  back to 1960; Japan from 1977).
- Free real-time sources either forbid showing the prices to others or put their own box, and their own requests, into the page.
- The EIA's US oil price starts in 1859. It matches the Energy Institute's long series where checked (1861, 1864, 1931).
- **US and world prices differ**: $2.90 in the US in 1959, $1.60 for Brent in 1960; $6.87 against $10.98 in 1974.

## Approaches
1. *One oil series for all years, the US price.* No joint, but the shock of 1973–74 almost disappears: US prices were controlled.
2. *The Energy Institute's series from 1861.* Ready made, but not free to use once the app charges money (docs/LICENSING.md).
3. ***US price until 1959, Brent from 1960, drawn as two lines with a labelled break (chosen).*** Both from official
   sources, and the step between them does not look like a fall in price.

For the daily prices: a licensed live feed (costs money, not needed), a TradingView box (foreign look, contacts them for
every visitor), or **official prices with their dates and a link to live ones (chosen)**.

## History
A fourth tile at the top has the year's price in dollars of today, oil's or gas's (US) by the Oil / Gas / Oil + gas switch,
and follows the timeline. The rest stands below "World production"; the switch decides which of the two parts show.
- **Oil price in 2008**: two tiles, "$146 a barrel in 2025 dollars" and "$98 a barrel at the time". They follow the year.
- **Oil graph**: both prices as lines, "at the time" dashed. A thin line at 1960 with "US price" and "Brent" on its sides.
- **Gas graph**: US, Europe and Japan (LNG), from 1960, with a switch "In 2025 dollars / At the time". Six lines at once
  would be unreadable.
- The chosen year is marked; a click on a graph goes to that year, as in the production graph.
- Below: yearly averages, so short peaks do not show; the two oil prices are different ones; inflation before 1913 is an estimate.
- The current year is "2026 so far", the average of the months published. Inflation-adjusted prices are in dollars of the
  last full year.
- A year without a price (oil before 1859, gas before 1960) says so.

## Where it stands
Looked at on the live site, computer and phone, before building.
1. *A tab or map view of its own*: rejected. Every view changes the map and prices have no place on it; the phone's bar and
   the row under the search box are full; prices say most beside the events and the trade.
2. *Everything inside the two pages* (the first version of this design): the prices would have stood one and a half screens
   down on a computer, on a phone more than five times the height of the half-open sheet. Rejected.
3. ***A row near the top that opens a page, and a tile in History (chosen).*** One more click for all the prices, but the main
   one is always in sight. A tab is worth another look if prices become what people open the app for (alerts, many oil types).

## Countries & trade
- **A row under the fuel switch** on the world page: "Brent $93.05 · 22 Dec  Prices ›". It follows the switch: Gas shows US and
  Europe, Oil + gas shows Brent and US gas.
- **The Prices page** opens in the same panel, as a country does; "‹ World" leads back, and so do Esc and the browser's back.
  The map keeps the trade flows. It shows oil and gas whatever the switch says:
  - *What it costs now*: Brent and WTI, a graph of the last 12 months, and how Brent compares with a year before.
  - *Gas has no world price*: US, Europe and LNG to Japan side by side.
  - "Through history" opens History at the price graphs.
- It has a link of its own (`?lens=energy&prices=1`), and the search finds it ("oil price", "Brent", "gas price").
- Every price has its date or month, so nobody takes it for a live one. "Live prices ↗" opens a market site, a plain link.
- Units: $ per barrel, and $ per MMBtu for gas, explained in the glossary.

## Data
- **`prices.json`**, yearly, a source of its own in the monthly data refresh: EIA (1859–1959), World Bank (from 1960),
  US consumer prices from the Bureau of Labor Statistics (from 1913). Before 1913: the estimates in the BLS's Handbook of
  1973, which do not change, so they are kept in the repository; scaled to meet the index in 1913.
- **`live/prices.json`**, the last 12 months of daily prices and the newest monthly ones. A small daily job of its own
  writes it beside the tanker positions, outside the versioned data.
- **When a fetch fails** or a price is missing, not a number or outside a sensible range, the last good file stays, with
  its dates. One source failing does not hold back the others. Negative prices are valid: WTI was below zero in April 2020.
- When the newest daily price is more than 14 days old the page says the prices are not up to date.
- When a file cannot be loaded, the row, tile and graphs are left out and the rest of the page works; the Prices page says so.
- The World Bank's file moves to a new address each year (found: the address of 2025 stopped at December 2025). The job
  looks the address up and fails visibly when the newest month is more than 70 days old.

## Colours
Oil keeps its green. Gas red stands for gas as a whole, so the three markets have colours of their own (blue, orange,
violet), one set per theme, checked for colour blindness. "At the time" and WTI are grey; the first is also dashed.

## Left to the builder (decided here)
- The oil graph starts in 1861. 1859 and 1860 ($16 and $9.59, hardly any oil sold) would be several hundred of today's
  dollars and flatten everything after; their tiles still show the prices.
- Straight scale from 0, not logarithmic.
- The graphs have a table view, as `ChartTable` gives other graphs.
- Credits in "About the data", the panels and docs/LICENSING.md.

## Settled while building
- The World Bank's file is CC BY 4.0 by its Data Catalog entry, so it may be used with credit.
- Inflation before 1913 is from the BLS's Handbook of Labor Statistics 1973. It was first copied from the Minneapolis Fed's
  page, which names no licence; all 55 figures are the same in the handbook, a U.S. government publication. 1864 is $166 in 2025 dollars, not the $171 of the mockup.
- EIA's yearly prices 1859–1959 never change, so they are kept in the repository instead of being fetched each month.
- The gas part of History has three tiles, one per market, that follow the year and the switch.
- The links to History stand beside the headings of the Prices page ("Since 1861 ›", "Since 1960 ›"), one for each fuel.
- The page compares the three gas markets within one month, the newest that all of them have.

## Changed after the user had seen it (26 December 2026)
- The price at the time is the main one: first tile, the green line, the tile at the top of History, and what the gas graph
  opens with. The price with inflation taken out comes second, grey and dashed.
- "Oil + gas" stands first in the filter of both views, and History opens with it.
- Facts, not explanations, about gas: the heading is "Gas" instead of "Gas has no world price", and a graph of the three
  prices over twelve months stands in place of the text.
- After a review for ease of use: the price tile in History leads to the graphs and has the US gas price too when both fuels
  are chosen; "Since 1861 ›" opens at the newest year; oil and gas together are counted in barrels of oil equivalent a day,
  as the graph does, not in TWh; MMBtu is spelled out under the gas graphs; "inflation", "TTF" and "oil cost" are found.
- On a phone the price tile stands in the first row of tiles, which the half-open panel shows. The line about the year of the
  production figures stands below the tiles, on every screen.

## Not included
Live prices, coal and other goods, fuel prices at the pump, prices in other currencies, forecasts, the value of trade
flows in dollars, prices on country pages.

## Done when
The known years are right (1864, 1931, 1974, 1980, 2008, 2020), the daily job has run twice on its own, and both pages
have been looked at in both themes, on a phone and on a desktop.
