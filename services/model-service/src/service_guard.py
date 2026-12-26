"""C10 default-deny service guard.

Every HTTP route requires x-kosedge-secret matching INTERNAL_API_SECRET
except an explicit, minimal public allowlist.

Fail closed: unset / empty INTERNAL_API_SECRET → 503 (never fall open).
Docs / OpenAPI are off unless KOSEDGE_ENABLE_DOCS is explicitly enabled
in a non-production environment.
"""

from __future__ import annotations

import os

from fastapi import HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from src.ops_auth import require_kosedge_internal

# Exact-match only. /health/db, /health/celery, readiness, prometheus stay guarded.
PUBLIC_ALLOWLIST: frozenset[str] = frozenset({"/health"})

# Isolated-dev docs switch. Production (Railway env / KOSEDGE_ENV) never enables
# /docs, /redoc, or /openapi.json even if KOSEDGE_ENABLE_DOCS is set.
_DOCS_TRUE = frozenset({"1", "true", "yes"})
_PROD_ENV = frozenset({"production", "prod"})


def normalize_path(path: str) -> str:
    if not path or path == "/":
        return "/"
    return path.rstrip("/") or "/"


def is_public_path(path: str) -> bool:
    return normalize_path(path) in PUBLIC_ALLOWLIST


def _env_name() -> str:
    return (
        os.environ.get("KOSEDGE_ENV")
        or os.environ.get("RAILWAY_ENVIRONMENT")
        or os.environ.get("RAILWAY_ENVIRONMENT_NAME")
        or ""
    ).strip().lower()


def is_production_env() -> bool:
    return _env_name() in _PROD_ENV


def docs_enabled() -> bool:
    """Interactive docs/schema — isolated dev only; fail closed in production."""
    if is_production_env():
        return False
    raw = (os.environ.get("KOSEDGE_ENABLE_DOCS") or "").strip().lower()
    return raw in _DOCS_TRUE


def fastapi_docs_kwargs() -> dict[str, None]:
    """Pass into FastAPI() to disable /docs /redoc /openapi.json by default."""
    if docs_enabled():
        return {}
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}


class C10ServiceGuardMiddleware(BaseHTTPMiddleware):
    """Default-deny: every non-allowlisted request must present a valid secret."""

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "OPTIONS":
            return await call_next(request)
        if is_public_path(request.url.path):
            return await call_next(request)
        try:
            require_kosedge_internal(request)
        except HTTPException as exc:
            return JSONResponse(
                {"detail": exc.detail}, status_code=int(exc.status_code)
            )
        return await call_next(request)
