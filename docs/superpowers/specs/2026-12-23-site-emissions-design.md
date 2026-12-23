# CO₂ per site – design

Last of three parts from the December 2026 look at open emission and CO₂ storage data (first: country emissions;
second: CO₂ storage).

## Why
The atlas shows modelled emissions: one figure per refinery and one circle for a whole producing basin (Climate TRACE).
They can be far off. Mongstad stands at 3.1 Mt, the figure reported for it is 1.5 Mt. Norway's basins add up to about
43 Mt, while its reported offshore CO₂ is 9.3 Mt. In four countries the operators report CO₂ for each site, and the
figures are open.

## Goals
* Someone who opens a field, platform, gas plant, oil terminal or refinery in the UK, Norway, Denmark or the
  Netherlands sees how much CO₂ it emits, year by year, and who says so.
* *Emissions* shows those sites as circles in their real places, with the largest listed.
* Nothing is counted twice, and a reported figure is never mixed up with an estimate.

## Not included
* Methane: neither source has it per site. The country report keeps the countries' methane.
* CO₂ per barrel. One figure often covers several fields, so the sum would mislead.
* Sites that are not oil and gas: power stations, chemical and methanol plants, asphalt, ships, district heating. Also
  left out: compressor stations of the national gas grids.
* The USA (its data stops at 2023) and the EU's other refineries. Both can be added later in the same way.
* Emissions in the timeline, and any total for a company.

## What the user sees

**The fact box** of a site gets a section, *CO₂ emitted*:

```
CO₂ emitted
552 kt in 2025            +3 % vs 2024
[bars: kt a year, 2008 to 2025]
Reported by the operator and checked. CO₂ only, without methane. Covers the whole Gullfaks field area.
Source: EU emissions trading register
```

* **Norway and Denmark report per field**, sometimes for a group of fields (Ekofisk area, Balder and Ringhorne, Troll B
  and C). The section stands on the field. A platform there gets one line with the figure and a link to the field.
* **The UK and the Netherlands report per platform or platform group.** The section stands on the main platform. The
  others in the group get one line with a link, and the field lists its sites with the latest year.
* **Refineries, gas plants, oil terminals and LNG plants** get the section themselves. A refinery also says what
  Climate TRACE estimates, in one sentence, marked as an estimate.
* Each figure carries its own year: the UK's end in 2024, Denmark's 2025 figures come with the register's next edition.
* A reported 0 is shown as 0. A year without a figure is a gap, never 0.

**On the map**, in *Emissions*: a circle per site, in the colour used today, with an area that follows the tonnes.
Reported sites are solid; estimates elsewhere in the world are fainter, and the legend says which is which. A click opens
a fact box for the site with the same section and links to its field or platforms.

**In the panel**, *Largest emitters here* lists reported sites and estimates together, with *estimate* written beside
the latter. Below 1 Mt the list uses kt. One line says that the UK, Norway, Denmark and the Netherlands show reported CO₂
and the rest of the world estimates that include methane.

**What disappears:** in these four countries the basin circles, and each refinery estimate that has a reported figure. A
refinery without one keeps its estimate. A saved link to a replaced refinery opens the reported site. The world's total
in the panel falls by some tens of Mt, because Norway's estimate goes.

Search finds a site under its field, platform or plant as today; sites are not listed a second time.

## Data
One new layer source, `site-emissions`, rebuilt with the monthly refresh.

| Country | Source | What it gives | Licence |
|---|---|---|---|
| Norway, Denmark, Netherlands | EU emissions trading register, yearly workbook of verified emissions | tonnes a year per installation, 2008–2025; no positions | CC BY 4.0 |
| UK | National Atmospheric Emissions Inventory, point sources | tonnes a year per site with position and sector, 2005–2024; as carbon, times 44/12 | OGL v3 |

**A list kept by hand** ties each site to the atlas: source, the site's number there, and the field, platforms or plant
it belongs to. About 200 lines. It is needed because the register has no positions, names differ ("Gullfaksfeltet",
"Sole Pit Clipper"), and the UK list still uses names of ships that have left (Schiehallion is now Glen Lyon).

Rules:
* Only sites on the list are shown. A new or renamed site that looks like oil and gas is reported by the build for a
  person to add, and never guessed.
* A UK site with no sure platform is shown at the position the inventory gives, under the inventory's name, without a link.
* If a site's platform or field is gone from the atlas, the build says so and the site keeps its last position.
* Several lines for one plant in the UK list are added together (Fawley has two).
* The two sources fail separately, and so does each country. One that cannot be read keeps what was last published, and
  the run reports it.
* A country's estimates give way only once its reported sites are published.
* The UK workbook is 108 MB, so it is fetched only when a new edition is out.
* Sanity check: each country's offshore sites are compared with what it reports to OSPAR for the same year. More than
  15 % apart is reported for review.

Checked 23 December 2026, for 2024: UK 9.2 Mt against 9.0 reported to OSPAR, Norway 8.8 against 9.3, Denmark 1.09
against 1.07. The Netherlands will be further apart: its small platforms are below the register's limit, so the 15 % does
not apply there. In a first test by name, 83 of the UK's 92 offshore sites found their platform within 15 km.

## Approaches
**Where it appears**
1. **Fact boxes and map (chosen by the owner).** The map and the fact boxes agree, and nothing is counted twice.
2. **Fact boxes only.** Quicker, but *Emissions* would keep showing estimates that the fact boxes contradict.

**How sites are tied to the atlas**
1. **A list kept by hand (proposed).** Exact, and a person decides the odd cases. Costs a few lines when a site opens.
2. **Matching by name in every build.** No upkeep, but a renamed platform could silently get another one's emissions.

**How the data comes in**
1. **One new source beside Climate TRACE (proposed).** Either can fail without hurting the other.
2. **Build it into the Climate TRACE source.** One file less, but estimates and reported figures would share one fate.

## Left to the builder
Names in the code, circle sizes and the zoom at which small sites appear, how solid and faint circles are told apart on
both map themes, and how the chart shares code with today's. Tests cover reading both workbooks, carbon to CO₂, zero and
missing years, several lines for one plant, one country failing, replaced refineries and basins, a site without a
platform, and the world's total. *About the data*, `README.md`, `docs/DATA_SOURCES.md` and `docs/LICENSING.md` get the
new sources.
