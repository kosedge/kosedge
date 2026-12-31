"""Shared staff/ops gate — same contract as DepthSot.

Header: x-kosedge-secret
Env: INTERNAL_API_SECRET

Fail closed: unset / empty / whitespace-only secret → 503.
Mismatch or missing header → 401.
Comparison is constant-time (hmac.compare_digest on UTF-8 bytes).
A non-ASCII header that cannot be compared cleanly is 401, not 500.
"""

from __future__ import annotations

import hmac
import os

from fastapi import HTTPException, Request


def configured_internal_api_secret() -> str:
    """Return the stripped INTERNAL_API_SECRET, or '' if unset/empty."""
    return (os.environ.get("INTERNAL_API_SECRET") or "").strip()


def outbound_kosedge_secret_headers() -> dict[str, str]:
    """Fail-closed outbound header. Never returns an empty x-kosedge-secret.

    Raises RuntimeError when INTERNAL_API_SECRET is unset/empty/whitespace.
    """
    secret = configured_internal_api_secret()
    if not secret:
        raise RuntimeError("INTERNAL_API_SECRET not configured")
    return {"x-kosedge-secret": secret}


def secrets_equal(got: str, expected: str) -> bool:
    """Constant-time equality for secret strings.

    Encodes as UTF-8 bytes. Different lengths still take a compare_digest
    call (dummy) so we never raise TypeError / ValueError to the caller.
    """
    try:
        got_b = got.encode("utf-8")
        expected_b = expected.encode("utf-8")
    except (UnicodeEncodeError, AttributeError):
        return False
    if len(got_b) != len(expected_b):
        hmac.compare_digest(expected_b, expected_b)
        return False
    return hmac.compare_digest(got_b, expected_b)


def require_kosedge_internal(request: Request) -> str:
    """Staff/ops only. Header: x-kosedge-secret."""
    expected = configured_internal_api_secret()
    raw = request.headers.get("x-kosedge-secret")
    got = (raw or "").strip()
    if not expected:
        raise HTTPException(
            status_code=503, detail="INTERNAL_API_SECRET not configured"
        )
    if not got or not secrets_equal(got, expected):
        raise HTTPException(status_code=401, detail="internal auth required")
    return "internal"
