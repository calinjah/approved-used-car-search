"""Toyota and Lexus UK approved-used stock.

Both brands run on Toyota Europe's used-car platform. Listings come from a JSON API that the
brands' own stock pages call; model options are embedded in each stock page's HTML.
"""

import html
import json
import re
import unicodedata
from dataclasses import dataclass
from datetime import date

from carsearch import http
from carsearch.criteria import SearchCriteria
from carsearch.listing import Listing

API_RESULTS_URL = "https://usc-webcomponents.toyota-europe.com/v1/api/usedcars/results/gb/en?brand={brand}"
PAGE_SIZE = 50

FUEL_CODES = {"Petrol": "1", "Diesel": "2", "Hybrid": "5", "Plug-In Hybrid": "6", "All-Electric": "3"}
TRANSMISSION_CODES = {"Automatic": "AT", "Manual": "MT"}


@dataclass(frozen=True)
class BrandSite:
    brand: str  # brand name shown to users, e.g. "Toyota"
    api_brand: str  # brand key the API expects, e.g. "toyota"
    distributor_code: str
    brand_id: str  # value of the API's usedCarBrand filter
    approved_programme_code: str  # ucProgram code of the brand's approved-used scheme
    stock_page_url: str


TOYOTA = BrandSite(
    brand="Toyota",
    api_brand="toyota",
    distributor_code="94081",
    brand_id="38",
    approved_programme_code="4",  # "Toyota Approved Used"
    stock_page_url="https://www.toyota.co.uk/used-vehicles-in-stock",
)
LEXUS = BrandSite(
    brand="Lexus",
    api_brand="lexus",
    distributor_code="9408L",
    brand_id="22",
    approved_programme_code="2",  # "Lexus SELECT"
    stock_page_url="https://www.lexus.co.uk/used-vehicles-in-stock",
)
SITES = {site.brand: site for site in (TOYOTA, LEXUS)}

_FILTER_STATE = re.compile(r'<div id="[^"]*-data"[^>]*>(\{&quot;carFilters&quot;.*?)</div>', re.S)


def parse_model_options(site: BrandSite, page_html: str) -> dict[str, str]:
    """Map model name to API model code for the site's own brand, from its stock page HTML."""
    match = _FILTER_STATE.search(page_html)
    if match is None:
        raise ValueError(f"No car filter state found on {site.stock_page_url}")
    state = json.loads(html.unescape(match.group(1)))
    values = state["carFilters"]["usedCarModel"]["values"]
    return {v["label"]: v["id"] for v in values if v["brandId"] == site.brand_id}


def fetch_model_options(site: BrandSite) -> dict[str, str]:
    return parse_model_options(site, http.get_text(site.stock_page_url))


def build_request(
    site: BrandSite, criteria: SearchCriteria, model_codes: list[str], offset: int
) -> dict:
    filters: list[dict] = [{"filterId": "usedCarBrand", "valueIds": [site.brand_id]}]
    if model_codes:
        filters.append({"filterId": "usedCarModel", "valueIds": model_codes})
    if criteria.max_price is not None:
        filters.append({"filterId": "cash", "min": None, "max": criteria.max_price})
    if criteria.max_mileage is not None:
        filters.append({"filterId": "usedCarMileage", "min": None, "max": criteria.max_mileage})
    if criteria.min_year is not None:
        filters.append({"filterId": "usedCarYear", "min": criteria.min_year, "max": None})
    if criteria.fuel_types:
        filters.append({"filterId": "usedCarFuelType", "valueIds": [FUEL_CODES[f] for f in criteria.fuel_types]})
    if criteria.transmissions:
        filters.append(
            {"filterId": "usedCarTransmission", "valueIds": [TRANSMISSION_CODES[t] for t in criteria.transmissions]}
        )
    return {
        "uscEnv": "production",
        "filters": filters,
        "filterContext": "used",
        "offset": offset,
        "resultCount": PAGE_SIZE,
        "sortOrder": "cashAsc",
        "distributorCode": site.distributor_code,
    }


def _slug_part(value: str) -> str:
    value = unicodedata.normalize("NFD", value).replace("N/A", "")
    value = re.sub(r"[̀-ͯ]", "", value)
    value = re.sub(r"[()]", "", value)
    value = re.sub(r"[\s,/]+", "-", value).replace("+", "plus").replace(".", "")
    return value


def listing_url(site: BrandSite, result: dict) -> str:
    """The listing's page on the brand site, built the way the site's own app builds it."""
    product = result["product"]
    parts = [
        product["brand"]["description"],
        product["model"]["description"],
        result["history"]["registrationDate"][:4],
        product["bodyType"],
        product["transmission"]["transmissionType"]["description"],
        product["engine"]["marketingFuelType"]["description"],
        result["id"],
    ]
    slug = "-".join(_slug_part(p) for p in parts if p)
    slug = re.sub(r"-+", "-", slug).lower()
    return f"{site.stock_page_url}/pdp.{slug}"


def is_approved(site: BrandSite, result: dict) -> bool:
    return result["ucProgram"]["code"] == site.approved_programme_code


def parse_listing(site: BrandSite, result: dict) -> Listing:
    product = result["product"]
    mileage_unit = result["mileage"]["unit"]["description"]
    if mileage_unit != "mi":
        raise ValueError(f"Listing {result['id']} has mileage in {mileage_unit!r}, expected miles.")
    dealer = result["dealer"]
    return Listing(
        brand=product["brand"]["description"],
        model=product["model"]["description"],
        version=product["versionName"],
        price_gbp=result["price"]["sellingPriceInclVAT"],
        mileage_miles=result["mileage"]["value"],
        registration_date=date.fromisoformat(result["history"]["registrationDate"]),
        fuel_type=product["engine"]["marketingFuelType"]["description"],
        transmission=product["transmission"]["transmissionType"]["description"],
        dealer_name=dealer["name"],
        dealer_town=dealer["address"]["city"],
        dealer_postcode=dealer["address"]["zip"],
        url=listing_url(site, result),
        source_site=site.stock_page_url,
    )


def search(site: BrandSite, criteria: SearchCriteria, limit: int) -> list[Listing]:
    """Up to `limit` approved listings matching `criteria`, cheapest first."""
    wanted_models = criteria.models[site.brand]
    model_codes: list[str] = []
    if wanted_models:
        options = fetch_model_options(site)
        unknown = [m for m in wanted_models if m not in options]
        if unknown:
            raise ValueError(f"Unknown {site.brand} models: {unknown}. Choose from {sorted(options)}.")
        model_codes = [options[m] for m in wanted_models]

    listings: list[Listing] = []
    offset = 0
    while len(listings) < limit:
        response = http.post_json(
            API_RESULTS_URL.format(brand=site.api_brand), build_request(site, criteria, model_codes, offset)
        )
        page = response["results"]
        listings += [parse_listing(site, r) for r in page if is_approved(site, r)]
        offset += len(page)
        if not page or offset >= response["totalResultCount"]:
            break
    return listings[:limit]
