import unittest

from carsearch import http


class GetRequestTest(unittest.TestCase):
    def test_asks_for_html(self):
        # Regression: the brand sites drop the embedded filter state when no Accept header is sent.
        self.assertEqual(http.build_get_request("https://example.invalid").get_header("Accept"), "text/html")


if __name__ == "__main__":
    unittest.main()
