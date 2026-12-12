export interface CompanyGroup {
  id: string;
  name: string;
}
export const GROUPS: { id: string; name: string; match: RegExp }[];
/** The group a company name belongs to ("Equinor UK Limited" → { id: 'equinor', name: 'Equinor' }). */
export function groupOf(name: string): CompanyGroup;
