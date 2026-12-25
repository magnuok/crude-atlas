/**
 * The oldest browsers the app is built for (vite.config.ts). Vite's own list, but from 2021 instead of 2020: to do
 * without `a ||= b`, esbuild rewrites it with a helper variable it can forget to declare, and MapLibre 6 then
 * draws nothing, with a build that looks fine. scripts/buildTarget.test.mjs watches over it.
 */
export const TARGET = ['es2021', 'edge88', 'firefox79', 'chrome87', 'safari14'];
