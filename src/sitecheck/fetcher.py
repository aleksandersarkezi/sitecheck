"""Passive HTTP fetching with user-friendly error messages.

Only ever issues a single, ordinary GET request (plus redirects). No scanning,
no fuzzing, no probing of alternate paths or methods.
"""

from __future__ import annotations

import socket
import ssl
import time

import httpx

USER_AGENT = (
    "sitecheck/0.2 (+https://github.com/aleksandersarkezi/sitecheck; passive security checker)"
)


class FetchError(Exception):
    """Raised when a site cannot be fetched, with a message safe to show users."""


MAX_REDIRECTS = 20


def get_headers(client: httpx.Client, url: str, deadline: float) -> httpx.Response:
    """GET `url` and follow redirects without ever reading a response body.

    Every check needs only the status and headers, so the body is never
    downloaded: memory and scan time stay bounded whatever a site sends. httpx's own
    `follow_redirects` reads the body of each redirect, so hops are followed
    here. `deadline` is seconds for the whole chain, checked before each hop.
    """
    give_up_at = time.monotonic() + deadline
    request = client.build_request("GET", url)
    for _ in range(MAX_REDIRECTS + 1):
        if time.monotonic() > give_up_at:
            raise httpx.ReadTimeout("redirect chain took too long", request=request)
        response = client.send(request, stream=True, follow_redirects=False)
        response.close()
        if response.next_request is None:
            return response
        request = response.next_request
    raise httpx.TooManyRedirects("Exceeded maximum allowed redirects.", request=request)


def fetch(
    url: str, timeout: float = 10.0, transport: httpx.BaseTransport | None = None
) -> httpx.Response:
    """GET `url`, following redirects, raising FetchError on any failure.

    The returned response has headers only; its body was not read.

    `transport` can be used to inject an `httpx.MockTransport` in tests.
    """
    try:
        with httpx.Client(
            timeout=timeout,
            headers={"User-Agent": USER_AGENT},
            transport=transport,
        ) as client:
            return get_headers(client, url, deadline=2 * timeout)
    except httpx.ConnectTimeout as exc:
        raise FetchError(f"connection timed out after {timeout:.0f}s") from exc
    except httpx.ConnectError as exc:
        raise FetchError(_describe_connect_error(exc)) from exc
    except httpx.TimeoutException as exc:
        raise FetchError(f"request timed out after {timeout:.0f}s") from exc
    except httpx.HTTPError as exc:
        raise FetchError(f"HTTP error: {exc}") from exc


def _describe_connect_error(exc: httpx.ConnectError) -> str:
    cause = exc.__cause__ or exc.__context__
    text = str(exc)
    if isinstance(cause, ssl.SSLCertVerificationError):
        return f"TLS certificate verification failed: {cause.verify_message or cause}"
    dns_markers = ("getaddrinfo failed", "Name or service not known")
    if isinstance(cause, socket.gaierror) or any(marker in text for marker in dns_markers):
        return "DNS resolution failed (host not found)"
    return f"could not connect: {exc}"
