# Production marks – plan

Spec: `docs/superpowers/specs/2026-12-22-production-marks-design.md`.
Tests: `node --test scripts/*.test.mjs`. Build: `npm run build`.

1. **productionCore** (`src/lib/productionCore.mjs` + `.d.mts`, `scripts/production.test.mjs`, test first): the map
   expressions – radii, when a field shows its circle, fill opacity, name size and text, basin name sides. Tested by
   evaluating them with MapLibre's own style-spec.
2. **build-tiles**: mark parts (`sub`) on the tiles also for snapshots that lack it, non-producing phases included.
3. **layers.ts / basins.ts / MapView.tsx**: use 1; basins above the terminals so their names win.
4. **Legend, README**.
5. Browser check: overview, hubs, the Gulf, Permian, North Sea; dark and light; company in focus, filter, fields off, phone.
