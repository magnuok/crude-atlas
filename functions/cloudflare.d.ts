/** What Cloudflare's runtime has beyond the browser's types, as far as these functions use it. */
interface RequestInit {
  cf?: { cacheTtl?: number; cacheEverything?: boolean };
}
interface CacheStorage {
  default: Cache;
}
declare class HTMLRewriter {
  on(selector: string, handler: object): this;
  transform(response: Response): Response;
}
declare module '*.wasm' {
  const module: WebAssembly.Module;
  export default module;
}
