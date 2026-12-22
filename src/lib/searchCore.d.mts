export function matchRank(key: string, query: string): number;
export function byScore(a: { score: number; name: string }, b: { score: number; name: string }): number;
export function mergeNearby<T extends { kind: string; name: string; sub: string }>(sorted: T[], centre: (r: T) => number[] | null): T[];
