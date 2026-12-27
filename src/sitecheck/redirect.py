"""Checks whether plain http:// traffic is redirected to https://."""

from __future__ import annotations

import httpx

from .deadline import Deadline
from .fetcher import USER_AGENT, get_headers


def check_https_redirect(
    host: str,
    deadline: Deadline,
    timeout: float = 10.0,
    transport: httpx.BaseTransport | None = None,
) -> tuple[bool | None, str]:
    """Return (redirected, message) describing whether http:// upgrades to https://.

    `transport` can be used to inject an `httpx.MockTransport` in tests.
    """
    http_url = f"http://{host}"
    try:
        with httpx.Client(
            timeout=timeout,
            headers={"User-Agent": USER_AGENT},
            transport=transport,
        ) as client:
            response = get_headers(client, http_url, deadline)
    except httpx.HTTPError as exc:
        return None, f"could not check HTTP redirect: {exc}"

    final_url = str(response.url)
    if final_url.startswith("https://"):
        return True, f"http:// redirects to {final_url}"
    return False, f"http:// does not redirect to HTTPS (ended at {final_url})"
