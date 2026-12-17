# Country report and status line – plan

Spec: `docs/superpowers/specs/2026-12-17-country-report-status-design.md`.
Tests: `node --test scripts/*.test.mjs`. Build: `npm run build`.

1. **reportCore** (`src/lib/reportCore.mjs` + `.d.mts`, `scripts/report.test.mjs`, test first)
   * `countryReport(fields, discoveries, {year})` – total, producing/other counts, fields by size with share,
     operators and basins with share, oldest/newest producing (by `start`), started in the last 5 years,
     latest discovery (fields' and discoveries' `disc`).
   * `historyOf(series, worldOfFrom?)` – yearly `{year, oil, gas}` since the first non-zero year;
     `peakYear(rows)` – the year with the most oil + gas.
   * `reportLead(name, report, kboed)` – the lead sentence.
2. **statusCore** (`src/lib/statusCore.mjs` + `.d.mts`, `scripts/status.test.mjs`, test first)
   * `statusParts({producing, kboed, tankers, aisAt, now})` – the line's parts; `ago(ms)` – "2 h ago".
3. **CountryReport** component (`src/components/CountryReport.tsx`) – head, tabs, the three tabs; the chart with
   recharts (stacked areas oil/gas).
4. **App** – `report` state from `?report=`, in the URL (navCore), opened from PlaceSummary (country place)
   and the country chip; history and browse loaded while it is open; Esc/back closes; *Show on map*.
5. **StatusLine** component and its place beside the legend (desktop, panel closed, not touring).
6. Styles, README, browser check (desktop and phone), push.
