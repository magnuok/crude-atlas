/** A layer that several countries share: each is read on its own, and one that fails keeps what was last published. */

/** A country's features may shrink to this fraction of the published ones before its new data is rejected. */
const MIN_RATIO = 0.7;

/**
 * The countries together. One that failed, has one id twice or suddenly has far fewer features, keeps those of the last
 * published snapshot (`previous`) and is listed in `problems`; when every country failed the build fails.
 * @param {Record<string, {features?: any[], problems?: string[], error?: Error}>} results by country
 * @param {any[]} previous published features
 * @param {{one: string, many: string, partOf?: (f: any) => string}} noun what a feature is called in the messages, e.g. "an area",
 *   "areas"; `partOf`: the key in `results` a published feature belongs to, when that is not its country
 */
export function combineCountries(results, previous, { one, many, partOf = (f) => f.properties.country }) {
  const features = [], problems = [], failed = [];
  for (const [country, r] of Object.entries(results)) {
    const old = previous.filter((f) => partOf(f) === country);
    const n = r.features?.length ?? 0;
    const ids = (r.features ?? []).map((f) => f.properties.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    const why = r.error ? r.error.message
      : !n ? `no ${many}`
        : twice ? `${one} is listed twice: ${twice}`
        : old.length >= 5 && n < old.length * MIN_RATIO ? `${many} fell from ${old.length} to ${n}` : null;
    if (why) {
      failed.push(`${country}: ${why}`);
      problems.push(`${country}: ${why} (${old.length ? `keeps its last published ${many}` : 'nothing published before'})`);
      features.push(...old);
    } else {
      features.push(...r.features);
      problems.push(...r.problems.map((p) => `${country}: ${p}`));
    }
  }
  if (failed.length === Object.keys(results).length) throw new Error(`no country could be read – ${failed.join('; ')}`);
  return { features, problems };
}
