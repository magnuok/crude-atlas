# Deploying the data (Cloudflare R2) and the app

```
GitHub Actions ── monthly "Refresh data" ──▶ R2 bucket ◀── app (GitHub Pages now, Cloudflare Pages later)
  fetch sources → sanity checks → tiles      current.json → v<version>/…   reads current.json, then v<version>/…
```

* **Data**: `.github/workflows/data-refresh.yml` runs on the 3rd of every month (and on demand). It pulls the
  latest accepted snapshots from the bucket, rebuilds every source (a failing or suspicious source keeps its
  previous data), builds the vector tiles and uploads a new version folder; `current.json` is switched last,
  so the app never sees a half-uploaded version. The three newest versions are kept.
  When a source failed, the new version is still published, but the run ends **red** and its last step names the
  source, the reason and how old its data is. A source rejected by the sanity checks although its new data is right
  (look first): run the workflow with that source alone in `sources` and `force` on.
  **Production counted twice.** GEM often lists a project, licence block or whole oil company together with the fields
  inside it. The pairs found so far are rules in `scripts/overlaps.mjs`, applied by every refresh; the fields they name
  are pinned to GEM's own unit ids (`scripts/data/gem-ids.json`), so a rule survives GEM renaming a field. Before each
  publish `scripts/check-data.mjs` looks for new ones: a large field close to a project of the same operator. The data
  is published all the same, but the run ends **red** and names the field until someone has added it to
  `scripts/overlaps.mjs` (it is in the project's figure) or to `separate` in `scripts/data-check-baseline.json` (it is
  not) – then run `npm run data:gem-ids`, which a test asks for when it is forgotten.
  Two kinds are found by name instead (`scripts/basins.mjs`): an operator's unit inside the whole field, and a former
  operator's old estimate in a US state where GEM has newer figures for the same field (Louisiana, Pennsylvania,
  Wyoming). The check warns (`parts-over`) when a small field stands in the totals for parts producing far more.
  **Fields that do not produce.** GEM keeps a last figure for fields it lists as mothballed, abandoned or not started; they
  are shown and left out of the totals (`scripts/idleFields.mjs`). The check lists large recent ones nobody has looked up
  (`idle-field`): add them to `PRODUCES` or `IDLE_REVIEWED` there.
  **Large fields without an estimate.** `scripts/fieldFigures.mjs` holds published figures for them (oil capacity, gas
  production), each with its source, and GEM's estimates found wrong (`WRONG`); GEM's own figure is used again once it
  is as new.
* **App**: built with `VITE_DATA_URL=<public bucket URL>` it contains no data (~2 MB) and reads
  `<VITE_DATA_URL>/current.json` at start-up. Without `VITE_DATA_URL` (local development, forks) it uses
  `public/data` if there is one (`npm run data:pull`), else the published data of crudeatlas.app.
* **Cost**: inside the R2 free tier (10 GB storage, 1 M writes, 10 M reads per month, free egress). A version is
  ~0.1 GB compressed; a publish is ~13 000 writes; a typical map session 20–150 reads.

## One-time setup

### 1. Cloudflare R2
1. Bucket: `crude-atlas-data-dev` (created). Later a production bucket, e.g. `crude-atlas-data`.
2. **Public access** – bucket → *Settings* → *Public Development URL* → enable `r2.dev`. Note the URL
   (`https://pub-<id>.r2.dev`). Good for development (rate-limited); before launch, connect a custom domain
   under *Custom Domains* instead and use that URL.
3. **CORS** – bucket → *Settings* → *CORS policy* → add:
   ```json
   [
     {
       "AllowedOrigins": ["https://magnuok.github.io", "http://localhost:5173", "http://localhost:4173"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["range", "if-match", "if-none-match"],
       "ExposeHeaders": ["Content-Range", "Content-Length", "ETag"],
       "MaxAgeSeconds": 86400
     }
   ]
   ```
   Add the Cloudflare Pages / custom domain origin here when the app moves.
4. **API token** – R2 overview → *Manage R2 API Tokens* → *Create API token*: permission
   **Object Read & Write**, *Apply to specific buckets only* → `crude-atlas-data-dev`. Copy the
   *Access Key ID* and *Secret Access Key* (shown once).
5. Optional but recommended: *Billing* → notifications, so a usage spike is noticed (R2 has no hard cap).

### 2. GitHub repository settings
*Settings → Secrets and variables → Actions*:

