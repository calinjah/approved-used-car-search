# Project: Approved Used Car Search — Claude Context

Searches UK manufacturer approved-used stock across brands and returns the top 10 listings, with links to each car on the brand's own site. The user picks brands, models and must-haves as options.

## Architecture
- **Stack:** Python 3.11+, standard library only. Chosen so the tool runs anywhere with no install step. The picker page uses `http.server`, and HTTP calls use `urllib`.
- **Infrastructure:** none yet. It runs locally (`python -m carsearch serve`, which binds to 127.0.0.1 by default). It may be deployed publicly later, so respect each brand site's terms (see Security).
- **Auth:** none. The tool reads public listing data only.
- **External services:**
  - Toyota Europe used-car API (`usc-webcomponents.toyota-europe.com/v1/api/usedcars/results/gb/en`), which serves both Toyota and Lexus.
  - Model options come from the same API: one call gets the model codes in stock, then one small call per code gets its name. Don't scrape the brand stock pages for them, because their cache sometimes serves a version without the model list.
- **Brand status:** Toyota and Lexus are implemented. BMW, Audi, Mercedes-Benz and Volkswagen are planned but blocked today. See the [source map](https://claude.ai/artifact/HdsQUb995fqPnEmYJZbWPB).

Directory map:
- `carsearch/criteria.py`: `SearchCriteria` (validated user choices) and `parse_models`.
- `carsearch/listing.py`: `Listing`, the common shape of a car whatever its source.
- `carsearch/toyota_europe.py`: adapter for the Toyota Europe platform (Toyota and Lexus). It builds requests, parses results, checks approved status and builds listing URLs.
- `carsearch/search.py`: runs every chosen brand, ranks the results and returns the top 10.
- `carsearch/web.py`: the picker page (form, results, HTTP handler).
- `carsearch/http.py`: thin JSON POST helper.
- `carsearch/__main__.py`: CLI with the `models`, `search` and `serve` commands.
- `tests/`: unittest tests. `tests/fixtures/` holds trimmed real API and page responses.

## Conventions
- **Naming:** modules are named for their concern (`toyota_europe`, `criteria`), never `utils`. Adapter modules are named for the platform, not the brand, when brands share one. Test files are named `tests/test_<module>.py`.
- **New brands:** add a new adapter module that returns `Listing` objects, and register it in `search.py`. Keep brand-specific codes and IDs inside the adapter.
- **Synchronous code:** there is no asyncio.
- **Error handling:** follow the one-path rule. Validate at boundaries (CLI args, form input, HTTP responses, page parsing) and raise `ValueError` with a message that says what to choose instead. Don't swallow errors, add silent fallbacks, use defaults for required data, or retry a request in the hope of a different answer. The web handler is the only place that catches broadly: it turns `ValueError` into a 400 page and other errors into a 500 page, and logs the traceback.
- **Layer rules:**
  - Only adapters talk to brand sites or APIs.
  - `search.py` and `web.py` only see `SearchCriteria` and `Listing`.
  - All network calls go through `carsearch/http.py`.
- **Approved only:** brand feeds contain part-exchanges and other makes. Keep only cars in the brand's approved scheme, checked by programme code in the adapter.
- **Ranking:** cheapest first, then lowest mileage, then newest registration (`search.rank`).
- **Style:** keep things simple. Don't add speculative abstractions or config. Each function does one thing. Keep diffs minimal and focused. When an interface changes, update all callers, with no shims.

## Libraries
- **Used:** the Python standard library only, including `unittest` for tests.
- **Prohibited without asking first:** any third-party dependency, such as requests, httpx, pytest, Flask or a headless browser. Ask before adding one.

## Testing
- **Framework:** `unittest`. Run all tests with `python -m unittest discover -s tests -t .`.
- **Patterns:**
  - Unit tests use fixtures trimmed from real responses. They never call live sites.
  - Network calls are mocked at `carsearch.http`.
  - Web tests start a real `ThreadingHTTPServer` on port 0.
- **Coverage:** every request mapping, parser, ranking rule and error path has a test.
- **Bugs:** first write a failing test that reproduces the bug. It stays in the suite as the regression test.
- **Live check:** before calling a change to an adapter done, also run a real search with `python -m carsearch search ...` and open a couple of the result links.

## Security
- **Credentials:** none are needed. Never commit secrets or `.env` files.
- **Input:** treat all form input as untrusted. Parse numbers explicitly, check options against known lists, and HTML-escape everything rendered, including data from brand sites.
- **Respecting the sites:**
  - Follow each site's robots.txt and terms. Don't work around bot protection (Audi and Mercedes-Benz currently return 403 to scripts).
  - Keep request volume low: page only until 10 approved cars are found.
  - BMW's terms allow personal, non-commercial use only. A public deployment needs a licensed data route for the blocked brands.
- **Network binding:** the server binds to 127.0.0.1 by default.

## Definition of Done
A feature is complete when:
1. The specified behaviour works in all described scenarios, checked against the live sites where relevant.
2. The specified edge cases are handled, and bad input gives a clear error.
3. A unit test exists and passes, and the whole suite passes.
4. No lint errors are introduced. No linter is configured yet, so the code must at least compile cleanly with `python -m compileall carsearch`.
5. The README is updated when usage, commands or supported brands change.
