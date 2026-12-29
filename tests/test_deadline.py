"""The scan time limit, tested against real sockets on localhost."""

import socket
import threading
import time

import httpx
import pytest

from sitecheck.deadline import Deadline
from sitecheck.fetcher import FetchError, fetch
from sitecheck.redirect import check_https_redirect
from sitecheck.tls import check_tls


@pytest.fixture
def slow_server():
    """Start a server that sends `first`, then one more byte every 50 ms."""
    stop = threading.Event()
    listeners = []

    def start(first: bytes) -> int:
        listener = socket.create_server(("127.0.0.1", 0))
        listeners.append(listener)

        def serve(conn: socket.socket) -> None:
            with conn:
                try:
                    conn.sendall(first)
                    while not stop.wait(0.05):
                        conn.sendall(b"x")
                except OSError:
                    pass

        def accept() -> None:
            while True:
                try:
                    conn, _ = listener.accept()
                except OSError:
                    return
                threading.Thread(target=serve, args=(conn,), daemon=True).start()

        threading.Thread(target=accept, daemon=True).start()
        return listener.getsockname()[1]

    yield start
    stop.set()
    for listener in listeners:
        listener.close()


SLOW_HEADERS = b"HTTP/1.1 200 OK\r\nX-Slow: "


def test_slow_headers_stop_at_the_deadline(slow_server):
    port = slow_server(SLOW_HEADERS)
    started = time.monotonic()
    with Deadline(0.5) as deadline, pytest.raises(FetchError, match="too long"):
        fetch(f"http://127.0.0.1:{port}/", deadline, timeout=5)
    assert time.monotonic() - started < 3


def test_slow_redirect_check_stops_at_the_deadline(slow_server):
    port = slow_server(SLOW_HEADERS)
    started = time.monotonic()
    with Deadline(0.5) as deadline:
        redirected, message = check_https_redirect(f"127.0.0.1:{port}", deadline, timeout=5)
    assert redirected is None
    assert "too long" in message
    assert time.monotonic() - started < 3


def test_slow_tls_handshake_stops_at_the_deadline(slow_server):
    # Header of a 16 KB TLS handshake record whose content never completes.
    port = slow_server(b"\x16\x03\x03\x40\x00\x02")
    started = time.monotonic()
    with Deadline(0.5) as deadline:
        info = check_tls("127.0.0.1", port=port, timeout=5, deadline=deadline)
    assert info.valid is False
    assert time.monotonic() - started < 3


def test_slow_https_handshake_stops_at_the_deadline(slow_server):
    port = slow_server(b"\x16\x03\x03\x40\x00\x02")
    started = time.monotonic()
    with Deadline(0.5) as deadline, pytest.raises(FetchError):
        fetch(f"https://127.0.0.1:{port}/", deadline, timeout=5)
    assert time.monotonic() - started < 3


def test_no_request_starts_after_the_deadline():
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("must not be called")

    with Deadline(0) as deadline, pytest.raises(FetchError, match="too long"):
        fetch("https://a.example/", deadline, transport=httpx.MockTransport(handler))