| Kind | Name | Value |
|---|---|---|
| Secret | `R2_ACCESS_KEY_ID` | Access Key ID from step 1.4 |
| Secret | `R2_SECRET_ACCESS_KEY` | Secret Access Key from step 1.4 |
| Variable | `R2_ACCOUNT_ID` | `7c74c477742055dff359315029e45714` |
| Variable | `R2_BUCKET` | `crude-atlas-data-dev` |
| Variable | `DATA_URL` | the public bucket URL from step 1.2 – set it **after** the first successful publish |

### 3. First publish
*Actions → Refresh data → Run workflow* (sources `all`). The first run finds no data in the bucket and
starts from the published data of crudeatlas.app. Check that `<DATA_URL>/current.json` opens in a browser,
then set the `DATA_URL` variable; the next deploy builds the app without bundled data.

From a computer instead: `R2_ACCOUNT_ID=… R2_BUCKET=… R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… npm run data:publish`
(after `npm run data:tiles`). `node scripts/r2.mjs publish --dry-run` shows what would be uploaded.

### 4. Background map: CARTO now, Protomaps at launch
The app uses **CARTO** (Positron / Dark Matter) until the repository variable `BASEMAP` says otherwise. CARTO's
basemaps are free for **non-commercial use only**, so switch before the app is launched commercially (paid
plans, App Store). Everything for the switch is ready:

1. *Actions → Basemap → Run workflow* (see below; ~30–90 min, from then on ~$2/month in R2).
2. Check that `<DATA_URL>/basemap/current.json` opens in a browser.
3. *Settings → Secrets and variables → Actions → Variables*: `BASEMAP` = `protomaps`.
4. *Actions → Deploy → Run workflow* (or push to main). From now on the Basemap workflow also refreshes
   the map every quarter; before step 3 it only runs when started by hand.

Rolling back = delete the variable (or set it to `carto`) and redeploy.

**The Basemap workflow** streams the whole Protomaps planet build (OpenStreetMap, zoom 0–15 –
streets, buildings and place names down to street level, at least as detailed as the former CARTO map) into
the bucket as `basemap/planet-<build>.pmtiles` (~120–140 GB; rclone, nothing is stored on the runner), copies
the Noto fonts and sprites to `basemap/assets/`, then writes `basemap/current.json` and deletes older archives.
The app reads that file at start-up (`src/map/basemap.ts`) – no rebuild of the app is needed. Until it exists,
or if the archive cannot be read, the map shows simple land and water from the Natural Earth outlines. The
workflow repeats every quarter. Same secrets/variables as the data refresh; the existing CORS policy
(GET/HEAD, `range`) already covers it. A run takes roughly 30–90 minutes.

**Cost** (R2, beyond the free tier of 10 GB storage and 10 M reads a month): storage $0.015/GB-month ≈
**$2/month** for the planet; egress is free; every map tile a browser loads is one read ($0.36 per million
beyond the free 10 M – a typical session loads 100–300 tiles, so ~50 000 sessions a month fit in the free reads).
If traffic grows a lot, a Cloudflare Worker in front of the archive can serve and cache tiles at the edge
(Protomaps documents this).

Local development without a bucket: `VITE_BASEMAP_URL=<any .pmtiles URL> npm run dev`, e.g. a Protomaps
daily build (`https://build.protomaps.com/<YYYYMMDD>.pmtiles` – fine for testing, not for production traffic).

Licences: OpenStreetMap data (ODbL – the credit "© OpenStreetMap" is in the map attribution and must stay),
Protomaps schema/styles (BSD/CC0), Noto fonts (OFL). All free for commercial use.

### 5. Satellite layer: ArcGIS key
The satellite button uses Esri World Imagery. Without a key it reads Esri's old keyless endpoint, which is
not cleared for commercial apps. For launch:
1. Create a free account at <https://location.arcgis.com> (ArcGIS Location Platform).
2. Developer dashboard → *API keys* → *New API key*: privilege **Basemaps** only; under *Referrers* add the
   app's origins (e.g. `https://crudeatlas.app`, `https://magnuok.github.io`, `http://localhost:5173`) so the
   key – which is visible in the browser – cannot be used elsewhere. Set an expiry reminder if the dashboard
   asks for one (keys can expire; a new key = update the secret and redeploy).
3. GitHub → *Settings → Secrets and variables → Actions → Secrets*: `ARCGIS_KEY` = the key. Redeploy.
4. Open the app, switch to satellite and check that imagery **and** the place-name overlay load (the
   overlay's keyed URL – `ibasemaps-api.arcgis.com/…/Reference/World_Boundaries_and_Places` – is not in
   Esri's examples; if only it fails, tell us and it is moved to Esri's labels service).

