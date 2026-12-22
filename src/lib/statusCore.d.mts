export function ago(ms: number): string;
export function statusParts(s: { producing: number | null; kboed: number; tankers?: number | null; aisAt?: string | null; now: number; compact?: boolean; official?: { oilKbd: number | null; gasBcm: number | null } | null }): string[];
