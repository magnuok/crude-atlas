export type ShortcutAction = 'search' | 'explore' | 'companies' | 'mine' | 'full' | 'layers' | 'tour' | 'help';
export const SHORTCUTS: { keys: string; action: ShortcutAction; label: string }[];
export function shortcutAction(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; inField?: boolean }): ShortcutAction | null;