Cost: tile usage beyond the free tier (Esri's pricing page: ~2 M tiles/month free, then ~$0.15 per 1 000 tiles –
check the current figures). A satellite session loads a few hundred tiles. Set a usage alert in the dashboard.
Attribution "Powered by Esri" + imagery providers is shown in the map credits and must stay.

### 6. Own domain: crudeatlas.app on Cloudflare Pages, data on data.crudeatlas.app
`.app` domains only work over HTTPS (browsers enforce it); Cloudflare provides the certificates.

**a. Data bucket on its own domain** (replaces the rate-limited `r2.dev` URL)
1. R2 → bucket → *Settings* → *Custom Domains* → *Connect Domain* → `data.crudeatlas.app`. Wait until it
   shows *Active*.
2. Same page → *CORS policy* → add the new origins (keep the old ones until GitHub Pages is switched off):
   ```json
   "AllowedOrigins": ["https://crudeatlas.app", "https://www.crudeatlas.app", "https://magnuok.github.io",
                      "http://localhost:5173", "http://localhost:4173"]
   ```
3. Check that `https://data.crudeatlas.app/current.json` opens in a browser.

**b. API token for the deploy**
1. *Manage account* → *Account API tokens* → *Create a token*: *Entire Account*, permission
   **Developer Platform → Pages → Edit**, no IP filter. Copy the token.
2. GitHub → *Settings → Secrets and variables → Actions*:
   * Secret `CLOUDFLARE_API_TOKEN` = the token
   * Variable `CF_PAGES_PROJECT` = `crude-atlas`
   * Variable `SITE_URL` = `https://crudeatlas.app`
   * Variable `DATA_URL` = `https://data.crudeatlas.app` (replaces the `r2.dev` URL)

**c. First deploy and the domain**
1. *Actions → Deploy to GitHub Pages → Run workflow*. With `CF_PAGES_PROJECT` set, the workflow builds for the
   domain root and deploys to Cloudflare Pages instead (creating the project on the first run); the GitHub
   Pages jobs are skipped. The site is then on `https://<project>-<suffix>.pages.dev` (here `https://crude-atlas-5np.pages.dev`; the
   suffix is added when the plain name is taken).
2. *Workers & Pages* → `crude-atlas` → *Custom domains* → *Set up a custom domain* → `crudeatlas.app`, then
   again for `www.crudeatlas.app` (add a *Redirect Rule* www → apex if you like).
3. ArcGIS dashboard → the API key → *Referrers*: add `https://crudeatlas.app` (and `https://www.crudeatlas.app`).
4. Check: the map loads, satellite works, `https://crudeatlas.app` shows a padlock.
5. When all is well: GitHub → *Settings → Pages* → disable GitHub Pages, and remove `https://magnuok.github.io`
   from the CORS policy and the ArcGIS referrers.

**d. Visitor statistics**
*Workers & Pages → crude-atlas → Metrics → Web Analytics → Enable*. Cloudflare then adds its cookie-free beacon
to the served pages (it can take a little while after the next deploy). Fallback if that ever stops working:
copy the token from *Web Analytics → Manage site → JS snippet* into the variable `CF_BEACON_TOKEN` and turn the
automatic injection off – never both, or every visit is counted twice.

**When a browser cannot reach the data's address.** The app then reads the same files through the site's own
address: `functions/mirror/data/[[path]].js` passes `/mirror/data/…` on to `DATA_URL` (Cloudflare Pages only; it
is deployed with the site, nothing to set up). It is used only when `data.crudeatlas.app/current.json` fails or
gives no answer within 4 s, so normal visits cost no function calls. If neither address answers, a message at the
bottom of the map says so and the app looks again every 15 s and when the connection is back.

**A visit in the middle of a deploy.** The page can then name a style sheet or script that the nearest Cloudflare
location does not have yet. `public/assets/404.html` makes Pages answer 404 (not stored by browsers) for a missing
file under `/assets/`; without it the answer is the app's `index.html` with status 200, which browsers keep for hours.
The small script in `index.html` asks for the file again up to four times, then loads the page anew once.
The chart code is a file of its own, fetched once the page is idle or when the first chart is shown
(`src/components/Charts.tsx`): it keeps asking too, and offers to load the page again.

**Security headers.** The build writes `dist/_headers` (`scripts/headers.mjs`), which Cloudflare Pages sends with every
page: a Content-Security-Policy that lists every address the app may load from, https only for a year, and no other
site may show the app in a frame. **A new outside address in the app has to be added there**, or browsers block it on
the live site – not in `npm run dev`, which has no such headers. To see them locally: `npx wrangler pages dev dist`.

