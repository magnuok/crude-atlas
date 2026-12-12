/** "EDVARD GRIEG" → "Edvard Grieg"; names with lower case stay as they are */
export function niceName(v: unknown): string;
/** "IN SERVICE" → "In service" */
export function niceText(v: unknown): string;
/** "North Sea Midstream Partners [100.00%]" → "North Sea Midstream Partners" */
export function niceOperator(v: unknown): string;
/** Same name apart from case, spaces and punctuation */
export function sameName(a: unknown, b: unknown): boolean;
