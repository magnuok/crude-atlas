/**
 * Which fields send oil or gas to the plants and terminals on land, read from the Norwegian Offshore Directorate's description of each
 * field ("Transport"). Nobody publishes how much each plant takes in per field, so the fact box lists the fields.
 */
const PLANTS = {
  // the Åsgard Transport System ends at Kårstø; Statpipe does not always (Oseberg's gas passes by)
  'no-facility-286169': /Kårstø|Åsgard Transport System/,
  'no-facility-286729': /Kollsnes/,
  'no-facility-364693': /Nyhamna/,
  'no-facility-286253': /Sture terminal/,
  'no-facility-286701': /Mongstad/,
};

/** Fields whose own text does not name the plant: plant → fields */
const BY_HAND = {
  // Brage says only "tied-back to Statpipe"; Bestla's gas is processed on Brage and goes "to Statpipe and further to the terminal at Kårstø"
  'no-facility-286169': ['no-field-43651'],
};

/** What was, or is not yet: "Until mid-2023, the gas was exported to …", "Future gas export is planned via …" */
const NOT_NOW = /\b(was|were|had|until|will|future|planned)\b/i;

/** [{ id, name, status, oe12, transport }] → plant id → the ids of its producing fields, largest first */
export function plantFeeds(fields) {
  const names = new Set(fields.map((f) => f.name));
  const feeds = new Map();
  for (const f of [...fields].sort((a, b) => (b.oe12 ?? 0) - (a.oe12 ?? 0))) {
    if (f.status !== 'Producing') continue;
    // "The Dvalin gas is exported via Polarled to the Nyhamna terminal", says Heidrun
    const others = (s) => { const name = /^The (.+?) gas\b/.exec(s)?.[1]; return name !== f.name && names.has(name); };
    const now = (f.transport ?? '').split(/(?<=\.)\s+/).filter((s) => !NOT_NOW.test(s) && !others(s)).join(' ');
    for (const [plant, named] of Object.entries(PLANTS)) {
      if (named.test(now) || BY_HAND[plant]?.includes(f.id)) feeds.set(plant, [...(feeds.get(plant) ?? []), f.id]);
    }
  }
  return feeds;
}
