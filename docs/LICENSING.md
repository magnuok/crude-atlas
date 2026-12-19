# Licences – status before a commercial launch

Crude Atlas is free today. Before it charges money (Pro subscription, paid App Store app) every source must
allow commercial use. Status as of December 2026 – ✅ fine, ⚠️ to clarify, ❌ must change.

| Source | Used for | Licence | Commercial | Action |
|---|---|---|---|---|
| Sodir FactPages/FactMaps | Norway | NLOD 2.0 | ✅ | keep the credit |
| NSTA Open Data | UK | OGL v3 | ✅ | keep the credit |
| BOEM / BSEE | US Gulf | public domain | ✅ | – |
| OGIM v3.1 (EDF) incl. VIIRS flaring | plants, terminals, flaring | CC BY 4.0 | ✅ | keep the credit |
| Climate TRACE | emissions layer | CC BY 4.0 (fields marked "license restricted" in the API are not used) | ✅ | keep the credit (shown in the fact box and map credits) |
| Global Energy Monitor (GOGET/GOIT/GGIT, GOGET workbook reserves), OOGPs | GEM regions | CC BY 4.0 "unless otherwise noted" | ✅ | keep the citation; don't add GEM datasets marked NC (e.g. methane plumes) |
| Natural Earth | outlines | public domain | ✅ | – |
| Wikimedia Commons photos | fact boxes | per image (CC0/CC BY/CC BY-SA – Commons has no NC) | ✅ | author + licence are shown per image |
| OpenStreetMap / Protomaps | basemap at launch | ODbL / BSD / OFL | ✅ | `BASEMAP=protomaps` (DEPLOY.md step 4) |
| Inter font | UI | SIL OFL | ✅ | self-hosted since Dec 2026 (no Google Fonts → no IP addresses sent to Google) |
| BarentsWatch AIS | tankers in Norwegian waters | NLOD, "Data levert av BarentsWatch" | ✅ | credit shown in the tanker fact box |
| **CARTO basemaps** | basemap today | non-commercial only | ❌ | switch to Protomaps before launch (ready) |
| **Esri World Imagery** | satellite layer | Esri terms; the keyless endpoint is not cleared for commercial apps | ⚠️ | ready: set the `ARCGIS_KEY` secret (DEPLOY.md step 5) – keyed service is licensed for commercial apps, ~2 M tiles/month free |
| **Energy Institute Statistical Review** | trade flows (directly); history 1965–1979 (via OWID) | Site terms (energyinst.org/terms): documents from the site are for "information purposes and solely for the private use" of its users; any other use or reproduction is "expressly forbidden without the written permission of the EI". The Review itself welcomes quoting with attribution, but "extensive reproduction of tables" needs permission, and **S&P Global**-sourced data (the 2026 gas trade tables) may not be redistributed without S&P's authorisation | ⚠️ | for now (free phase): cited as EI asks – "Source: Energy Institute Statistical Review of World Energy <edition>" in the World energy panel and first in the map credits in World energy / History mode. Before charging: written permission from statisticalreview@energyinst.org before a commercial launch (email drafted Dec 2026); country production/consumption moved to U.S. EIA (public domain) in Dec 2026, and the history from 1980 too; gas trade likely needs a different source |
| **aisstream.io** | tankers worldwide | service is being shut down | ❌ | BarentsWatch (Norway, free) carries on alone – the script skips aisstream when its key is removed. Worldwide at launch: **Open Waters** (confirmed Dec 2026: Personal free, non-commercial, 50 vessels / 400°²; Fleet $49/mo – 500 vessels by MMSI/IMO; Region $99/mo – 2 000 vessels in 2 500°²; World $199/mo or $1 990/yr – unlimited; all paid plans commercial, 30-day trial; free commercial access for qualifying AIS-receiver contributors). `scripts/fetch-ais.mjs` already reads `AISSTREAM_URL`, so an aisstream-compatible endpoint is a configuration change |
| Danish Energy Agency | Denmark | public data, no licence stated | ✅ | name the source (decided Dec 2026) |
| **C-NLOER** | Newfoundland & Labrador offshore | public information; Hub layers say "for illustrative and reference purposes only", no licence stated | ⚠️ | name the source; ask the regulator before charging |
| **Alberta Energy Regulator** (ST39, ST53) | Canada: oil sands mines and in-situ schemes, monthly bitumen production | AER copyright: free to reproduce for non-commercial use with the AER named as the source; commercial reproduction or redistribution needs the AER's written permission | ⚠️ | named in the map credits, "About the data" and every oil sands field's note. Before charging: written permission from the AER (media@aer.ca) |
| **Agencia Nacional de Hidrocarburos (ANH)** | Colombia: monthly production per field ("producción fiscalizada") | Site terms ("Política de privacidad y condiciones de uso del sitio web ANH", 2014): content may be downloaded for personal, non-profit use with the ANH named as the source; reproduction or distribution for commercial purposes needs its prior written permission | ⚠️ | named in the map credits, "About the data" and every Colombian field's note. Before charging: written permission from the ANH |
| Railroad Commission of Texas (PDQ dump) | Texas: monthly production per lease | public information (Texas Public Information Act); free, no warranty, not an official record | ✅ | named in the map credits, "About the data" and every Texas field's note |
| Ministry of Energy and Energy Industries (MEEI), Trinidad and Tobago – Consolidated Monthly Bulletins | Trinidad and Tobago: monthly oil and gas production per company | Terms of Use: "For all purposes – commercial and otherwise – ONLY the statistics found at this website can be reproduced in its entirety, with an acknowledgement of the source of the data"; graphics may not be copied | ✅ | MEEI named in the map credits, the region's source and licence lines and every T&T field's note; only the statistics are used |
| Secretaría de Energía (SENER) – producción de hidrocarburos por pozo (datos.gob.mx) | Mexico: monthly production per well, summed per field | CC BY 4.0 | ✅ | SENER named in the map credits, the region's source and licence lines and every Mexican field's note |
| BC Energy Regulator (production, wells) + DataBC field boundaries | British Columbia: fields, monthly production, operators | BCER Open Data Licence (based on OGL-BC 2.0) / OGL-BC | ✅ | attribution "Contains information licensed under the BC Energy Regulator Open Data Licence" in the region's licence line and every BC field's note; don't suggest BCER endorsement |
| **ANP** | Brazil | "dados abertos", licence not stated on the pages read | ⚠️ | check dataset metadata on dados.gov.br |
| U.S. EIA International Energy Statistics | country production/consumption (World energy, Countries) | public domain (U.S. government) | ✅ | credited in the panel and map credits |
| Our World in Data | history before 1980 (from 1980: U.S. EIA, public domain) | CC BY 4.0 for OWID's own work; third-party data keeps its original terms | ⚠️ | follows the EI answer; Etemad & Luciani via The Shift Project: check its terms too |

Links to MarineTraffic / VesselFinder / Google Maps / Apple Maps are plain links (no data taken) – fine.
