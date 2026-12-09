import unittest
from datetime import date

from carsearch import search
from carsearch.criteria import SearchCriteria, parse_models
from carsearch.listing import Listing


def make_listing(price: int, mileage: int, registered: date) -> Listing:
    return Listing(
        brand="Toyota",
        model="Yaris",
        version="Icon",
        price_gbp=price,
        mileage_miles=mileage,
        registration_date=registered,
        fuel_type="Hybrid",
        transmission="Automatic",
        dealer_name="Dealer",
        dealer_town="Town",
        dealer_postcode="AB1 2CD",
        url="https://example.invalid",
        source_site="https://example.invalid",
    )


class RankTest(unittest.TestCase):
    def test_cheapest_then_lowest_mileage_then_newest(self):
        a = make_listing(15000, 20000, date(2021, 1, 1))
        b = make_listing(14000, 40000, date(2020, 1, 1))
        c = make_listing(15000, 10000, date(2020, 1, 1))
        d = make_listing(15000, 10000, date(2022, 1, 1))
        self.assertEqual(search.rank([a, b, c, d]), [b, d, c, a])


class CriteriaTest(unittest.TestCase):
    def test_requires_a_brand(self):
        with self.assertRaises(ValueError):
            SearchCriteria(models={})

    def test_rejects_unknown_fuel(self):
        with self.assertRaises(ValueError):
            SearchCriteria(models={"Toyota": []}, fuel_types=["Steam"])

    def test_rejects_non_positive_numbers(self):
        with self.assertRaises(ValueError):
            SearchCriteria(models={"Toyota": []}, max_price=0)

    def test_search_rejects_unsupported_brand(self):
        with self.assertRaises(ValueError):
            search.search(SearchCriteria(models={"Audi": []}), {})


class ModelCodesTest(unittest.TestCase):
    OPTIONS = {"Toyota": {"RAV4": "RA", "Yaris": "YA"}}

    def test_maps_names_to_codes(self):
        self.assertEqual(search.model_codes("Toyota", ["Yaris", "RAV4"], self.OPTIONS), ["YA", "RA"])

    def test_no_models_means_any(self):
        self.assertEqual(search.model_codes("Lexus", [], self.OPTIONS), [])

    def test_unknown_model_raises(self):
        with self.assertRaises(ValueError):
            search.model_codes("Toyota", ["Supra"], self.OPTIONS)


class ParseModelsTest(unittest.TestCase):
    def test_groups_models_by_brand(self):
        self.assertEqual(
            parse_models(["Toyota", "Lexus"], ["Toyota:RAV4", "Toyota:Yaris"]),
            {"Toyota": ["RAV4", "Yaris"], "Lexus": []},
        )

    def test_model_for_unchosen_brand_raises(self):
        with self.assertRaises(ValueError):
            parse_models(["Toyota"], ["Lexus:NX"])

    def test_malformed_model_raises(self):
        with self.assertRaises(ValueError):
            parse_models(["Toyota"], ["RAV4"])


if __name__ == "__main__":
    unittest.main()
