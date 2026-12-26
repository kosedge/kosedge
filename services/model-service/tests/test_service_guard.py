"""C10 default-deny: every non-allowlisted route rejects unauthenticated traffic.

Synthetic secret only. Does not call Railway, Odds, or any live service.
"""

from __future__ import annotations

import os
import re

import pytest
from fastapi.routing import APIRoute

os.environ.setdefault(
    "DATABASE_URL", "postgresql://test:test@localhost:5432/test"
)

from fastapi.testclient import TestClient

from src.main import app
from src.service_guard import (
    PUBLIC_ALLOWLIST,
    docs_enabled,
    fastapi_docs_kwargs,
    is_public_path,
    normalize_path,
)

SYNTHETIC = "test-synthetic-secret-not-real"  # pragma: allowlist secret
WRONG = "wrong-synthetic-secret-not-real-xx"

# Pin from the Oct 17 / Dec 26 C10 audit (76 /api/jobs/* on deploy-vercel).
_EXPECTED_JOB_ROUTE_COUNT = 76

_SKIP_METHODS = frozenset({"HEAD", "OPTIONS"})
_PATH_PARAM = re.compile(r"\{[^}]+\}")


@pytest.fixture(autouse=True)
def _raw_guard_client(monkeypatch: pytest.MonkeyPatch) -> None:
    """Do not inject x-kosedge-secret — these tests are the guard."""
    monkeypatch.setenv("KOSEDGE_SERVICE_GUARD_RAW_CLIENT", "1")


def _raw_client() -> TestClient:
    return TestClient(app)


def _http_routes() -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for route in app.routes:
        if not isinstance(route, APIRoute):
            continue
        methods = sorted(
            m for m in (route.methods or set()) if m not in _SKIP_METHODS
        )
        for method in methods:
            out.append((method, route.path))
    return out


def _concrete(path: str) -> str:
    return _PATH_PARAM.sub("test", path)


def _job_paths() -> list[str]:
    return sorted(
        {
            path
            for method, path in _http_routes()
            if path.startswith("/api/jobs")
        }
    )


def test_public_allowlist_is_health_only() -> None:
    assert PUBLIC_ALLOWLIST == frozenset({"/health"})
    assert is_public_path("/health") is True
    assert is_public_path("/health/") is True
    assert is_public_path("/health/db") is False
    assert is_public_path("/health/celery") is False
    assert is_public_path("/docs") is False
    assert is_public_path("/openapi.json") is False
    assert is_public_path("/api/jobs/pull-odds-snapshot") is False
    assert normalize_path("/health/") == "/health"


def test_docs_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("KOSEDGE_ENABLE_DOCS", raising=False)
    monkeypatch.delenv("KOSEDGE_ENV", raising=False)
    monkeypatch.delenv("RAILWAY_ENVIRONMENT", raising=False)
    assert docs_enabled() is False
    kwargs = fastapi_docs_kwargs()
    assert kwargs == {
        "docs_url": None,
        "redoc_url": None,
        "openapi_url": None,
    }


def test_docs_stay_disabled_in_production_even_when_flag_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("KOSEDGE_ENABLE_DOCS", "true")
    monkeypatch.setenv("KOSEDGE_ENV", "production")
    assert docs_enabled() is False


def test_docs_enabled_only_in_isolated_dev(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KOSEDGE_ENABLE_DOCS", "1")
    monkeypatch.setenv("KOSEDGE_ENV", "development")
    assert docs_enabled() is True
    assert fastapi_docs_kwargs() == {}


def test_default_app_has_no_docs_routes() -> None:
    paths = {route.path for route in app.routes if isinstance(route, APIRoute)}
    assert "/docs" not in paths
    assert "/redoc" not in paths
    assert "/openapi.json" not in paths
    client = _raw_client()
    for path in ("/docs", "/redoc", "/openapi.json"):
        resp = client.get(path)
        assert resp.status_code in {404, 401, 403, 503}, (path, resp.status_code)


def test_health_is_public_even_when_secret_unset(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
    resp = _raw_client().get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body.get("status") == "ok"
    assert "service" in body


def test_health_subpaths_are_not_public(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    client = _raw_client()
    for path in ("/health/db", "/health/celery"):
        missing = client.get(path)
        assert missing.status_code in {401, 503}, (path, missing.status_code)
        wrong = client.get(path, headers={"x-kosedge-secret": WRONG})
        assert wrong.status_code == 401, (path, wrong.status_code)


def test_job_route_inventory_is_pinned() -> None:
    jobs = _job_paths()
    assert (
        len(jobs) == _EXPECTED_JOB_ROUTE_COUNT
    ), f"job route count {len(jobs)} != {_EXPECTED_JOB_ROUTE_COUNT}; update the pin when adding/removing /api/jobs/*"


def _guard_cases() -> list[tuple[str, str]]:
    """(method, path) for every non-allowlisted HTTP route."""
    return [
        (method, path)
        for method, path in _http_routes()
        if not is_public_path(path)
    ]


_GUARD_CASES = _guard_cases()
_GUARD_IDS = [f"{method} {path}" for method, path in _GUARD_CASES]


@pytest.mark.parametrize("method,path", _GUARD_CASES, ids=_GUARD_IDS)
def test_non_allowlisted_route_rejects_missing_header(
    method: str, path: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    resp = _raw_client().request(method, _concrete(path))
    assert resp.status_code in {401, 403, 503}, (
        method,
        path,
        resp.status_code,
        resp.text[:200],
    )


@pytest.mark.parametrize("method,path", _GUARD_CASES, ids=_GUARD_IDS)
def test_non_allowlisted_route_rejects_wrong_secret(
    method: str, path: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    resp = _raw_client().request(
        method, _concrete(path), headers={"x-kosedge-secret": WRONG}
    )
    assert resp.status_code in {401, 403}, (
        method,
        path,
        resp.status_code,
        resp.text[:200],
    )


@pytest.mark.parametrize("method,path", _GUARD_CASES, ids=_GUARD_IDS)
def test_non_allowlisted_route_fail_closed_when_secret_unset(
    method: str, path: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
    resp = _raw_client().request(
        method,
        _concrete(path),
        headers={"x-kosedge-secret": SYNTHETIC},
    )
    assert resp.status_code == 503, (
        method,
        path,
        resp.status_code,
        resp.text[:200],
    )


def test_valid_secret_is_not_rejected_by_guard(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    resp = _raw_client().get(
        "/health/celery", headers={"x-kosedge-secret": SYNTHETIC}
    )
    # Handler may 200 or 503 on celery internals — must not be 401.
    assert resp.status_code != 401
    assert resp.status_code != 403
