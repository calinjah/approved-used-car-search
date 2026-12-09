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


def api_page(model_codes: list[str], results: list[dict]) -> dict:
    return {
        "totalResultCount": len(results),
        "results": results,
        "aggregations": {"usedCarModel": [{"valueId": c, "resultCount": 1} for c in model_codes]},
    }


def result_for_model(name: str) -> dict:
    result = load_results()["results"][0]
    result["product"]["model"]["description"] = name
    return result


class ModelOptionsTest(unittest.TestCase):
    # Regression: model options used to be scraped from the brand's stock page, which the
    # site's cache sometimes serves without them. They must come from the listings API only.
    def test_names_each_model_code_of_the_brand_from_the_listings_api(self):
        def fake_post(url, body):
            models = [f["valueIds"] for f in body["filters"] if f["filterId"] == "usedCarModel"]
            if not models:
                # "4045" is another make's model: the API lists every make's codes.
                return api_page(["RA", "YA", "4045"], [])
            names = {"RA": "RAV4", "YA": "Yaris"}
            code = models[0][0]
            return api_page([], [result_for_model(names[code])] if code in names else [])

        with mock.patch.object(toyota_europe.http, "post_json", side_effect=fake_post) as post:
            options = toyota_europe.fetch_model_options(TOYOTA)
        self.assertEqual(options, {"RAV4": "RA", "Yaris": "YA"})
        first_body = post.call_args_list[0].args[1]
        self.assertEqual(first_body["resultCount"], 0)
        self.assertIn({"filterId": "usedCarBrand", "valueIds": ["38"]}, first_body["filters"])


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
            listings = toyota_europe.search(TOYOTA, SearchCriteria(models={"Toyota": []}), [], limit=10)
        self.assertEqual(len(listings), 4)
        self.assertEqual([c.args[1]["offset"] for c in post.call_args_list], [0, 3])

    def test_stops_once_limit_is_reached(self):
        with mock.patch.object(toyota_europe.http, "post_json", return_value=load_results()) as post:
            listings = toyota_europe.search(TOYOTA, SearchCriteria(models={"Toyota": []}), [], limit=1)
        self.assertEqual(len(listings), 1)
        self.assertEqual(post.call_count, 1)


if __name__ == "__main__":
    unittest.main()
