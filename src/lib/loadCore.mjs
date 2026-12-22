/**
 * Downloads that survive a bad connection, for every data file of the app: a request is tried again at once
 * (`fetchRetry`), a file is downloaded once and shared – but a failed download is never remembered (`createLoader`),
 * and what is on screen keeps asking until it has its data (`keepTrying`). Plain JS; types in loadCore.d.mts.
 */

const DELAYS_MS = [500, 1500];
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

/** Worth another try: no connection, 429 or 5xx. Not a file that is missing (404 …) or a web page in its place. */
export const isTransient = (e) => (e?.status ? e.status === 429 || e.status >= 500 : !(e instanceof SyntaxError));

/** Runs `attempt` once more after each of `delays` as long as it fails with something worth another try. */
async function retry(attempt, delays) {
  for (let i = 0; ; i++) {
    try {
      return await attempt(i >= delays.length);
    } catch (e) {
      if (i >= delays.length || !isTransient(e)) throw e;
    }
    await wait(delays[i]);
  }
}

const httpError = (url, status) => Object.assign(new Error(`${url}: ${status}`), { status });

/**
 * fetch() that tries twice more when the network drops or the server has a temporary problem (429 / 5xx).
 * Other answers (404 …) are returned as they are; throws when the last attempt gets no answer.
 */
export function fetchRetry(url, init, { fetch = globalThis.fetch, delays = DELAYS_MS } = {}) {
  return retry(async (last) => {
    const r = await fetch(url, init);
    if (!last && isTransient(r)) throw httpError(url, r.status);
    return r;
  }, delays);
}

/**
 * `load(url, init?, parse?)` → the JSON file at `url`, downloaded once and shared by everyone who asks. Rejects when it
 * cannot be had (an error answer: with its `status`) – and forgets that, so the next call downloads again.
 */
export function createLoader({ fetch = (...a) => globalThis.fetch(...a), delays = DELAYS_MS } = {}) {
  const files = new Map();
  function load(url, init, parse = (v) => v) {
    if (files.has(url)) return files.get(url);
    // the body belongs to the attempt: a connection can drop in the middle of a file
    const p = retry(async () => {
      const r = await fetch(url, init);
      if (!r.ok) throw httpError(url, r.status);
      return r.json();
    }, delays).then(parse);
    files.set(url, p);
    p.catch(() => { if (files.get(url) === p) files.delete(url); });
    return p;
  }
  load.clear = (prefix = '') => {
    for (const url of [...files.keys()]) if (url.startsWith(prefix)) files.delete(url);
  };
  return load;
}

/** `load(id)` for every id → what came, and the first error worth another try (a file an id does not have is left out). */
export async function loadMap(ids, load) {
  const results = await Promise.allSettled(ids.map(load));
  const loaded = {};
  results.forEach((r, i) => { if (r.status === 'fulfilled') loaded[ids[i]] = r.value; });
  return { loaded, error: results.find((r) => r.status === 'rejected' && isTransient(r.reason))?.reason ?? null };
}

const FIRST_WAIT_MS = 5000;
const LONGEST_WAIT_MS = 60000;

/**
 * Runs `load` until it works: again after 5 s, 10 s … at most a minute, and as soon as the browser is online again.
 * `done(value)` once; `failed(error, again)` after each failure – `again` false when another try is pointless.
 * Returns a function that stops it (an effect's clean-up): nothing is reported after that.
 */
export function keepTrying(load, { done, failed } = {}, { setTimeout: setT = (f, ms) => setTimeout(f, ms), clearTimeout: clearT = (t) => clearTimeout(t), target = globalThis } = {}) {
  let stopped = false;
  let busy = false;
  let timer = null;
  let next = FIRST_WAIT_MS;
  const stop = () => {
    stopped = true;
    if (timer != null) clearT(timer);
    timer = null;
    target.removeEventListener?.('online', run);
  };
  async function run() {
    if (busy || stopped) return;
    busy = true;
    if (timer != null) clearT(timer);
    timer = null;
    let value;
    try {
      value = await load();
    } catch (e) {
      busy = false;
      if (stopped) return;
      const again = isTransient(e);
      if (again) {
        timer = setT(run, next);
        next = Math.min(next * 2, LONGEST_WAIT_MS);
      } else stop();
      failed?.(e, again);
      return;
    }
    if (stopped) return;
    stop();
    done?.(value);
  }
  target.addEventListener?.('online', run);
  run();
  return stop;
}
