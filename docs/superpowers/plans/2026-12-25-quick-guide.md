# Quick guide – plan

**Goal:** a four-step card that shows first-time visitors what the map is and where things are.
**Spec:** `docs/superpowers/specs/2026-12-25-quick-guide-design.md`.
**Checks:** `npm test`, `npm run typecheck`, `npm run lint`, `npx vite build`.

1. **guideCore** (`src/lib/guideCore.ts`, `scripts/guide.test.mjs`, test first): `GUIDE_STEPS: { id, title, text, touch }[]`
   (ids `map`, `search`, `views`, `panels`) and `opensByItself({ search, hash, usedBefore }): boolean`.
2. **Card** (`src/components/Guide.tsx`, `src/styles.css`): `Guide({ step, touch, onNext, onClose, onTour? })`; outlines by
   `[data-guide]` on `.app`; paper and ink, phone and desktop.
3. **App** (`src/app/useGuide.ts`, `src/App.tsx`): the step, when it is shown, Esc after the menus.
4. **Menu** (`MoreMenu`, `SettingsMenu`, `glossary.ts`): *Quick guide*. README.
5. **Browser**, desktop and phone, light and dark.

**Review focus**
* A shared link, a spot (`#map=`) or `?tour` as the first visit → no guide.
* Storage blocked → no guide, no crash.
* Esc with Layers or the map menu open → that closes, the guide stays.
* Search results opened during step 2 → not covered by the card.
* Opened from the menu in History, a report or a full page → the map comes back, then the guide.
