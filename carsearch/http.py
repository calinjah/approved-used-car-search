"""Minimal HTTP helpers. Any non-200 response raises."""

import json
import urllib.request

USER_AGENT = "Mozilla/5.0 (compatible; approved-used-car-search/0.1)"
TIMEOUT_SECONDS = 30


class HttpError(RuntimeError):
    pass


def build_get_request(url: str) -> urllib.request.Request:
    # Without an Accept header, toyota.co.uk and lexus.co.uk serve a page with no filter state.
    return urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})


def get_text(url: str) -> str:
    request = build_get_request(url)
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        if response.status != 200:
            raise HttpError(f"GET {url} returned HTTP {response.status}")
        return response.read().decode("utf-8")


def post_json(url: str, body: dict) -> dict:
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"User-Agent": USER_AGENT, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        if response.status != 200:
            raise HttpError(f"POST {url} returned HTTP {response.status}")
        return json.loads(response.read().decode("utf-8"))
