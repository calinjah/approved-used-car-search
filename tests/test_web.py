import threading
import unittest
import urllib.error
import urllib.request
from datetime import date
from http.server import ThreadingHTTPServer
from unittest import mock

from carsearch import web
from carsearch.listing import Listing

OPTIONS = {"Toyota": {"Yaris": "YA", "RAV4": "RA"}, "Lexus": {"NX": "NX"}}


def make_listing() -> Listing:
    return Listing(
        brand="Toyota",
        model="RAV4",
        version="Icon <Hybrid>",
        price_gbp=21146,
        mileage_miles=29594,
        registration_date=date(2021, 7, 7),
        fuel_type="Hybrid",
        transmission="Automatic",
        dealer_name="RRG Bradford",
        dealer_town="Bradford",
        dealer_postcode="BD1 4SF",
        url="https://www.toyota.co.uk/used-vehicles-in-stock/pdp.toyota-rav4-abc",
        source_site="https://www.toyota.co.uk/used-vehicles-in-stock",
    )


class ParseFormTest(unittest.TestCase):
    def test_builds_criteria_from_form_fields(self):
        criteria = web.parse_form(
            {
                "brand": ["Toyota", "Lexus"],
                "model": ["Toyota:RAV4"],
                "max_price": ["30,000"],
                "max_mileage": [""],
                "min_year": ["2021"],
                "fuel": ["Hybrid"],
                "transmission": ["Automatic"],
            }
        )
        self.assertEqual(criteria.models, {"Toyota": ["RAV4"], "Lexus": []})
        self.assertEqual(criteria.max_price, 30000)
        self.assertIsNone(criteria.max_mileage)
        self.assertEqual(criteria.min_year, 2021)
        self.assertEqual(criteria.fuel_types, ["Hybrid"])
        self.assertEqual(criteria.transmissions, ["Automatic"])

    def test_requires_a_brand(self):
        with self.assertRaises(ValueError):
            web.parse_form({"max_price": ["20000"]})

    def test_rejects_non_numeric_price(self):
        with self.assertRaises(ValueError):
            web.parse_form({"brand": ["Toyota"], "max_price": ["cheap"]})


class RenderTest(unittest.TestCase):
    def test_form_keeps_previous_choices(self):
        page = web.render_page(OPTIONS, {"brand": ["Lexus"], "model": ["Lexus:NX"], "max_price": ["25000"]}, None, None)
        self.assertIn('name="brand" value="Lexus" checked', page)
        self.assertIn('name="brand" value="Toyota">', page)
        self.assertIn('name="model" value="Lexus:NX" checked', page)
        self.assertIn('name="max_price" value="25000"', page)

    def test_results_link_to_listing_and_source_site_and_escape_text(self):
        page = web.render_page(OPTIONS, {"brand": ["Toyota"]}, [make_listing()], None)
        self.assertIn('href="https://www.toyota.co.uk/used-vehicles-in-stock/pdp.toyota-rav4-abc"', page)
        self.assertIn(">www.toyota.co.uk</a>", page)
        self.assertIn("Icon &lt;Hybrid&gt;", page)
        self.assertIn("£21,146", page)

    def test_models_listed_alphabetically(self):
        page = web.render_page(OPTIONS, {}, None, None)
        self.assertLess(page.index('value="Toyota:RAV4"'), page.index('value="Toyota:Yaris"'))

    def test_empty_results_say_so(self):
        self.assertIn("No approved listings match.", web.render_page(OPTIONS, {"brand": ["Toyota"]}, [], None))


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), web.make_handler(OPTIONS))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def get(self, path: str) -> tuple[int, str]:
        try:
            with urllib.request.urlopen(self.base + path) as response:
                return response.status, response.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    def test_blank_form(self):
        status, body = self.get("/")
        self.assertEqual(status, 200)
        self.assertIn("Find top 10", body)
        self.assertNotIn("approved listings</h2>", body)

    def test_search_shows_results(self):
        with mock.patch.object(web.search_module, "search", return_value=[make_listing()]) as search:
            status, body = self.get("/?brand=Toyota&model=Toyota%3ARAV4&max_price=30000")
        self.assertEqual(status, 200)
        self.assertIn("Top 1 approved listings", body)
        self.assertEqual(search.call_args.args[0].models, {"Toyota": ["RAV4"]})
        self.assertIs(search.call_args.args[1], OPTIONS)

    def test_unknown_model_is_400(self):
        status, body = self.get("/?brand=Toyota&model=Toyota%3ASupra")
        self.assertEqual(status, 400)
        self.assertIn("Unknown Toyota models", body)

    def test_bad_input_is_400_with_message(self):
        status, body = self.get("/?max_price=20000")
        self.assertEqual(status, 400)
        self.assertIn("Choose at least one brand.", body)

    def test_search_failure_is_500_with_message(self):
        with mock.patch.object(web.search_module, "search", side_effect=RuntimeError("site down")):
            with mock.patch.object(web.traceback, "print_exc"):
                status, body = self.get("/?brand=Toyota")
        self.assertEqual(status, 500)
        self.assertIn("Search failed: site down", body)


if __name__ == "__main__":
    unittest.main()
