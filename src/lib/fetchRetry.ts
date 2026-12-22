const DELAYS_MS = [500, 1500];

/**
 * fetch() that tries twice more when the network drops or the server has a temporary problem (429 / 5xx).
 * Other answers (404 …) are returned as they are; throws when the last attempt gets no answer.
 */
export async function fetchRetry(url: string, init?: RequestInit): Promise<Response> {
  for (let i = 0; ; i++) {
    const last = i >= DELAYS_MS.length;
    try {
      const r = await fetch(url, init);
      if (last || (r.status !== 429 && r.status < 500)) return r;
    } catch (e) {
      if (last) throw e;
    }
    await new Promise((res) => setTimeout(res, DELAYS_MS[i]));
  }
}
