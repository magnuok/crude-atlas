export function findDataRoot(roots: string[], options?: { fetch?: typeof fetch; rounds?: number[]; timeout?: number }): Promise<{ root: string; base: string }>;
