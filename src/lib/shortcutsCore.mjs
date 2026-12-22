/** One-key shortcuts (not while typing, not with Ctrl/⌘/Alt). Plain JS; types in shortcutsCore.d.mts. */

export const SHORTCUTS = [
  { keys: '/', action: 'search', label: 'Search' },
  { keys: 'E', action: 'explore', label: 'Explore' },
  { keys: 'C', action: 'companies', label: 'Companies' },
  { keys: 'M', action: 'mine', label: 'Mine (saved and near me)' },
  { keys: 'F', action: 'full', label: 'Full page: open or close the panel as one' },
  { keys: 'L', action: 'layers', label: 'Layers' },
  { keys: 'T', action: 'tour', label: 'Start or end the tour' },
  { keys: '?', action: 'help', label: 'This list' },
];

const BY_KEY = new Map(SHORTCUTS.map((s) => [s.keys.toLowerCase(), s.action]));

export function shortcutAction(e) {
  if (e.inField || e.ctrlKey || e.metaKey || e.altKey) return null;
  return BY_KEY.get(String(e.key).toLowerCase()) ?? null;
}
