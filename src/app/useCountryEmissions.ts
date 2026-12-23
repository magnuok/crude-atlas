import { useEffect, useState } from 'react';
import { loadCountryEmissions } from '../lib/data';
import { keepTrying } from '../lib/loadCore.ts';
import type { CountryEmissionsFile } from '../types';

/**
 * country-emissions.json, loaded the first time it is `wanted` (a country, its report or a basin's fact box is open).
 * null while loading or waiting to try again, 'missing' when the published data does not have it.
 */
export function useCountryEmissions(wanted: boolean): CountryEmissionsFile | null | 'missing' {
  const [file, setFile] = useState<CountryEmissionsFile | null | 'missing'>(null);
  useEffect(() => {
    if (!wanted || file) return;
    return keepTrying(loadCountryEmissions, {
      done: setFile,
      failed: (error, again) => {
        console.error('Unable to load country emissions', error);
        if (!again) setFile('missing');
      },
    });
  }, [wanted, file]);
  return file;
}
