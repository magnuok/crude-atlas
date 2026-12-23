/** Who a data source comes from, its licence and where to find it – for "About the data". */
export interface Credit {
  name: string;
  url?: string;
  licence?: string;
}

const EIA: Credit = { name: 'U.S. EIA International Energy Statistics', url: 'https://www.eia.gov/international/data/world', licence: 'public domain' };

/** Sources put together from several publishers, and those whose manifest entry carries no credit of its own. */
export const OWN_CREDITS: Record<string, Credit[]> = {
  countries: [EIA],
  'country-emissions': [
    { name: 'Global Carbon Project', url: 'https://zenodo.org/records/5569234', licence: 'CC BY 4.0' },
    { name: 'OSPAR Commission', url: 'https://odims.ospar.org/', licence: 'copyright waived' },
    { name: 'Climate TRACE', url: 'https://climatetrace.org/', licence: 'CC BY 4.0' },
  ],
  storage: [
    { name: 'Norwegian Offshore Directorate', url: 'https://factpages.sodir.no/storage', licence: 'NLOD 2.0' },
    { name: 'North Sea Transition Authority', url: 'https://www.nstauthority.co.uk/regulatory-information/carbon-storage/', licence: 'OGL v3' },
    { name: 'NLOG', url: 'https://www.nlog.nl/en' },
    { name: 'Danish Energy Agency', url: 'https://ens.dk/en/supply-and-consumption/licenses-exploration-and-storage-co2-including-environmental-consultation' },
  ],
  trade: [
    { name: 'Energy Institute Statistical Review of World Energy', url: 'https://www.energyinst.org/statistical-review' },
    { name: 'Natural Earth', url: 'https://www.naturalearthdata.com/', licence: 'public domain' },
  ],
  history: [EIA, { name: 'Our World in Data', url: 'https://ourworldindata.org/energy', licence: 'CC BY 4.0' }],
};