**e. Link previews for shared links**
`functions/index.js` is a Cloudflare Pages Function on `/`; `wrangler pages deploy dist` (the workflow) bundles the
`functions/` folder with the site, so there is nothing to set up. When a link-preview fetcher (Slack, Teams,
Messages, LinkedIn, WhatsApp, Facebook, X …) opens a shared link (`?id=`, `?company=`, `?report=`, `?where=`), it
gets the page with the title and description of that field, platform, company, country, basin or tanker; browsers
get the page untouched. It reads the published data (`DATA_URL` as a Pages environment variable, default
`https://data.crudeatlas.app`) and caches each preview for an hour. Try it after a deploy:
`curl -s -A Slackbot "https://crudeatlas.app/?id=no-field-26376286" | grep og:` – or locally with
`npx wrangler pages dev dist` after `npm run build`. GitHub Pages has no functions: there links get the generic card.

The picture of a preview is `functions/share-image.js` (`/share-image?id=…&v=<data version>`): a 1200 × 630 PNG
of the place on the map – CARTO's vector background map (the app's, in the dark colours of Ink), our fields, pipelines, platforms and bubbles,
the shared thing highlighted – with a card that names it (drawing in `shared/ogCore.mjs`, made into a PNG by
resvg/WebAssembly, font Inter from `public/share/`). Each picture is cached a week per place and
data version (`cacheKey` in `shared/previewCore.mjs`; other parameters in the address change nothing). Anything that cannot be drawn redirects to the generic `/og.png`. **A picture takes ~0.2–0.3 s of CPU.** On
Workers Free (10 ms) Cloudflare lets most of them through, but now and then one stops with error 1102. So the
preview (`functions/index.js`) draws the picture before it names it, tries once more if that fails, and names the
generic `/og.png` if it still fails (for five minutes, then it tries again): a preview never shows a broken
picture, but the first preview of a link waits for its picture (~2–3 s). The Workers Paid plan (*Workers & Pages →
Plans*, $5/month) removes the failures.

Rolling back = delete the `CF_PAGES_PROJECT` variable and redeploy (GitHub Pages again; set `DATA_URL` back if
the old domain is still wanted).

## Operating
* The monthly run builds the group `scheduled` (every source except those marked `manual` in
  `scripts/sources.mjs`). **Trade flows (Energy Institute) are yearly and by hand**: the EI blocks downloads
  from cloud servers and gates new editions behind a form. When a new Statistical Review is out (late June):
  download `EI-Stats-Review-ALL-data.xlsx` from energyinst.org, upload it in the Cloudflare dashboard to the
  bucket as `inputs/ei/EI-Stats-Review-ALL-data-<edition>.xlsx` (e.g. `…-2026.xlsx`), then *Run workflow*
  with sources `trade`. The run pulls `inputs/` into `.cache/` and the newest edition there is used.
* A publish stops when `public/data` lacks a source that the live data has (the version would take it off the map). A
  source that was removed from `scripts/sources.mjs` (or has `enabled: false`) leaves the data with the next run.
* rclone (`basemap.yml`) and wrangler (`deploy.yml`) are pinned to one version; the comments there say how to update.
* Re-run a single source: *Run workflow* with e.g. `br` or `ogim flaring`; `force` accepts a snapshot that
  fails the sanity checks (e.g. after a national source took countries away from a GEM region).
* Roll back: edit `current.json` in the bucket to point at an older `v…` folder (the last three are kept). The next
  refresh then starts from that version's snapshots.
* The data is not in git. Every version folder holds the source snapshots it was made from (`snapshot.tar.gz`, about 20 MB):
  `npm run data:pull` brings those of the live version to a local checkout, without keys. With the R2 variables set it
  also brings the files provided by hand (`inputs/`).

## Oil and gas prices

Two files, both without a key or an account at the sources:

* `prices.json`, one price a year since 1859, is the source `prices` of the monthly refresh (`scripts/fetch-prices.mjs`).
* `live/prices.json`, the last year day by day, is written by `.github/workflows/prices.yml` twice a day
  (`scripts/fetch-live-prices.mjs`), outside the versioned data. It needs only the R2 settings above.

**The first time**, after the code is on `main`: *Actions → Refresh data → Run workflow* with sources `prices`, and
*Actions → Oil and gas prices (daily) → Run workflow*. Until then the app shows no prices; the rest is as before.

A run that fails still publishes what it got; the step *Fetch the prices* says what is missing. A source that failed keeps
its last prices, with their dates. The run also fails when a source has stood still for too long (daily prices 14 days,
monthly ones 70): the source has probably moved. Locally: `node scripts/fetch-live-prices.mjs` writes `public/data/live/`.

