/**
 * CO₂ storage: what the regulators' maps leave out, kept by hand. Every line has a link to an official source.
 *
 * HAND_SITES  sites that have no area in the maps (drawn as a marker)
 * LICENCES    names, holders and links the maps do not give, by licence number
 *
 * A site is 'Storing' only when an official source says that CO₂ is being injected.
 */
const NORSKPETROLEUM = 'https://www.norskpetroleum.no/en/environment-and-technology/carbon-capture-and-storage/';

export const HAND_SITES = [
  {
    id: 'no-storage-sleipner', country: 'NO', name: 'Sleipner', stage: 'Storing', since: '1996', at: [1.90699, 58.3667], // at the Sleipner A platform
    operator: 'Equinor Energy AS', field: { id: 'no-field-43457', name: 'Sleipner Vest' },
    note: 'The CO₂ comes from the fields’ own gas: it is separated from the gas on the platform and stored in the Utsira formation above the field.',
    credit: 'Norwegian Offshore Directorate', source: NORSKPETROLEUM,
  },
  {
    id: 'no-storage-snohvit', country: 'NO', name: 'Snøhvit', stage: 'Storing', since: '2008', at: [21.06762, 71.65718], // well 7121/4-G-4 H
    operator: 'Equinor Energy AS', field: { id: 'no-field-2053062', name: 'Snøhvit' },
    note: 'The CO₂ comes from the field’s own gas: it is separated at the Melkøya plant and piped back to be stored below the seabed.',
    credit: 'Norwegian Offshore Directorate', source: NORSKPETROLEUM,
  },
  {
    // Inaugurated on 18 September 2026 (EU agency CINEA). Becomes 'Storing' once an official source says that injection
    // has started (checked 23 December 2026: none found).
    id: 'dk-storage-greensand', country: 'DK', name: 'Greensand', stage: 'Permitted', granted: '2025-12-18', at: [5.35052, 56.65837], // the Nini field
    operator: 'INEOS E&P', partners: 'Harbour Energy, Nordsøfonden', field: { id: 'dk-field-nini', name: 'Nini' },
    note: 'A permit to store up to 2.4 million tonnes over 30 years in the emptied Nini West oil field. Shown as permitted until an official source confirms that storage has started.',
    credit: 'Danish Energy Agency', source: 'https://ens.dk/presse/energistyrelsen-godkender-foerste-co2-lager-i-danmark',
  },
];

const danishWorkProgramme = (id) => `https://ens.dk/media/${id}/download`;
/** Properties to add to a licence of the maps, by its number; `file` = the name of its map in the Danish offshore zip. */
export const LICENCES = {
  EL001: { name: 'Northern Lights', pipeline: { id: 'no-pipeline-762593', name: 'Øygarden → 31/5-A7 EOS' }, source: NORSKPETROLEUM },
  'P18-2': { name: 'Porthos (P18-2)', source: 'https://www.rvo.nl/sites/default/files/2024-03/Advies-SodM-op-CO2-opslagvergunning-reservoir-P18-2-Porthos-fase-2-vs2_0.pdf' },
  'P18-4': { name: 'Porthos (P18-4)', source: 'https://www.rvo.nl/sites/default/files/2021/12/Advies-SodM-op-CO2-opslagvergunning-reservoir-P18-4-Porthos-fase-2.pdf' },
  'C2023/01': { file: 'INEOS_1', operator: 'INEOS E&P (40 %)', partners: 'Wintershall Dea (40 %), Nordsøfonden (20 %)', source: danishWorkProgramme(5664) },
  'C2023/02': { file: 'TotalEnergies_1', operator: 'TotalEnergies (80 %)', partners: 'Nordsøfonden (20 %)', source: danishWorkProgramme(5665) },
  'C2023/03': { file: 'TotalEnergies_2', operator: 'TotalEnergies (80 %)', partners: 'Nordsøfonden (20 %)', source: danishWorkProgramme(5666) },
  'C2026/01': { operator: 'TotalEnergies Carbon Neutrality Danmark (65 %)', partners: 'Mitsui CCS (15 %), Nordsøfonden (20 %)', source: danishWorkProgramme(7709) },
};
