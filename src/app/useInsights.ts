import { useEffect, useMemo, useState } from 'react';
import { HISTORY_EVENTS } from '../config/historyEvents';
import { loadTrade } from '../lib/data';
import { countryInsights, worldInsights, type Insight } from '../lib/insightsCore.ts';
import { keepTrying } from '../lib/loadCore.ts';
import { companiesInPlace, placeRows } from '../../shared/placeCore.ts';
import type { BrowseRow } from '../../shared/browseCore.ts';
import type { CompaniesFile, CountriesFile, CountryEmissionsFile, HistoryFile, LivePrices, TradeFile } from '../types';

interface Files {
  /** Insights is open */
  wanted: boolean;
  /** ISO3 of its country, and the code the fields use; null: the world */
  code: string | null;
  iso2: string | undefined;
  history: HistoryFile | null;
  historyError: string | null;
  countries: CountriesFile | null;
  countriesError: string | null;
  live: LivePrices | null | 'missing';
  emissions: CountryEmissionsFile | null | 'missing';
  /** null until the files of all regions are there */
  companies: CompaniesFile | null;
  /** the producing fields: what a company makes in one country */
  fields: BrowseRow[] | null | 'missing';
}

const there = <T,>(file: T | null | 'missing'): T | null => (file === 'missing' ? null : file);

/** The takeaways for the world or a country, from the files the other pages use; `loading`: more may come. */
export function useInsights({ wanted, code, iso2, history, historyError, countries, countriesError, live, emissions, companies, fields }: Files): { insights: Insight[]; loading: boolean } {
  const [trade, setTrade] = useState<TradeFile | null | 'missing'>(null);
  useEffect(() => {
    if (!wanted || trade) return;
    return keepTrying(loadTrade, {
      done: setTrade,
      failed: (error, again) => {
        console.error('Unable to load trade flows', error);
        if (!again) setTrade('missing');
      },
    });
  }, [wanted, trade]);
  /** the companies with what they make in the place; null: not known (yet) */
  const placed = useMemo(() => {
    if (!wanted || !companies || (code && (!iso2 || !Array.isArray(fields)))) return null;
    const rows = code ? placeRows(fields as BrowseRow[], { where: `c:${iso2}` }) : null;
    return companiesInPlace(companies.companies, rows).map((x) => ({ name: x.c.short, equity: x.equity }));
  }, [wanted, companies, code, iso2, fields]);
  const insights = useMemo(() => {
    if (!wanted) return [];
    const data = { history, trade: there(trade), live: there(live), countries, emissions: there(emissions), companies: placed };
    return code ? countryInsights(data, code, HISTORY_EVENTS) : worldInsights(data, HISTORY_EVENTS);
  }, [wanted, code, history, trade, live, countries, emissions, placed]);
  const loading = (!history && !historyError) || (!countries && !countriesError) || !trade || !live || !emissions || !companies || (!!code && !!iso2 && !fields);
  return { insights, loading };
}
