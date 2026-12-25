import { groupOf } from '../../shared/companyGroups.ts';
import { completeThrough } from '../lib/yearsCore.ts';
import type { CompaniesFile, Company } from '../types';

/** Shares of two members of a group in one field: percent, null where neither is known. */
const addShares = (a: number | null, b: number | null) => (a == null && b == null ? null : Math.min(100, (a ?? 0) + (b ?? 0)));

/**
 * The companies of several regions as one list, with every company merged into its group: "Equinor Energy
 * AS", "Equinor UK Limited" and "Equinor Canada" become one "Equinor". A field held by two members of a
 * group counts once, with their shares added.
 */
export function mergeCompanies(files: CompaniesFile[]): CompaniesFile {
  const merged = new Map<string, Company & { byField: Map<string, Company['fields'][number]>; years: Map<number, number>; cutoffs: string[] }>();
  for (const file of files) {
    for (const company of file.companies) {
      const g = groupOf(company.name);
      if (!g.id) continue;
      let m = merged.get(g.id);
      if (!m) {
        m = { id: g.id, name: g.name, short: g.name, equity12: 0, operated12: 0, remainingNet: 0, operatedFields: 0, fields: [], yearly: [], members: [], byField: new Map(), years: new Map(), cutoffs: [] };
        merged.set(g.id, m);
      }
      m.cutoffs.push(file.cutoff);
      m.equity12 += company.equity12;
      m.operated12 += company.operated12;
      m.remainingNet += company.remainingNet;
      if (!m.members!.includes(company.name)) m.members!.push(company.name);
      for (const row of company.yearly) m.years.set(row.y, (m.years.get(row.y) ?? 0) + row.oe);
      for (const f of company.fields) {
        const prev = m.byField.get(f.id);
        m.byField.set(f.id, prev ? { ...prev, share: addShares(prev.share, f.share), operator: prev.operator || f.operator } : { ...f });
      }
    }
  }
  const companies: Company[] = [...merged.values()].map(({ byField, years, cutoffs, ...c }) => {
    const fields = [...byField.values()].sort((a, b) => b.oe12 * (b.share ?? 0) - a.oe12 * (a.share ?? 0));
    return {
      ...c,
      fields,
      operatedFields: fields.filter((f) => f.operator).length,
      yearly: [...years.entries()].sort((a, b) => a[0] - b[0]).map(([y, oe]) => ({ y, oe })),
      yearlyThrough: completeThrough(cutoffs),
    };
  });
  return {
    cutoff: [...new Set(files.map((file) => file.cutoff))].join(' / '),
    note: [...new Set(files.map((file) => file.note))].join(' '),
    companies: companies.sort((a, b) => b.equity12 - a.equity12),
  };
}
