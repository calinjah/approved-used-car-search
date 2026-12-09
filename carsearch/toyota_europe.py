"""Toyota and Lexus UK approved-used stock.

Both brands run on Toyota Europe's used-car platform. Listings and model options both come from
the JSON API that the brands' own stock pages call.
"""

import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date

from carsearch import http
from carsearch.criteria import SearchCriteria
from carsearch.listing import Listing

API_RESULTS_URL = "https://usc-webcomponents.toyota-europe.com/v1/api/usedcars/results/gb/en?brand={brand}"
PAGE_SIZE = 50
MODEL_LOOKUP_WORKERS = 8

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

def _request_body(site: BrandSite, filters: list[dict], offset: int, result_count: int) -> dict:
    return {
        "uscEnv": "production",
        "filters": filters,
        "filterContext": "used",
        "offset": offset,
        "resultCount": result_count,
        "sortOrder": "cashAsc",
        "distributorCode": site.distributor_code,
    }


def _post(site: BrandSite, body: dict) -> dict:
    return http.post_json(API_RESULTS_URL.format(brand=site.api_brand), body)


def _brand_filter(site: BrandSite) -> dict:
    return {"filterId": "usedCarBrand", "valueIds": [site.brand_id]}


def _model_name(site: BrandSite, code: str) -> str | None:
    """Name of model `code`, or None when the site has no car of its own brand with that code."""
    filters = [_brand_filter(site), {"filterId": "usedCarModel", "valueIds": [code]}]
    results = _post(site, _request_body(site, filters, offset=0, result_count=1))["results"]
    return results[0]["product"]["model"]["description"] if results else None


def fetch_model_options(site: BrandSite) -> dict[str, str]:
    """Map model name to API model code, for the site's own brand's models in stock.

    The API's model aggregation lists codes for every make in stock, with no names, so each code
    is named by looking up one of its cars; codes of other makes find no car of this brand.
    """
    page = _post(site, _request_body(site, [_brand_filter(site)], offset=0, result_count=0))
    codes = [a["valueId"] for a in page["aggregations"]["usedCarModel"]]
    with ThreadPoolExecutor(MODEL_LOOKUP_WORKERS) as pool:
        names = list(pool.map(lambda code: _model_name(site, code), codes))
    return {name: code for code, name in zip(codes, names) if name is not None}


def build_request(
    site: BrandSite, criteria: SearchCriteria, model_codes: list[str], offset: int
) -> dict:
    filters: list[dict] = [_brand_filter(site)]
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
    return _request_body(site, filters, offset, PAGE_SIZE)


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


def search(site: BrandSite, criteria: SearchCriteria, model_codes: list[str], limit: int) -> list[Listing]:
    """Up to `limit` approved listings matching `criteria` and `model_codes` (empty = any), cheapest first."""
    listings: list[Listing] = []
    offset = 0
    while len(listings) < limit:
        response = _post(site, build_request(site, criteria, model_codes, offset))
        page = response["results"]
        listings += [parse_listing(site, r) for r in page if is_approved(site, r)]
        offset += len(page)
        if not page or offset >= response["totalResultCount"]:
            break
    return listings[:limit]
