export interface ShareTarget { id?: string; company?: string; where?: string; report?: string }
export function shareParams(target: ShareTarget): Record<string, string>;
export function shareUrl(base: string, target: ShareTarget): string;
export function shareTitle(name: string, sub?: string): string;
