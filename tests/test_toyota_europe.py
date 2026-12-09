import json
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

from carsearch import toyota_europe
from carsearch.criteria import SearchCriteria
from carsearch.toyota_europe import LEXUS, TOYOTA

FIXTURES = Path(__file__).parent / "fixtures"


def load_results() -> dict:
    return json.loads((FIXTURES / "toyota_results.json").read_text())


class ModelOptionsTest(unittest.TestCase):
    def test_returns_only_the_sites_own_brand(self):
        page = (FIXTURES / "toyota_stock_page.html").read_text()
        self.assertEqual(toyota_europe.parse_model_options(TOYOTA, page), {"RAV4": "RA", "Yaris": "YA"})
        self.assertEqual(toyota_europe.parse_model_options(LEXUS, page), {"NX": "NX"})

    def test_raises_when_page_has_no_filter_state(self):
        with self.assertRaises(ValueError):
            toyota_europe.parse_model_options(TOYOTA, "<html></html>")


class BuildRequestTest(unittest.TestCase):
    def test_maps_every_must_have_to_an_api_filter(self):
        criteria = SearchCriteria(
            models={"Toyota": ["RAV4"]},
            max_price=25000,
            max_mileage=30000,
            min_year=2021,
            fuel_types=["Hybrid", "Plug-In Hybrid"],
            transmissions=["Automatic"],
        )
        body = toyota_europe.build_request(TOYOTA, criteria, ["RA"], offset=50)
        self.assertEqual(
            body["filters"],
            [
                {"filterId": "usedCarBrand", "valueIds": ["38"]},
                {"filterId": "usedCarModel", "valueIds": ["RA"]},
                {"filterId": "cash", "min": None, "max": 25000},
                {"filterId": "usedCarMileage", "min": None, "max": 30000},
                {"filterId": "usedCarYear", "min": 2021, "max": None},
                {"filterId": "usedCarFuelType", "valueIds": ["5", "6"]},
                {"filterId": "usedCarTransmission", "valueIds": ["AT"]},
            ],
        )
        self.assertEqual(body["offset"], 50)
        self.assertEqual(body["distributorCode"], "94081")
        self.assertEqual(body["sortOrder"], "cashAsc")

    def test_any_model_and_no_must_haves_only_filters_brand(self):
        body = toyota_europe.build_request(LEXUS, SearchCriteria(models={"Lexus": []}), [], offset=0)
        self.assertEqual(body["filters"], [{"filterId": "usedCarBrand", "valueIds": ["22"]}])
        self.assertEqual(body["distributorCode"], "9408L")


class ParseListingTest(unittest.TestCase):
    def test_parses_api_result_into_listing(self):
        listing = toyota_europe.parse_listing(TOYOTA, load_results()["results"][0])
        self.assertEqual(listing.brand, "Toyota")
        self.assertEqual(listing.model, "Land Cruiser")
        self.assertEqual(listing.price_gbp, 82990)
        self.assertEqual(listing.mileage_miles, 10)
        self.assertEqual(listing.registration_date, date(2026, 9, 28))
        self.assertEqual(listing.fuel_type, "Hybrid")
        self.assertEqual(listing.transmission, "Automatic")
        self.assertEqual(listing.dealer_name, "Listers Toyota (Cheltenham)")
        self.assertEqual(listing.dealer_postcode, "GL51 9DT")
        self.assertEqual(listing.source_site, "https://www.toyota.co.uk/used-vehicles-in-stock")

    def test_url_matches_the_sites_canonical_listing_page(self):
        listing = toyota_europe.parse_listing(TOYOTA, load_results()["results"][0])
        self.assertEqual(
            listing.url,
            "https://www.toyota.co.uk/used-vehicles-in-stock/pdp."
            "toyota-land-cruiser-2026-5d-suv-lwb-automatic-hybrid-d9d4d22f-96d6-447b-95f6-cddf3b71781d",
        )

    def test_rejects_mileage_not_in_miles(self):
        result = load_results()["results"][0]
        result["mileage"]["unit"]["description"] = "km"
        with self.assertRaises(ValueError):
            toyota_europe.parse_listing(TOYOTA, result)

    def test_approved_check_uses_brand_programme_code(self):
        approved, _, not_approved = load_results()["results"]
        self.assertTrue(toyota_europe.is_approved(TOYOTA, approved))
        self.assertFalse(toyota_europe.is_approved(TOYOTA, not_approved))


class SearchTest(unittest.TestCase):
    def test_drops_non_approved_cars_and_pages_until_exhausted(self):
        page = load_results()
        page["totalResultCount"] = 6
        with mock.patch.object(toyota_europe.http, "post_json", side_effect=[page, page]) as post:
            listings = toyota_europe.search(TOYOTA, SearchCriteria(models={"Toyota": []}), limit=10)
        self.assertEqual(len(listings), 4)
        self.assertEqual([c.args[1]["offset"] for c in post.call_args_list], [0, 3])

    def test_stops_once_limit_is_reached(self):
        with mock.patch.object(toyota_europe.http, "post_json", return_value=load_results()) as post:
            listings = toyota_europe.search(TOYOTA, SearchCriteria(models={"Toyota": []}), limit=1)
        self.assertEqual(len(listings), 1)
        self.assertEqual(post.call_count, 1)

    def test_unknown_model_raises(self):
        page = (FIXTURES / "toyota_stock_page.html").read_text()
        with mock.patch.object(toyota_europe.http, "get_text", return_value=page):
            with self.assertRaises(ValueError):
                toyota_europe.search(TOYOTA, SearchCriteria(models={"Toyota": ["Supra"]}), limit=10)


if __name__ == "__main__":
    unittest.main()
