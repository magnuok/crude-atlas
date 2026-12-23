/**
 * Which address the published data is read from: the data's own (R2) or, when a browser gets no answer there, the
 * mirror on the site's own address (functions/mirror/data). Tests in
 * scripts/dataRoot.test.mjs.
 */


/** Pause before each round over the addresses (ms). */
const ROUNDS_MS = [0, 1000];
/** A connection that hangs counts as no answer. */
const TIMEOUT_MS = 4000;

/** → { root, base } from the first of `roots` with a readable current.json; throws when none has one. */
export async function findDataRoot(roots: string[], { fetch: get = fetch, rounds = ROUNDS_MS, timeout = TIMEOUT_MS }: { fetch?: typeof fetch; rounds?: number[]; timeout?: number } = {}): Promise<{ root: string; base: string }> {
  let problem;
  for (const pause of rounds) {
    if (pause) await new Promise((res) => setTimeout(res, pause));
    for (const root of roots) {
      try {
        const r = await get(`${root}/current.json`, { cache: 'no-cache', signal: AbortSignal.timeout(timeout) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const { base } = await r.json(); // a host without the mirror can answer with its index.html: not JSON
        if (typeof base !== 'string' || !base) throw new Error('no data version');
        return { root, base };
      } catch (e) {
        problem ??= e;
      }
    }
  }
  throw problem ?? new Error('no data address');
}
