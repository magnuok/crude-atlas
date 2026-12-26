import { useEffect, useState } from 'react';
import { loadLivePrices, loadPrices } from '../lib/data';
import { keepTrying } from '../lib/loadCore.ts';
import type { LivePrices, PricesFile } from '../types';

/** A price file, loaded the first time it is `wanted`. null while loading or waiting to try again, 'missing' when it is not published. */
function useFile<T>(wanted: boolean, load: () => Promise<T>): T | null | 'missing' {
  const [file, setFile] = useState<T | null | 'missing'>(null);
  useEffect(() => {
    if (!wanted || file) return;
    return keepTrying(load, {
      done: (f) => setFile(() => f),
      failed: (error, again) => {
        console.error('Unable to load prices', error);
        if (!again) setFile('missing');
      },
    });
  }, [wanted, file, load]);
  return file;
}

/** One price a year since 1859 (History). */
export const usePrices = (wanted: boolean): PricesFile | null | 'missing' => useFile(wanted, loadPrices);
/** The last year day by day (Countries & trade). */
export const useLivePrices = (wanted: boolean): LivePrices | null | 'missing' => useFile(wanted, loadLivePrices);
