"""Per-visitor session storage.

Every browser / phone sends its own random session id (header ``X-Session-Id`` or query
``?sid=``). Each id gets its own SessionReporter, so on a public server one visitor never
sees another visitor's results. Only numeric scores are stored, never images, and idle
sessions are deleted automatically.
"""

from __future__ import annotations

import re
import threading
import time
from typing import Dict, Optional, Tuple

from modules.reporter import SessionReporter

DEFAULT_SESSION = "default"
_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def clean_session_id(raw: Optional[str]) -> str:
    """Return a safe session id; anything missing or malformed maps to the default session."""
    if raw and _ID_RE.match(raw.strip()):
        return raw.strip()
    return DEFAULT_SESSION


class SessionStore:
    """Thread-safe map of session id -> SessionReporter with idle expiry and a size cap."""

    def __init__(self, ttl_seconds: int = 2 * 60 * 60, max_sessions: int = 500) -> None:
        self.ttl_seconds = ttl_seconds
        self.max_sessions = max_sessions
        self._lock = threading.Lock()
        self._sessions: Dict[str, Tuple[SessionReporter, float]] = {}

    def get(self, session_id: Optional[str]) -> SessionReporter:
        sid = clean_session_id(session_id)
        now = time.monotonic()
        with self._lock:
            self._expire(now)
            entry = self._sessions.get(sid)
            reporter = entry[0] if entry else SessionReporter()
            self._sessions[sid] = (reporter, now)
            if len(self._sessions) > self.max_sessions:
                # Drop the least recently used session (never the default one).
                oldest = min(
                    (k for k in self._sessions if k != DEFAULT_SESSION),
                    key=lambda k: self._sessions[k][1],
                    default=None,
                )
                if oldest:
                    del self._sessions[oldest]
            return reporter

    def drop(self, session_id: Optional[str]) -> None:
        with self._lock:
            self._sessions.pop(clean_session_id(session_id), None)

    def __len__(self) -> int:
        with self._lock:
            return len(self._sessions)

    def _expire(self, now: float) -> None:
        stale = [
            k for k, (_, seen) in self._sessions.items() if k != DEFAULT_SESSION and now - seen > self.ttl_seconds
        ]
        for k in stale:
            del self._sessions[k]
