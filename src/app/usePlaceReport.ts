import { useCallback, useMemo } from 'react';
import { rowsOf, type BrowseFile, type BrowseRow } from '../../shared/browseCore.ts';
import { dataBasis, officialProduction } from '../../shared/placeCore.ts';
import type { parseReportKey } from '../lib/reportCore.ts';
import type { CountriesFile, HistoryFile } from '../types';
import { REGION_SOURCES } from './boxes';

/** The numbers of the open report (a country or a basin); empty when none is open. */
export function usePlaceReport({ reportKey, allFieldRows, browseFile, countryData, historyData, historyError, iso2ByIso3 }: {
  reportKey: ReturnType<typeof parseReportKey>;
  allFieldRows: BrowseRow[] | null;
  browseFile: BrowseFile | 'missing' | null;
  countryData: CountriesFile | null;
  historyData: HistoryFile | null;
  historyError: string | null;
  iso2ByIso3: Map<string, string>;
}) {
  /** the report's place: a country's or a basin's rows */
  const inReport = useCallback((f: BrowseRow) => (reportKey?.kind === 'basin' ? f.basin === reportKey.id : f.country === reportKey?.id), [reportKey?.kind, reportKey?.id]);
  const reportFields = useMemo(() => (reportKey && allFieldRows ? allFieldRows.filter(inReport) : null), [reportKey, allFieldRows, inReport]);
  const reportDiscoveries = useMemo(() => (reportKey && browseFile && browseFile !== 'missing' ? rowsOf(browseFile, 'discoveries').filter(inReport) : []), [reportKey, browseFile, inReport]);
  const reportBasis = useMemo(() => {
    if (!reportFields) return '';
    const regions = [...new Set(reportFields.filter((f) => Number(f.oe12) > 0).map((f) => String(f.region ?? '')).filter(Boolean))];
    return regions.length ? dataBasis(regions, REGION_SOURCES).text : '';
  }, [reportFields]);
  const reportOfficial = useMemo(() => {
    if (reportKey?.kind !== 'country' || !countryData) return null;
    return officialProduction(countryData.countries.find((c) => iso2ByIso3.get(c.code) === reportKey.id), countryData.world);
  }, [reportKey?.kind, reportKey?.id, countryData, iso2ByIso3]);
  /** the report's production history: undefined while loading, null when the file has no series for it */
  const reportHistory = useMemo(() => {
    if (reportKey?.kind !== 'country') return null;
    if (historyError) return null;
    if (!historyData || !countryData) return undefined;
    const iso3 = [...iso2ByIso3].find(([, v]) => v === reportKey.id)?.[0];
    return (iso3 && historyData.countries.find((c) => c.code === iso3)) || null;
  }, [reportKey?.kind, reportKey?.id, historyData, historyError, countryData, iso2ByIso3]);
  return { reportFields, reportDiscoveries, reportBasis, reportOfficial, reportHistory };
}
