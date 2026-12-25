/**
 * Which fields send their oil or gas to a plant or terminal, put together from any number of sources when the tiles
 * are built (scripts/build-tiles.mjs) and shown first in the plant's fact box.
 *
 * To add a source, add an entry to FEED_SOURCES: `rows({ plants, fields })` gives rows of
 *
 *   plant    id, { name, country }, or a list of them
 *   fields   list of: id, { name, country }, or { operator: RegExp, region } for all of an operator's fields
 *   from     { label, url }, or a list of them: who says so, shown under the list
 *   whole    true when the plant takes everything its one field sends to land: the fact box then shows the field's production
 *   note     a sentence for the fact box
 *
 * A script that fetches a region can instead write `fedBy: [field ids]` (and `fedFrom`) on the facility itself, as
 * scripts/fetch-sodir.mjs does. A row that no longer matches the data is reported by scripts/check-data.mjs.
 */
import { PLANT_FEEDS } from './plantFeedsList.mjs';

export { PLANT_FEEDS };

/** @type {{ id: string, rows: (world: { plants: any[], fields: any[] }) => any[] }[]} */
export const FEED_SOURCES = [
  { id: 'registers', rows: ({ plants }) => plants.filter((p) => p.fedBy?.length).map((p) => ({ plant: p.id, fields: p.fedBy, from: p.fedFrom })) },
  { id: 'by hand', rows: () => PLANT_FEEDS },
];

const plain = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const nameKey = (x) => `${x.country}|${plain(x.name)}`;
const say = (x) => (typeof x === 'string' ? x : `${x.name ?? x.operator} (${x.country ?? x.region})`);

/** id or { name, country } → the things it stands for */
function finder(things) {
  const byId = new Map(things.map((t) => [t.id, t])), byName = new Map();
  for (const t of things) byName.set(nameKey(t), [...(byName.get(nameKey(t)) ?? []), t]);
  return (x) => (typeof x === 'string' ? [byId.get(x)].filter(Boolean) : (byName.get(nameKey(x)) ?? []));
}

/**
 * plants [{ id, name, country, fedBy? }], fields [{ id, name, country, region, operator, status, oe12 }]
 * → fedBy: Map plant id → { ids: producing fields, largest first; from: [{ label, url }]; whole; note }, and
 *   problems: what the sources name but the atlas does not have, or has twice
 */
export function plantFields({ plants, fields }, sources = FEED_SOURCES) {
  const findPlant = finder(plants), findField = finder(fields);
  const problems = [], merged = new Map();

  const fieldsOf = (x, plant) => {
    if (x.operator) {
      const own = fields.filter((f) => f.region === x.region && x.operator.test(f.operator ?? ''));
      if (!own.length) problems.push(`${plant}: no field of ${say(x)}`);
      return own;
    }
    const found = findField(x);
    if (found.length !== 1) problems.push(`${plant}: ${say(x)} ${found.length ? `is ${found.length} fields` : 'is not in the atlas'}`);
    return found.length === 1 ? found : [];
  };

  for (const source of sources) {
    for (const row of source.rows({ plants, fields })) {
      for (const named of [row.plant].flat()) {
        const found = findPlant(named);
        if (found.length !== 1) {
          problems.push(`${say(named)} (${source.id}): ${found.length ? `is ${found.length} plants` : 'no such plant in use'}`);
          continue;
        }
        const plant = found[0].id;
        const producing = row.fields.flatMap((x) => fieldsOf(x, plant)).filter((f) => f.status === 'Producing');
        if (!producing.length) {
          problems.push(`${plant} (${source.id}): no producing field`);
          continue;
        }
        const m = merged.get(plant) ?? { fields: new Map(), from: [], whole: false, note: null };
        for (const f of producing) m.fields.set(f.id, f);
        for (const page of [row.from ?? []].flat()) if (!m.from.some((s) => s.url === page.url)) m.from.push(page);
        m.whole ||= row.whole === true;
        m.note ??= row.note ?? null;
        merged.set(plant, m);
      }
    }
  }

  const fedBy = new Map([...merged].map(([plant, m]) => [plant, {
    ids: [...m.fields.values()].sort((a, b) => (b.oe12 ?? 0) - (a.oe12 ?? 0)).map((f) => f.id),
    from: m.from,
    whole: m.whole && m.fields.size === 1,
    note: m.note,
  }]));
  return { fedBy, problems };
}
