"""Unit tests for ops_auth — synthetic secrets only."""

from __future__ import annotations

from types import SimpleNamespace

import hmac
import inspect

import pytest
from fastapi import HTTPException

from src import ops_auth
from src.ops_auth import (
    outbound_kosedge_secret_headers,
    require_kosedge_internal,
    secrets_equal,
)


SYNTHETIC = "test-synthetic-secret-not-real"  # pragma: allowlist secret


class _Headers:
    def __init__(self, secret: str | None) -> None:
        self._secret = secret

    def get(self, key: str, default: str | None = None) -> str | None:
        if key.lower() == "x-kosedge-secret":
            return self._secret
        return default


def _req(secret: str | None) -> SimpleNamespace:
    return SimpleNamespace(headers=_Headers(secret))


def test_secrets_equal_accepts_match() -> None:
    assert secrets_equal(SYNTHETIC, SYNTHETIC) is True


def test_secrets_equal_rejects_mismatch_and_length() -> None:
    assert secrets_equal("aaaa", "bbbb") is False
    assert secrets_equal("short", SYNTHETIC) is False
    assert secrets_equal(SYNTHETIC, "") is False


def test_ops_auth_source_uses_compare_digest() -> None:
    src = inspect.getsource(ops_auth)
    assert "hmac.compare_digest" in src
    assert "got != expected" not in inspect.getsource(require_kosedge_internal)
    assert inspect.getsource(secrets_equal).count("compare_digest") >= 1
    # Guard against falling back to plain equality on the live secret.
    live = inspect.getsource(require_kosedge_internal)
    assert "secrets_equal" in live


def test_require_unset_secret_is_503(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
    with pytest.raises(HTTPException) as exc:
        require_kosedge_internal(_req(SYNTHETIC))
    assert exc.value.status_code == 503
    assert "not configured" in str(exc.value.detail)


def test_require_empty_secret_is_503(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", "   ")
    with pytest.raises(HTTPException) as exc:
        require_kosedge_internal(_req(SYNTHETIC))
    assert exc.value.status_code == 503


def test_require_missing_header_is_401(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    with pytest.raises(HTTPException) as exc:
        require_kosedge_internal(_req(None))
    assert exc.value.status_code == 401


def test_require_wrong_secret_is_401(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    with pytest.raises(HTTPException) as exc:
        require_kosedge_internal(_req("wrong-synthetic-secret-not-real"))
    assert exc.value.status_code == 401


def test_require_matching_secret_ok(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    assert require_kosedge_internal(_req(SYNTHETIC)) == "internal"


def test_outbound_headers_fail_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
    with pytest.raises(RuntimeError, match="not configured"):
        outbound_kosedge_secret_headers()
    monkeypatch.setenv("INTERNAL_API_SECRET", "   ")
    with pytest.raises(RuntimeError, match="not configured"):
        outbound_kosedge_secret_headers()


def test_outbound_headers_never_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    headers = outbound_kosedge_secret_headers()
    assert headers == {"x-kosedge-secret": SYNTHETIC}
    assert headers["x-kosedge-secret"].strip() != ""


def test_compare_digest_called_for_match(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[bytes, bytes]] = []
    real = hmac.compare_digest

    def _spy(a: bytes, b: bytes) -> bool:  # type: ignore[override]
        calls.append((a, b))
        return real(a, b)

    monkeypatch.setattr(hmac, "compare_digest", _spy)
    assert secrets_equal(SYNTHETIC, SYNTHETIC) is True
    assert calls
    assert calls[0][0] == SYNTHETIC.encode("utf-8")
