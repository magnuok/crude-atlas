import { niceName, niceText } from '../../shared/names.ts';
import { storedText } from '../../shared/storageCore.ts';
import { mediumLabel } from '../config/colors';
import type { BaseProps } from '../types';
import { emissionHover } from './emissionCircle.ts';

/** An object in two short lines: in the tip under the mouse, and in the lowered sheet on phones. */
export function featureText(p: BaseProps): { name: string; sub: string } {
  const kindLabel: Record<string, string> = {
    field: 'Field',
    discovery: 'Discovery',
    facility: 'Facility',
    pipeline: 'Pipeline',
    wellbore: 'Wellbore',
    licence: 'Production licence',
    flare: 'Gas flaring',
    emission: 'Emissions',
    storage: 'CO₂ storage',
  };
  let sub = kindLabel[p.kind] ?? p.kind;
  if (p.kind === 'field' && typeof p.oe12 === 'number' && p.oe12 > 0) sub += ` · ${p.oe12.toFixed(2)} MSm³ o.e. last 12 mo`;
  else if (p.kind === 'facility') sub += p.type ? ` · ${niceText(p.type).toLowerCase()}` : '';
  else if (p.kind === 'flare') sub = `Gas flaring · ${Number(p.latest ?? 0).toFixed(1)} million m³ in ${Number(p.from) + (Array.isArray(p.vols) ? p.vols.length : 1) - 1}`;
  else if (p.kind === 'emission') sub = emissionHover(p);
  else if (p.kind === 'pipeline') sub += ` · ${mediumLabel(String(p.medium ?? ''))} ${p.dimension ? `${p.dimension}"` : ''}`;
  else if (p.kind === 'storage') sub += ` · ${String(p.stage ?? '').toLowerCase()}${p.latest != null ? `, ${storedText({ latest: p.latest, year: p.year, typical: p.typical })}` : ''}`;
  else if (p.status) sub += ` · ${String(p.status).toLowerCase()}`;
  return { name: niceName(p.name), sub };
}
