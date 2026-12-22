export function isTransient(e: unknown): boolean;
export interface RetryOptions {
  fetch?: typeof globalThis.fetch;
  /** waits before the 2nd, 3rd … attempt (ms) */
  delays?: number[];
}
export function fetchRetry(url: string, init?: RequestInit, options?: RetryOptions): Promise<Response>;
export interface Loader {
  <T>(url: string, init?: RequestInit): Promise<T>;
  <F, T>(url: string, init: RequestInit | undefined, parse: (file: F) => T): Promise<T>;
  /** forget the files under `prefix` (default: all) */
  clear(prefix?: string): void;
}
export function createLoader(options?: RetryOptions): Loader;
export function loadMap<T>(ids: readonly string[], load: (id: string) => Promise<T>): Promise<{ loaded: Record<string, T>; error: unknown }>;
export interface KeepTryingEnv {
  setTimeout?: (f: () => void, ms: number) => unknown;
  clearTimeout?: (t: unknown) => void;
  /** where `online` events come from (the window) */
  target?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
}
export function keepTrying<T>(load: () => Promise<T>, told?: { done?: (value: T) => void; failed?: (error: unknown, again: boolean) => void }, env?: KeepTryingEnv): () => void;
