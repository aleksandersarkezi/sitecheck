"""One time limit for a whole scan.

Socket timeouts apply to each read, not to the scan as a whole, so a site that
keeps sending a little can stretch a scan far beyond them. A `Deadline` shuts
down the scan's connections when its time is up, which makes any read that is
still waiting on them return at once.
"""

from __future__ import annotations

import socket
import threading
import time
from typing import Any

import httpx


class Deadline:
    """Use as a context manager around the scan, and `watch()` each socket."""

    def __init__(self, seconds: float) -> None:
        self._end = time.monotonic() + seconds
        self._lock = threading.Lock()
        self._sockets: list[socket.socket] = []
        self._timer = threading.Timer(seconds, self._shut_down)
        self._timer.daemon = True

    def __enter__(self) -> Deadline:
        self._timer.start()
        return self

    def __exit__(self, *exc_info: object) -> None:
        self._timer.cancel()
        with self._lock:
            for sock in self._sockets:
                sock.close()
            self._sockets.clear()

    @property
    def expired(self) -> bool:
        return time.monotonic() >= self._end

    def watch(self, sock: socket.socket) -> None:
        """Shut `sock` down when the time is up (at once if it already is)."""
        # A duplicate handle to the same connection: wrapping a socket in TLS
        # detaches the original object, which would leave nothing to shut down.
        with self._lock:
            self._sockets.append(sock.dup())
        if self.expired:
            self._shut_down()

    def extensions(self) -> dict[str, Any]:
        """httpx request extensions that watch every connection it opens."""
        return {"trace": self._trace}

    def check(self, request: httpx.Request) -> None:
        """Raise if the time is up, so no further request is started."""
        if self.expired:
            raise httpx.ReadTimeout("the site took too long to answer", request=request)

    def _trace(self, event: str, info: dict[str, Any]) -> None:
        if event == "connection.connect_tcp.complete":
            self.watch(info["return_value"].get_extra_info("socket"))

    def _shut_down(self) -> None:
        with self._lock:
            for sock in self._sockets:
                try:
                    sock.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass  # already closed by the other side
