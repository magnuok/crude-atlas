export interface UnfinishedYear { y: string; months: number }
export function completeThrough(cutoffs: string[], now?: Date): number;
export function unfinishedYear(last: string | undefined, months: number, now?: Date): UnfinishedYear | null;
export function chartYears<T extends { t: string }>(rows: T[], unfinished: UnfinishedYear | null, volumes: boolean): T[];
