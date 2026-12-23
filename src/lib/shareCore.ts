/**
 * Share links: a short URL that opens one thing – a field, platform, pipeline, tanker, company, country or report –
 * on its own (the app flies there from ?id=, so no camera is needed).
 */

export interface ShareTarget { id?: string; company?: string; where?: string; report?: string }


/** The query of a share target: { id } | { company } | { where: 'c:NO' } | { report: 'NO' | 'b:permian' }. */
export function shareParams(target: ShareTarget): Record<string, string> {
  if (target.id) return { id: target.id };
  if (target.company) return { company: target.company };
  if (target.report) return { report: target.report };
  if (target.where) return { where: target.where };
  return {};
}

/** The link to share: `base` is the app's address (origin + path), without query or hash. */
export function shareUrl(base: string, target: ShareTarget): string {
  // "c:NO" and "b:permian" read better than c%3ANO – a colon is fine in a query
  const q = new URLSearchParams(shareParams(target)).toString().replace(/%3A/gi, ':');
  return q ? `${base}?${q}` : base;
}

/** The title a share sheet shows: "Johan Sverdrup – Field, Norway · Crude Atlas". */
export function shareTitle(name: string, sub?: string): string {
  return `${sub ? `${name} – ${sub}` : name} · Crude Atlas`;
}
