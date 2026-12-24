# CO₂ storage worldwide – design

Follows the CO₂ storage layer for the North Sea ([design](2026-12-23-co2-storage-design.md)), which has only the UK,
Norway, Denmark and the Netherlands.

## Why
Oil and gas companies store CO₂, or pump it into oil fields to get more oil out, on every continent but Africa and
Antarctica today. The atlas shows this only in the North Sea. In the owner's words, it should hold "data related to oil
and gas. Not everything else."

## Goals
* The world map shows where the oil and gas industry puts CO₂ underground, and how much.
* Storage and oil recovery are never mistaken for each other.
* Each figure says what it measures, for which year, and who says so.

## What belongs here
A project is shown when **the CO₂ goes into an oil or gas field, or comes from producing or processing oil and gas**, and
it has a figure from 2022 or later. That gives 42 projects outside Norway, in 11 countries:

| | Projects |
|---|---|
| **Storage** (14) | USA: 30-30, Barnett RDC 1, Campo Viejo, Dark Horse, Red Hills, Shute Creek, SPG Bowie. Canada: Quest, Glacier. Australia: Gorgon, Moomba. Qatar LNG. Ravenna (Italy). Enping 15-1 (China) |
| **Oil recovery** (28) | USA: Denver Unit, Hobbs, Seminole, West Seminole, Seminole East, North Burbank, Farnsworth, Camrick, Booker, West Ranch, Rangely, Otsego. Canada: Weyburn-Midale, Clive. Santos Basin (Brazil). Croatia (Ivanić, Žutica). Szank (Hungary). China: Shengli, Jilin, Daqing, Huabei, Liaohe, Tuha, Xinjiang, Karamay, Yanchang. 'Uthmaniyah (Saudi Arabia). Al Reyadah (Emirates) |

Left out:
* Ethanol plants (Blue Flint, Red Trail, Decatur), coal (Beulah, Aquistore), geothermal (Carbfix, Ngawha), CO₂ taken from
  the air or bound in rock (Orca, Mammoth, Hajar, Moringa), and the Otway research site.
* ExxonMobil's company total: it is not a place, and covers sites that are listed on their own.
* Projects that ended before 2022, such as In Salah.

SPG Bowie stays only if its plan at the US environment agency confirms that its CO₂ comes from oil or gas.

## Not included
* Planned projects, licence areas outside the North Sea, and estimates of storage capacity.
* A world total: the figures measure different things.
* Changes to the North Sea sites. The register also has yearly tonnes for Sleipner and Snøhvit, easy to add later.

## What the user sees
**One more kind in the *CO₂ storage* layer: *Oil recovery*.** Same colour, because it is CO₂ going underground, but a
diamond where storage has a circle. The new projects are markers without an area, visible from the world view. The legend
gets the line *Pumped into oil fields*, and the hint "North Sea" on the switch goes.

**The list in the Emissions panel**: storing first, then oil recovery, then permitted, each with the largest on top. At
most ten of each; the rest are counted in a line ("+ 18 more, zoom in to see them").

```
CO₂ storage here
● Gorgon          Storing        1.3 Mt in 2024
● Quest           Storing        886 kt in 2025
◆ Santos Basin    Oil recovery   19.6 Mt in 2025
◆ Denver Unit     Oil recovery   6.8 Mt in 2024
○ Endurance       Permitted
```

**The fact box**

```
CO₂ STORAGE · US
Denver Unit                                  Oil recovery
6.8 Mt in 2024      32.2 Mt since 2016
[bars: Mt a year, 2016 to 2024]
CO₂ is pumped into the field to get more oil out.
The figure is the CO₂ that stayed underground.
CO₂ from       pipeline in the Permian Basin, and reused CO₂
Operator       Occidental
Field          Wasson
Source         London Register of Subsurface CO₂ Storage ↗
```

* What the figure measures, in one sentence:

| The register says | The fact box says |
|---|---|
| net stored, or reported to the EPA | The figure is the CO₂ that stayed underground. |
| injected or received | The figure is the CO₂ pumped down. The source does not say how much came back up with the oil. |
| not stated | The source does not say whether all of it stayed underground. |

* Where a source confirms that the CO₂ is taken from natural underground deposits, one more sentence says so, with a link.
* Some operators publish only a total for several years, which the register spreads evenly. Those bars are fainter, and a
  line under the chart says which years.
* A year without a figure is a gap, never 0. The latest year is named everywhere, since it differs between projects.
* Search finds the projects by name, operator and field. A field's fact box is not changed.

## Data
**[The London Register of Subsurface CO₂ Storage](https://zenodo.org/records/23400216)**, Imperial College London: yearly
tonnes for 70 projects in 17 countries since 1996, with the CO₂'s origin, what each figure measures and its source. CC BY
4.0, so commercial use is fine with credit. A new edition comes about once a year; the monthly refresh asks Zenodo for the
latest one.

* It becomes a fifth part of the `storage` source, beside the four regulators. If it fails, its projects stay as last
  published and the build reports it.
* **A hand-kept list** holds what the register lacks: position, the field or plant in the atlas, a short name, and the
  origin of the CO₂ in plain words. Each position is taken from the linked field or plant, else from a public source named
  in the list.
* The list also names the projects left out, each with its reason. A project on neither list is not shown, and the build
  reports it, so new ones are judged by the rule above.
* Norway's three projects are skipped: the Norwegian Offshore Directorate's own data stays.
* A project whose latest figure is more than four years old is reported for review.

## Approaches
**What to show**
1. **Storage and oil recovery, clearly told apart (chosen by the owner).** Oil recovery is about 80 % of the CO₂ stored and
   the part closest to oil and gas. The North Sea design left it out; this changes that.
2. **Only storage.** Simpler, but Brazil, Saudi Arabia, the Emirates and most of China would be empty.
3. **Oil recovery only in the field's fact box.** A calmer map, but few would find it.

**Where the data comes from**
1. **The London Register and a hand-kept list (proposed).** One open source with figures for all countries.
2. **Each country's own regulator.** More detail, but only the USA, Canada and Australia publish enough, and the US permit
   database is offline.
3. **The IEA's project database.** Also has planned projects, but capacities instead of tonnes stored.

## Left to the builder
Names in the code, the diamond's size and outline (checked on both map themes and where markers crowd in Texas), and how
the yearly chart shares code with the monthly one. Tests cover the rule and both lists, an unknown project, the three
wordings, spread-out years, gaps, the list's order and limit, and a failed download. *About the data*, `README.md`,
`docs/DATA_SOURCES.md` and `docs/LICENSING.md` get the new source.
