"""C10: HTTP remat fallback fail-closes and never sends an empty secret header."""

from __future__ import annotations

import json

import pytest

from src.services.nfl_camp_sot_queue import http_props_layer_remat

SYNTHETIC = "test-synthetic-secret-not-real"  # pragma: allowlist secret


class _Resp:
    def __init__(self, payload: dict) -> None:
        self._raw = json.dumps(payload).encode("utf-8")

    def __enter__(self) -> "_Resp":
        return self

    def __exit__(self, *args: object) -> bool:
        return False

    def read(self) -> bytes:
        return self._raw


def _header_map(req: object) -> dict[str, str]:
    items = []
    header_items = getattr(req, "header_items", None)
    if callable(header_items):
        items = list(header_items())
    else:
        raw = getattr(req, "headers", {}) or {}
        items = list(raw.items())
    return {str(k).lower(): str(v) for k, v in items}


def test_http_remat_fail_closed_when_secret_unset(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)

    def _boom(*_a, **_k):  # pragma: no cover - must not run
        raise AssertionError("urlopen must not run when secret is unset")

    monkeypatch.setattr("urllib.request.urlopen", _boom)
    result = http_props_layer_remat(base_url="http://127.0.0.1:9")
    assert result.ok is False
    assert "INTERNAL_API_SECRET not configured" in result.error


def test_http_remat_fail_closed_when_secret_whitespace(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", "   ")

    def _boom(*_a, **_k):  # pragma: no cover
        raise AssertionError("urlopen must not run when secret is empty")

    monkeypatch.setattr("urllib.request.urlopen", _boom)
    result = http_props_layer_remat(base_url="http://127.0.0.1:9")
    assert result.ok is False
    assert "INTERNAL_API_SECRET not configured" in result.error


def test_http_remat_sends_x_kosedge_secret(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("INTERNAL_API_SECRET", SYNTHETIC)
    captured: dict[str, str] = {}

    def _urlopen(req, timeout=60):  # noqa: ANN001
        captured.update(_header_map(req))
        return _Resp({"task_id": "celery-task-1"})

    monkeypatch.setattr("urllib.request.urlopen", _urlopen)
    result = http_props_layer_remat(base_url="http://127.0.0.1:9")
    assert result.ok is True
    assert result.run_id == "celery-task-1"
    assert captured.get("x-kosedge-secret") == SYNTHETIC
    assert captured.get("x-kosedge-secret", "").strip() != ""
