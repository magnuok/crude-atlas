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
  'site-emissions': [
    { name: 'European Commission, Union Registry', url: 'https://climate.ec.europa.eu/areas-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en', licence: 'CC BY 4.0' },
    { name: 'UK National Atmospheric Emissions Inventory', url: 'https://naei.energysecurity.gov.uk/data/maps/emissions-point-sources', licence: 'OGL v3' },
  ],
  storage: [
    { name: 'Norwegian Offshore Directorate', url: 'https://factpages.sodir.no/storage', licence: 'NLOD 2.0' },
    { name: 'North Sea Transition Authority', url: 'https://www.nstauthority.co.uk/regulatory-information/carbon-storage/', licence: 'OGL v3' },
    { name: 'NLOG', url: 'https://www.nlog.nl/en' },
    { name: 'Danish Energy Agency', url: 'https://ens.dk/en/supply-and-consumption/licenses-exploration-and-storage-co2-including-environmental-consultation' },
    { name: 'London Register of Subsurface CO₂ Storage', url: 'https://zenodo.org/records/15147435', licence: 'CC BY 4.0' },
  ],
  trade: [
    { name: 'Energy Institute Statistical Review of World Energy', url: 'https://www.energyinst.org/statistical-review' },
    { name: 'Natural Earth', url: 'https://www.naturalearthdata.com/', licence: 'public domain' },
  ],
  prices: [
    { name: 'World Bank Commodity Price Data (Pink Sheet)', url: 'https://www.worldbank.org/en/research/commodity-markets', licence: 'CC BY 4.0' },
    { name: 'U.S. Energy Information Administration', url: 'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=F000000__3&f=A', licence: 'public domain' },
    { name: 'U.S. Bureau of Labor Statistics, consumer prices (via FRED)', url: 'https://fred.stlouisfed.org/series/CPIAUCNS', licence: 'public domain' },
    { name: 'U.S. Bureau of Labor Statistics, Handbook of Labor Statistics 1973 (consumer prices before 1913)', url: 'https://fraser.stlouisfed.org/title/handbook-labor-statistics-4025/handbook-labor-statistics-1973-499008', licence: 'public domain' },
  ],
  history: [EIA, { name: 'Our World in Data', url: 'https://ourworldindata.org/energy', licence: 'CC BY 4.0' }],
};
