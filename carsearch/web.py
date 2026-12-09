"""Picker page: choose brands, models and must-haves in a browser and see the top 10 listings."""

import traceback
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from carsearch import search as search_module
from carsearch import toyota_europe
from carsearch.criteria import FUEL_TYPES, TRANSMISSIONS, SearchCriteria, parse_models
from carsearch.listing import Listing

NUMBER_FIELDS = (
    ("max_price", "Max price (£)"),
    ("max_mileage", "Max mileage"),
    ("min_year", "Registered from (year)"),
)

STYLE = """
body { font-family: system-ui, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; color: #1a1a1a; }
fieldset { border: 1px solid #ccc; border-radius: 6px; margin: 0 0 1rem; padding: .75rem 1rem; }
legend { font-weight: 600; }
.options { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: .25rem .75rem; }
.numbers { display: flex; flex-wrap: wrap; gap: 1rem; }
.numbers label { display: flex; flex-direction: column; font-size: .9rem; }
button { font-size: 1rem; padding: .5rem 1.25rem; }
.error { background: #fde8e8; border: 1px solid #e0a0a0; padding: .75rem 1rem; border-radius: 6px; }
ol.results { padding-left: 1.5rem; }
ol.results li { margin-bottom: 1rem; }
.meta { color: #555; font-size: .9rem; }
"""


def load_model_options() -> dict[str, list[str]]:
    """Model names per supported brand, read live from each brand's stock page."""
    return {brand: sorted(toyota_europe.fetch_model_options(site)) for brand, site in toyota_europe.SITES.items()}


def _optional_int(query: dict[str, list[str]], name: str) -> int | None:
    raw = query.get(name, [""])[0].strip().replace(",", "")
    if raw == "":
        return None
    if not raw.isdigit():
        raise ValueError(f"{name.replace('_', ' ').capitalize()} must be a whole number, got {raw!r}.")
    return int(raw)


def parse_form(query: dict[str, list[str]]) -> SearchCriteria:
    brands = query.get("brand", [])
    if not brands:
        raise ValueError("Choose at least one brand.")
    return SearchCriteria(
        models=parse_models(brands, query.get("model", [])),
        max_price=_optional_int(query, "max_price"),
        max_mileage=_optional_int(query, "max_mileage"),
        min_year=_optional_int(query, "min_year"),
        fuel_types=query.get("fuel", []),
        transmissions=query.get("transmission", []),
    )


def _checkbox(name: str, value: str, label: str, query: dict[str, list[str]]) -> str:
    checked = " checked" if value in query.get(name, []) else ""
    return f'<label><input type="checkbox" name="{name}" value="{escape(value)}"{checked}> {escape(label)}</label>'


def render_form(model_options: dict[str, list[str]], query: dict[str, list[str]]) -> str:
    brand_boxes = "".join(_checkbox("brand", b, b, query) for b in model_options)
    model_sets = "".join(
        f"<fieldset><legend>{escape(brand)} models (none ticked = any)</legend><div class=\"options\">"
        + "".join(_checkbox("model", f"{brand}:{m}", m, query) for m in models)
        + "</div></fieldset>"
        for brand, models in model_options.items()
    )
    numbers = "".join(
        f'<label>{label}<input type="number" min="1" name="{name}" value="{escape(query.get(name, [""])[0])}"></label>'
        for name, label in NUMBER_FIELDS
    )
    fuels = "".join(_checkbox("fuel", f, f, query) for f in FUEL_TYPES)
    gearboxes = "".join(_checkbox("transmission", t, t, query) for t in TRANSMISSIONS)
    return (
        '<form method="get" action="/">'
        f'<fieldset><legend>Brands</legend><div class="options">{brand_boxes}</div></fieldset>'
        f"{model_sets}"
        f'<fieldset><legend>Must-haves</legend><div class="numbers">{numbers}</div>'
        f'<p><strong>Fuel</strong> (none ticked = any)</p><div class="options">{fuels}</div>'
        f'<p><strong>Transmission</strong> (none ticked = any)</p><div class="options">{gearboxes}</div></fieldset>'
        "<button type=\"submit\">Find top 10</button></form>"
    )


def render_results(results: list[Listing]) -> str:
    if not results:
        return "<h2>Results</h2><p>No approved listings match.</p>"
    items = "".join(
        "<li>"
        f'<a href="{escape(l.url)}" target="_blank" rel="noopener">{escape(f"{l.brand} {l.model} {l.version}")}</a>'
        f'<div class="meta">£{l.price_gbp:,} · {l.mileage_miles:,} miles · registered {l.registration_date:%b %Y}'
        f" · {escape(l.fuel_type)} · {escape(l.transmission)}</div>"
        f'<div class="meta">{escape(l.dealer_name)}, {escape(l.dealer_town)} {escape(l.dealer_postcode)}'
        f' · from <a href="{escape(l.source_site)}" target="_blank" rel="noopener">{escape(urlsplit(l.source_site).netloc)}</a></div>'
        "</li>"
        for l in results
    )
    return f'<h2>Top {len(results)} approved listings</h2><ol class="results">{items}</ol>'


def render_page(
    model_options: dict[str, list[str]],
    query: dict[str, list[str]],
    results: list[Listing] | None,
    error: str | None,
) -> str:
    error_html = f'<p class="error">{escape(error)}</p>' if error else ""
    results_html = render_results(results) if results is not None else ""
    return (
        "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">"
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<title>Approved used car search</title><style>{STYLE}</style></head><body>"
        "<h1>Approved used car search</h1>"
        "<p>Searches UK manufacturer approved-used stock. Cheapest first, then lowest mileage, then newest.</p>"
        f"{render_form(model_options, query)}{error_html}{results_html}</body></html>"
    )


def make_handler(model_options: dict[str, list[str]]) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            url = urlsplit(self.path)
            if url.path != "/":
                self._send(404, "<p>Not found</p>")
                return
            query = parse_qs(url.query)
            if not query:
                self._send(200, render_page(model_options, query, None, None))
                return
            try:
                criteria = parse_form(query)
            except ValueError as e:
                self._send(400, render_page(model_options, query, None, str(e)))
                return
            try:
                results = search_module.search(criteria)
            except Exception as e:  # report the failure on the page and in the server log
                traceback.print_exc()
                self._send(500, render_page(model_options, query, None, f"Search failed: {e}"))
                return
            self._send(200, render_page(model_options, query, results, None))

        def _send(self, status: int, body: str) -> None:
            data = body.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    return Handler


def serve(host: str, port: int) -> None:
    model_options = load_model_options()
    server = ThreadingHTTPServer((host, port), make_handler(model_options))
    print(f"Open http://{host}:{port}/")
    server.serve_forever()
