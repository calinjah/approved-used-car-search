"""Search every chosen brand and return the overall top listings."""

from carsearch import toyota_europe
from carsearch.criteria import SearchCriteria
from carsearch.listing import Listing

TOP_N = 10


def rank(listings: list[Listing]) -> list[Listing]:
    """Cheapest first; on equal price, lower mileage, then newer registration."""
    return sorted(listings, key=lambda l: (l.price_gbp, l.mileage_miles, -l.registration_date.toordinal()))


def supported_brands() -> list[str]:
    return sorted(toyota_europe.SITES)


def search(criteria: SearchCriteria) -> list[Listing]:
    unsupported = set(criteria.models) - set(toyota_europe.SITES)
    if unsupported:
        raise ValueError(f"Unsupported brands: {sorted(unsupported)}. Supported: {supported_brands()}.")
    listings: list[Listing] = []
    for brand in criteria.models:
        listings += toyota_europe.search(toyota_europe.SITES[brand], criteria, TOP_N)
    return rank(listings)[:TOP_N]
