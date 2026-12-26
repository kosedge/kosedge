"""Pytest defaults for C10 default-deny.

Existing TestClient tests exercise handlers, not the guard. Inject a
synthetic INTERNAL_API_SECRET header unless the test opts out via
KOSEDGE_SERVICE_GUARD_RAW_CLIENT=1 (used by test_service_guard.py).
"""

from __future__ import annotations

import os

# Must land before src.main / src.db import in other test modules.
os.environ.setdefault(
    "DATABASE_URL", "postgresql://test:test@localhost:5432/test"
)
os.environ.setdefault(
    "INTERNAL_API_SECRET",
    "test-synthetic-secret-not-real",  # pragma: allowlist secret
)

SYNTHETIC_INTERNAL_API_SECRET = (
    "test-synthetic-secret-not-real"  # pragma: allowlist secret
)
RAW_CLIENT_ENV = "KOSEDGE_SERVICE_GUARD_RAW_CLIENT"

try:
    from fastapi.testclient import TestClient as _OrigTestClient
except Exception:  # pragma: no cover - fastapi missing in some unit-only jobs
    _OrigTestClient = None  # type: ignore[misc, assignment]


def _header_keys(headers: object) -> set[str]:
    if headers is None:
        return set()
    if hasattr(headers, "keys"):
        return {str(k).lower() for k in headers.keys()}  # type: ignore[union-attr]
    if isinstance(headers, (list, tuple)):
        return {str(k).lower() for k, _v in headers}
    return set()


if _OrigTestClient is not None:

    class GuardAwareTestClient(_OrigTestClient):  # type: ignore[misc, valid-type]
        def request(self, method, url, **kwargs):  # type: ignore[no-untyped-def]
            if os.environ.get(RAW_CLIENT_ENV) == "1":
                return super().request(method, url, **kwargs)
            headers = kwargs.get("headers")
            if headers is None:
                headers = {}
                kwargs["headers"] = headers
            if "x-kosedge-secret" not in _header_keys(headers):
                secret = (os.environ.get("INTERNAL_API_SECRET") or "").strip()
                if secret:
                    if hasattr(headers, "keys") and not isinstance(
                        headers, dict
                    ):
                        headers["x-kosedge-secret"] = secret
                    elif isinstance(headers, dict):
                        headers["x-kosedge-secret"] = secret
                    else:
                        kwargs["headers"] = {
                            "x-kosedge-secret": secret,
                            **dict(headers),
                        }
            return super().request(method, url, **kwargs)

    import fastapi.testclient as _ftc

    _ftc.TestClient = GuardAwareTestClient  # type: ignore[misc, assignment]
