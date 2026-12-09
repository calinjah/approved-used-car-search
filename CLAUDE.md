# Project: Approved Used Car Search — Claude Context

Searches UK manufacturer approved-used stock across brands and returns the top 10 listings, with links to each car on the brand's own site. The user picks brands, models and must-haves as options.

## Architecture
- **Stack:** a static web page: plain HTML, CSS and JavaScript ES modules, with no framework and no build step. It's hosted on GitHub Pages from `main` (repo root) at https://calinjah.github.io/approved-used-car-search/. It was chosen so the user can just open a link, with no server or install. It replaced an earlier Python version.
- **Infrastructure:** GitHub Pages, plus one GitHub Actions workflow (`.github/workflows/watch.yml`) for daily watching. The browser calls the brand APIs directly. This only works because the Toyota Europe API sends `Access-Control-Allow-Origin: *`. A brand whose API doesn't allow cross-origin calls can't be added without a server.
- **Auth:** none. The page reads public listing data only.
- **External services:**
  - Toyota Europe used-car API (`usc-webcomponents.toyota-europe.com/v1/api/usedcars/results/gb/en`), which serves both Toyota and Lexus.
  - Model options come from the same API: one call gets the model codes in stock, then one small call per code gets its name. Don't scrape the brand stock pages for them, because their cache sometimes serves a version without the model list.
- **Brand status:** Toyota and Lexus are implemented. BMW, Audi, Mercedes-Benz and Volkswagen are blocked today, so `index.html` has plain links to each one's own used-car search (`#others`). The links don't carry filters, because their search URL formats couldn't be confirmed. See the [source map](https://claude.ai/artifact/HdsQUb995fqPnEmYJZbWPB).

Directory map:
- `index.html`: the page and its styles.
- `src/app.js`: DOM wiring only (events, loading states). All logic lives in the other modules.
- `src/page.js`: pure page helpers. It turns form values into criteria and renders listings, drop-down options and drop-down summaries to escaped HTML.
- `src/criteria.js`: builds and validates the search (`makeCriteria`, `parseOptionalInt`, fuel and gearbox options).
- `src/toyotaEurope.js`: adapter for the Toyota Europe platform (Toyota and Lexus). It builds requests, parses results, checks approved status and builds listing URLs.
- `src/search.js`: runs every chosen brand, resolves model names to codes, ranks the results and returns the top 10.
- `src/http.js`: the network helpers: `postJson` for brand APIs, and `githubJson` for the watch job.
- `src/watch.js`: pure helpers for watched searches. It builds the watch issue link and body, parses it back, tracks which cars were already reported, and renders the comment.
- `scripts/watch.js`: the daily job. It lists open watch issues (capped at 30), reruns each search and comments with new cars.
- `.github/workflows/watch.yml`: runs the tests, then the job, daily at 07:00 UTC and on demand.
- `tests/`: `node:test` suites. `tests/fixtures/` holds trimmed real API responses.

## Conventions
- **Naming:** modules are named for their concern in camelCase (`toyotaEurope.js`, `criteria.js`), never `utils`. Adapter modules are named for the platform, not the brand, when brands share one. Tests are named `tests/<module>.test.js`.
- **New brands:** add an adapter module that returns listing objects of the same shape (see `parseListing`), and register it in `search.js`. Keep brand-specific codes and IDs inside the adapter.
- **Async:** always use async/await. Functions that hit the network take `post` (normally `postJson`) as their first argument, so tests can pass a fake. Don't mock modules.
- **Error handling:** follow the one-path rule. Validate at boundaries (form input, HTTP responses, API data) and throw an `Error` whose message says what is wrong. Don't swallow errors, add silent fallbacks, use defaults for required data, or retry a request in the hope of a different answer. `app.js` catches to show the message on the page. The watch job catches only an invalid watch issue (untrusted input): it comments why and closes the issue. Any other job error fails the run, so GitHub emails the owner.
- **Layer rules:**
  - Only adapters know brand APIs.
  - `search.js` and `page.js` only see criteria and listing objects.
  - All network calls go through `src/http.js`.
  - `app.js` holds no logic worth testing.
- **Approved only:** brand feeds contain part-exchanges and other makes. Keep only cars in the brand's approved scheme, checked by programme code in the adapter.
- **Ranking:** by best-buy score, lowest first: the price plus £1,000 per year of age (whole months) plus £800 per 10,000 miles (`search.bestBuyScore`). A tie goes to the cheaper car. Up to 100 of the cheapest matching approved cars per brand are scored (`CANDIDATES_PER_BRAND`). The user chose these figures on 2026-12-09.
- **Dates:** keep registration dates as `YYYY-MM-DD` strings. Don't parse them with `new Date()`, because date-only strings parse as UTC.
- **Style:** keep things simple. Don't add speculative abstractions or config. Each function does one thing. Keep diffs minimal and focused. When an interface changes, update all callers, with no shims.

## Libraries
- **Used:** none. The page uses browser APIs only, plus one Google Font. Tests use Node's built-in `node:test` and `node:assert`.
- **Prohibited without asking first:** any npm dependency, framework, bundler or build step, such as React, Vite, Jest or a headless-browser library. Ask before adding one.

## Testing
- **Framework:** `node:test`. Run all tests with `npm test`. You need Node 20 or later.
- **Patterns:**
  - Unit tests use fixtures trimmed from real responses and a fake `post`. They never call live sites.
  - Rendering is tested through `page.js`'s pure functions.
- **Coverage:** every request mapping, parser, ranking rule, form rule and error path has a test.
- **Bugs:** first write a failing test that reproduces the bug. It stays in the suite as the regression test.
- **Live check:** before calling a change done, serve the folder (`python3 -m http.server`), run a real search in a browser at desktop and phone widths, and open a couple of the result links.

## Security
- **Credentials:** none are needed. Never commit secrets or `.env` files.
- **Input:** treat all form input as untrusted. Parse numbers explicitly, check options against known lists, and HTML-escape everything rendered (`escapeHtml`), including data from brand sites.
- **Respecting the sites:**
  - Follow each site's robots.txt and terms. Don't work around bot protection (Audi and Mercedes-Benz currently return 403 to scripts).
  - Keep request volume low: page only until 100 approved cars per brand are found (the best-buy pool).
  - BMW's terms allow personal, non-commercial use only. A public deployment needs a licensed data route for the blocked brands.
- **Watches:** watch issues are untrusted public input. Validate them with `parseWatchBody`, and run at most 30 per day. The job's token has only `issues: write` and `contents: read`.
- **Public page:** the site is public, so anyone with the link can run searches. Only add a brand whose terms allow that. BMW's terms allow personal use only, so BMW can't go on this public page as it stands.

## Definition of Done
A feature is complete when:
1. The specified behaviour works in all described scenarios, checked against the live sites where relevant.
2. The specified edge cases are handled, and bad input gives a clear error.
3. A unit test exists and passes, and the whole suite passes.
4. No lint errors are introduced. No linter is configured yet, so the code must at least load with no errors in the browser console, and `node --check` must pass on each file in `src/`.
5. The README is updated when usage or supported brands change.
6. The page works at phone width (390px) as well as on desktop.
