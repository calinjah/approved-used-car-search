"""Search every chosen brand and return the overall top listings."""

from carsearch import toyota_europe
from carsearch.criteria import SearchCriteria
from carsearch.listing import Listing

TOP_N = 10

ModelOptions = dict[str, dict[str, str]]  # brand -> model name -> the brand site's model code


def rank(listings: list[Listing]) -> list[Listing]:
    """Cheapest first; on equal price, lower mileage, then newer registration."""
    return sorted(listings, key=lambda l: (l.price_gbp, l.mileage_miles, -l.registration_date.toordinal()))


def supported_brands() -> list[str]:
    return sorted(toyota_europe.SITES)


def fetch_model_options(brands: list[str]) -> ModelOptions:
    return {brand: toyota_europe.fetch_model_options(toyota_europe.SITES[brand]) for brand in brands}


def model_codes(brand: str, models: list[str], model_options: ModelOptions) -> list[str]:
    """Codes for the chosen model names of `brand`; an empty list means any model."""
    if not models:
        return []
    options = model_options[brand]
    unknown = [m for m in models if m not in options]
    if unknown:
        raise ValueError(f"Unknown {brand} models: {unknown}. Choose from {sorted(options)}.")
    return [options[m] for m in models]


def search(criteria: SearchCriteria, model_options: ModelOptions) -> list[Listing]:
    """`model_options` must cover every brand for which `criteria` names models."""
    unsupported = set(criteria.models) - set(toyota_europe.SITES)
    if unsupported:
        raise ValueError(f"Unsupported brands: {sorted(unsupported)}. Supported: {supported_brands()}.")
    listings: list[Listing] = []
    for brand, models in criteria.models.items():
        codes = model_codes(brand, models, model_options)
        listings += toyota_europe.search(toyota_europe.SITES[brand], criteria, codes, TOP_N)
    return rank(listings)[:TOP_N]
