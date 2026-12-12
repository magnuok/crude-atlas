export type BrowseKind = 'fields' | 'discoveries' | 'facilities' | 'pipelines' | 'companies' | 'basins' | 'countries';
export type FacilityType = 'ships' | 'platforms' | 'onshore' | 'lng' | 'refinery' | 'terminal' | 'gasplant';
/** world | c:<ISO2> | b:<basin id> | view */
export type Where = string;
export interface BrowseFilters {
  hc?: 'oil' | 'gas';
  producing?: boolean;
  inService?: boolean;
}
export interface BrowseQuery {
  what: BrowseKind;
  where: Where;
  sort: string;
  type?: FacilityType;
  filters?: BrowseFilters;
  /** the map's bounds when Where = view was chosen */
  viewBox?: [number, number, number, number];
}
export interface BrowseFile {
  cols: Partial<Record<BrowseKind, string[]>>;
  [kind: string]: unknown;
}
export type BrowseRow = Record<string, any> & { id: string; name: string };

export const KINDS: { id: BrowseKind; label: string }[];
export const FACILITY_TYPES: { id: FacilityType; label: string }[];
export const SORTS: Record<BrowseKind, { key: string; label: string; dir: 1 | -1 }[]>;
export const TOP_LISTS: { id: string; label: string; q: Omit<BrowseQuery, 'viewBox'> }[];
export function rowsOf(file: BrowseFile | null, kind: BrowseKind): BrowseRow[];
export function inWhere(row: BrowseRow, where: Where, viewBox?: [number, number, number, number]): boolean;
export function listRows<T extends BrowseRow>(rows: T[], q: BrowseQuery): T[];
export function queryFromParams(params: URLSearchParams): BrowseQuery | null;
export function queryToParams(q: BrowseQuery): Record<string, string>;
