/** The Quick guide for first-time visitors: its steps, and when it opens by itself. Tests in scripts/guide.test.mjs. */

export type GuideStepId = 'map' | 'search' | 'views' | 'panels';

/** `touch`: the same for a finger. What a step highlights is in styles.css, by its id (`data-guide` on the app). */
export const GUIDE_STEPS: { id: GuideStepId; title: string; text: string; touch: string }[] = [
  {
    id: 'map',
    title: 'The world’s oil & gas',
    text: 'Bigger circle = more output. Zoom in for fields, platforms and pipelines. Click anything to see its figures.',
    touch: 'Bigger circle = more output. Zoom in for fields, platforms and pipelines. Tap anything to see its figures.',
  },
  {
    id: 'search',
    title: 'Find anything',
    text: 'Search for a field, platform, company or country, and pick it to open it on the map.',
    touch: 'Search for a field, platform, company or country, and tap it to open it on the map.',
  },
  {
    id: 'views',
    title: 'Three maps',
    text: 'Fields & infrastructure: where it is produced. Countries & trade: who sells to whom. Emissions: flaring and greenhouse gases.',
    touch: 'Fields & infrastructure: where it is produced. Countries & trade: who sells to whom. Emissions: flaring and greenhouse gases.',
  },
  {
    id: 'panels',
    title: 'The figures behind the map',
    text: 'Explore has the totals and the largest fields. Companies shows who produces. Saved keeps what you star with ☆.',
    touch: 'Tap Explore for the totals and the largest fields, Companies for who produces, Saved for what you star with ☆.',
  },
];

/** What a link to something in the app has in its address (navCore), with the old names. Anything else, such as utm_source, is only tracking. */
const LINK_PARAMS = ['id', 'company', 'country', 'trade', 'year', 'tab', 'lens', 'browse', 'where', 'stats', 'focus', 'report', 'full', 'region', 'tour'];

/**
 * Only on a first visit to the plain front page: a link goes straight to what was shared.
 * `usedBefore`: null when the browser keeps nothing – then nobody could tell, and the guide would come back every time.
 */
export function opensByItself({ search, hash, usedBefore }: { search: string; hash: string; usedBefore: boolean | null }): boolean {
  if (usedBefore !== false || /map=/.test(hash)) return false;
  const params = new URLSearchParams(search);
  return !LINK_PARAMS.some((p) => params.has(p));
}
