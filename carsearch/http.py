"""Minimal HTTP helpers. Any non-200 response raises."""

import json
import urllib.request

USER_AGENT = "Mozilla/5.0 (compatible; approved-used-car-search/0.1)"
TIMEOUT_SECONDS = 30


class HttpError(RuntimeError):
    pass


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
