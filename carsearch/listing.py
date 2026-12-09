"""One approved-used car, in the same shape whichever brand site it came from."""

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Listing:
    brand: str
    model: str
    version: str
    price_gbp: int
    mileage_miles: int
    registration_date: date
    fuel_type: str
    transmission: str
    dealer_name: str
    dealer_town: str
    dealer_postcode: str
    url: str
    source_site: str
