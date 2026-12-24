# CO₂ storage – design

Second of three parts from the December 2026 look at open emission and CO₂ storage data (first: country emissions;
last: emissions per installation).

## Why
Oil and gas companies now store CO₂ under the same seabed they produce from, partly in emptied fields. The atlas
already draws Northern Lights' plant, pipeline and subsea wells, but nothing says that they store CO₂.

## Goals
* Someone looking at the North Sea sees where CO₂ is stored, where it is permitted and where companies are exploring.
* Every area says who runs it, what stage it is at and where the information comes from.
* For Northern Lights: how much has been stored, month by month.

## Not included
* Capture plants (cement, waste, power), CO₂ shipping, and CO₂ injected to produce more oil: this is an oil and gas atlas.
* Areas that are only applied for or offered in a round, and estimates of storage capacity.
* The USA and other countries: the EPA's list of sites stops at 2023. Can be added later as one more country.
  (Both this and oil recovery were taken up a day later: [CO₂ storage worldwide](2026-12-24-world-co2-storage-design.md).)
* A total for all storage. Only Northern Lights has monthly figures, so a sum would mislead.
* Storage in country reports and in the timeline.

## What the user sees

**A switch, *CO₂ storage***, on from the start in *Emissions* and off elsewhere, where it can be switched on under
*Also show*. Three stages, one colour:

| Stage | Meaning | On the map |
|---|---|---|
| Storing | CO₂ is being injected, according to an official source | filled area and a marker, visible from the world view |
| Permitted | the regulator has granted a storage permit | lighter fill and a hollow marker, from the world view |
| Exploring | a licence to look for storage | dashed outline with almost no fill, from region zoom |

* Colour: one that is easy to tell from the purple emission circles, the orange flares and the blue licences. CO₂
  pipelines take the same colour everywhere, and are drawn with this switch even when *Pipelines* is off.
* The map legend shows the three stages while the switch is on.
* Where a permitted site lies inside a licence, both are drawn and a click opens the site.

**The Emissions panel** gets a list under the emitters: storing first, then permitted, for the part of the map in view.
Exploration areas are counted in one line, not listed.

```
CO₂ storage here
● Northern Lights      Storing     252,304 t since Aug 2025
● Sleipner             Storing     since 1996
● Snøhvit              Storing     since 2008
○ Endurance            Permitted
○ Porthos (P18-2)      Permitted
+ 10 exploration areas
```

**The fact box**

```
CO₂ STORAGE · NO
Northern Lights (EL001)                      Storing
252,304 t stored since August 2025
[bars: tonnes a month, August 2025 to November 2026]
Operator       Northern Lights JV DA
Granted        11 January 2019
Injection well 31/5-A-7 AH
Pipeline       Øygarden → 31/5-A7 EOS
Source         Norwegian Offshore Directorate · fact page ↗
```

* Without published figures the chart and the tonnes are left out, never shown as 0. A month reported as 0 is a real 0.
* Sleipner and Snøhvit link to their fields and carry one sentence: the CO₂ comes from the fields' own gas. They have no
  storage licence of their own, so they are markers without an area. No tonnes are shown: only round "up to" figures are
  published, and Equinor has corrected Sleipner's downwards.
* Search finds storage by project name, licence number and operator ("Northern Lights", "EL001", "Porthos"). Links,
  stars and *Report a data error* work as for everything else on the map.

## Data
One new layer source, `storage`, writes `public/data/extra/storage/` and is rebuilt with the monthly refresh.

| Country | Source | What it gives | Licence |
|---|---|---|---|
| Norway | Sodir DataService: licences, monthly injection | EL001 and 10 active exploration licences, operator, dates; tonnes per month | NLOD 2.0 |
| UK | NSTA: carbon storage licences and sites | 24 licences; 4 permitted sites (Endurance, Hamilton, Hamilton North, Lennox) | OGL v3 |
| Netherlands | NLOG licence service, product CO2 | 5 permits (P18-2, P18-4, K14-FAFC, L04-A, L10-ALBE), 2 exploration licences in 18 areas; no operator | none stated; other NLOG data is CC0 |
| Denmark | Danish Energy Agency: map file per licence | 8 licences: INEOS, TotalEnergies (3), Gassum, Rødby, Havnsø, Thorning | none stated; credited, as for its oil and gas data |

**A short list kept by hand** holds what the maps leave out, each line with a link to an official source:
* Sleipner (since 1996) and Snøhvit (since 2008), from norskpetroleum.no.
* Greensand at the Nini field, permitted by the Danish Energy Agency in December 2025. It becomes *Storing* only once
  an official source confirms that injection has started.
* Project names the regulators do not give, such as Porthos for P18-2 and P18-4, and operators for the Danish offshore
  licences, from the agency's work programmes.

Rules:
* *Storing* comes from injection figures or a line in the list, never from a licence type alone.
* Expired and surrendered licences are left out.
* The four countries fail separately. If one regulator is down or has changed its data, that country keeps the areas
  last published and the build reports it; the other three are updated.
* A new Danish licence appears on the agency's page as a new file. If the build cannot read its holder, the area is
  shown without one and reported for review.

Checked 23 December 2026: Northern Lights' monthly figures add up to 252,304 t, the same as Sodir's own running total.

## Approaches
**Where it appears**
1. **A layer in *Emissions* (chosen by the owner).** Fits the map as it is and keeps oil and gas in front.
2. **Its own button beside *Emissions*.** Most visible and most work; puts storage on a par with oil and gas.
3. **Part of *Licences & blocks*.** Least work, but seen only when zoomed far in, among hundreds of petroleum licences.

**How the data comes in**
1. **One source for all four countries (proposed).** One set of stages, and a problem with storage data cannot hold back a
   country's fields and production.
2. **Add storage to each country's existing build.** Fewer files, but the stages would be decided in four places.

## Left to the builder
Names in the code, the exact colour (checked for colour blindness and on both map themes), marker size, how the injection
chart shares code with the flaring chart. Tests cover the reading of each source, the three stages, missing and zero
months, one country failing, and a click on a site inside a licence. *About the data*, `README.md`,
`docs/DATA_SOURCES.md` and `docs/LICENSING.md` get the new sources.