## Live tankers (AIS)

The *Tankers* layer reads `live/ais/vessels.json` (and `tracks.json` when tracks are shown) from the bucket –
outside the versioned data, so it can change every few hours without a new data version.
`.github/workflows/ais.yml` is started every 30 minutes by a small Cloudflare Worker (below; GitHub's own
schedule is the fallback: every 15 minutes while the repository is public, every 4 hours when it is private). A run downloads
the previous run (`node scripts/r2.mjs pull-live`), reads
BarentsWatch and/or listens to aisstream.io for 4 minutes (`scripts/fetch-ais.mjs`), keeps the oil & gas tankers,
records their calls at loading sites and uploads the result (`push-live`, cached for 2 minutes). It needs the R2
settings above plus at least one AIS source:

| Kind | Name | Where to get it |
|---|---|---|
| Secret | `AISSTREAM_API_KEY` | free account at [aisstream.io](https://aisstream.io) → API keys. Worldwide, from volunteer coastal receivers: good near coasts and ports, gaps far offshore. |
| Secret | `BARENTSWATCH_CLIENT_ID` | [BarentsWatch](https://www.barentswatch.no/minside/) → *My page* → API clients → new client of type **AIS**. Norwegian waters incl. the shelf (the Coastal Administration's base stations and satellites) – this is where the shuttle tankers are. |
| Secret | `BARENTSWATCH_CLIENT_SECRET` | the secret of that client |
| Variable (optional) | `AIS_MINUTES` | minutes to listen to aisstream.io per run (default 4) |

Without an AIS source the workflow skips (a few seconds). When no source delivers anything, the run fails and the
published files stay as they are, so the app's "AIS … ago" keeps telling how old the positions really are.

**Every 30 minutes: the Worker `workers/ais-cron`.** GitHub starts only a fraction of the scheduled runs a
workflow asks for (about 11 of 96 a day in December 2026), so tracks got a point every two hours or so. The
Worker starts the workflow itself (`workflow_dispatch`) at :04 and :34 every hour. One-time setup:

1. GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new
   token*. Name `crude-atlas-ais-cron`, expiration as long as you are comfortable with (a calendar reminder
   to renew it helps), *Repository access → Only select repositories* → `crude-atlas`, *Permissions →
   Repository permissions → Actions: Read and write* (nothing else). Copy the token.
2. On your own computer, in this repository:
   ```bash
   cd workers/ais-cron
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler deploy
   ```
   `secret put` asks for the token (paste it there, not in a file). `wrangler login` opens the browser for the
   Cloudflare account that holds the bucket. Without a local Node: Cloudflare dashboard → *Workers & Pages →
   Create → Worker*, paste `index.mjs`, then under *Settings* add the variables `REPO`, `WORKFLOW`, `REF`
   (as in `wrangler.toml`), the secret `GITHUB_TOKEN` and a cron trigger `4,34 * * * *`.
3. Check: GitHub → *Actions → Live tankers (AIS)* shows a `workflow_dispatch` run within 30 minutes. A failed
   start (expired token: 401, missing permission: 403) shows in the Worker's *Logs* in the Cloudflare
   dashboard; the GitHub schedule keeps running meanwhile.

To pause it: set `crons = []` in `wrangler.toml` and `npx wrangler deploy` again, or delete the Worker.

**Free-tier budget.** Every job is billed in whole minutes; a run with BarentsWatch alone takes 10-20 s,
so 1 minute. Every 30 minutes = ~1 440 runs a month. Actions are free for public repositories. GitHub Free
includes 2 000 minutes a month for private repositories: there the fallback schedule drops to every 4 hours
(~180 runs; the other times are skipped at job level, at no cost), and with the deploys and the monthly data
refresh (~150 minutes) the total is ~1 770. aisstream's 4-minute listen makes a run ~5 billed minutes – with it,
a private repository needs the Worker's cron at every 2 hours or so. Check *Settings → Billing → Usage* before
making the schedule denser. Cloudflare: the Worker's ~1 440 invocations a month and R2's ~2 900 writes and
reads a month from the runs are far inside the free tiers (100 000 Worker requests a day; 1 M writes and 10 M
reads a month); the app re-checks `vessels.json` every 15 minutes while open.

Locally: `AISSTREAM_API_KEY=… npm run data:ais -- --minutes 5` writes `public/data/ais/` (gitignored), which
`npm run dev` serves; run it again to extend the visits and tracks. The app's map only shows ships whose last
report is at most 72 hours old; positions older than 6 hours are drawn faded.
