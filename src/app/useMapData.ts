import { useCallback, useEffect, useState } from 'react';
import type { BrowseFile } from '../../shared/browseCore.ts';
import { resolveDataBase } from '../config/regions';
import { invalidateData, loadCompanies, loadCountries, loadSummary } from '../lib/data';
import { loadExtraSources, type ExtraSource } from '../lib/extras';
import { keepTrying, loadMap } from '../lib/loadCore.ts';
import { loadBasins, loadBrowse, loadTileIndex, type TileIndex, type TileProblem } from '../lib/tiles';
import type { BasinsFile } from '../map/basins';
import type { CompaniesFile, CountriesFile, Summary } from '../types';
import { ALL_REGION_IDS } from './boxes';

/** Loads a file of every region and keeps asking for those that did not come; `use` gets what there is so far. Returns the stop function. */
function keepLoadingRegions<T>(load: (region: string) => Promise<T>, use: (files: Record<string, T>) => void): () => void {
  let active = true;
  const stop = keepTrying(async () => {
    const { loaded, error } = await loadMap(ALL_REGION_IDS, load);
    if (active) use(loaded);
    if (error) throw error;
  });
  return () => { active = false; stop(); };
}

/** What the app loads at the start, and again when a data snapshot was rebuilt (`refresh`). */
export function useMapData() {
  /** Bumped when a data snapshot was rebuilt from Settings – everything derived from public/data reloads. */
  const [dataVersion, setDataVersion] = useState(0);
  // supplementary layer sources from the manifest; the user can switch each one off (layers.sources)
  const [extraSources, setExtraSources] = useState<ExtraSource[]>([]);
  useEffect(() => {
    loadExtraSources().then(setExtraSources).catch(() => setExtraSources([]));
  }, [dataVersion]);
  /** summary.json of every region – small, loaded at start (region statistics, country filter) */
  const [summaries, setSummaries] = useState<Record<string, Summary>>({});
  useEffect(() => {
    return keepLoadingRegions(loadSummary, setSummaries);
  }, [dataVersion]);

  // vector tiles + lookup files (scripts/build-tiles.mjs); the version is part of every URL
  const [tileIndex, setTileIndex] = useState<TileIndex | null>(null);
  const [basins, setBasins] = useState<BasinsFile | null>(null);
  useEffect(() => {
    if (tileIndex) return keepTrying(() => loadBasins(tileIndex), { done: setBasins });
  }, [tileIndex]);
  const [tileProblem, setTileProblem] = useState<TileProblem | null>(null);
  useEffect(() => {
    loadTileIndex().then((t) => {
      const ok = typeof t !== 'string';
      setTileIndex(ok ? t : null);
      setTileProblem(ok ? null : t);
    });
  }, [dataVersion]);
  // no data: look again now and then, and as soon as the connection is back
  useEffect(() => {
    if (tileProblem !== 'unreachable') return;
    let busy = false;
    const again = async () => {
      if (busy) return;
      busy = true;
      if (await resolveDataBase() && typeof (await loadTileIndex()) !== 'string') window.location.reload();
      busy = false;
    };
    const t = window.setInterval(again, 15000);
    window.addEventListener('online', again);
    return () => { window.clearInterval(t); window.removeEventListener('online', again); };
  }, [tileProblem]);
  const [countryData, setCountryData] = useState<CountriesFile | null>(null);
  const [countryDataError, setCountryDataError] = useState<string | null>(null);
  useEffect(() => {
    return keepTrying(loadCountries, {
      done: (data) => { setCountryData(data); setCountryDataError(null); },
      failed: (error, again) => {
        console.error('Unable to load country energy data', error);
        setCountryData(null);
        setCountryDataError(`Country energy data could not be loaded. ${again ? 'Trying again …' : 'Refresh the data snapshot and try again.'}`);
      },
    });
  }, [dataVersion]);

  const refresh = useCallback(() => {
    invalidateData();
    setDataVersion((v) => v + 1);
  }, []);
  return { dataVersion, refresh, extraSources, summaries, tileIndex, tileProblem, basins, countryData, countryDataError };
}

/** The browse index (tiles/lookup/browse.json), loaded the first time a list needs it: null while loading, 'missing' when the data has none. */
export function useBrowseFile(tileIndex: TileIndex | null, wanted: boolean) {
  const [browseFile, setBrowseFile] = useState<BrowseFile | 'missing' | null>(null);
  useEffect(() => {
    if (!wanted || !tileIndex || browseFile) return;
    return keepTrying(() => loadBrowse(tileIndex), { done: (f) => setBrowseFile(f ?? 'missing'), failed: (_, again) => { if (!again) setBrowseFile('missing'); } });
  }, [wanted, tileIndex, browseFile]);
  useEffect(() => setBrowseFile(null), [tileIndex]);
  return browseFile;
}

/** companies.json per region (equity per field) – loaded when the Companies tab or a company is opened. */
export function useCompanyFiles(wanted: boolean, dataVersion: number) {
  const [companyFiles, setCompanyFiles] = useState<Record<string, CompaniesFile> | null>(null);
  useEffect(() => {
    if (!wanted) return;
    return keepLoadingRegions(loadCompanies, setCompanyFiles);
  }, [dataVersion, wanted]);
  return companyFiles;
}
