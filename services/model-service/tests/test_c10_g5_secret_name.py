"""G5 — env-var NAME consistency (names only; never reads values)."""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
SKIP_DIRS = {
    ".git",
    "node_modules",
    "data",
    ".next",
    "dist",
    "coverage",
    "__pycache__",
    ".turbo",
    "_archive",
    "__tests__",
    "tests",
}
CODE_SUFFIXES = {
    ".ts",
    ".tsx",
    ".js",
    ".mjs",
    ".cjs",
    ".py",
    ".sh",
    ".kt",
    ".yml",
    ".yaml",
}
FORBIDDEN_ALIASES = (
    "NEXT_PUBLIC_INTERNAL_API_SECRET",
    "x-internal-api-secret",
    "INTERNAL_API_KEY",
)
SCAN_ROOTS = (
    REPO / "apps" / "web",
    REPO / "services" / "model-service",
    REPO / "scripts",
)


def _iter_code(root: Path):
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.suffix not in CODE_SUFFIXES:
            continue
        yield path


def test_internal_secret_name_is_internal_api_secret() -> None:
    hits: list[str] = []
    for root in SCAN_ROOTS:
        if not root.is_dir():
            continue
        for path in _iter_code(root):
            text = path.read_text(encoding="utf-8", errors="replace")
            for alias in FORBIDDEN_ALIASES:
                if alias in text:
                    hits.append(f"{path.relative_to(REPO)}:{alias}")
    assert hits == []


def test_guard_and_outbound_share_header_and_env_names() -> None:
    ops = (REPO / "services/model-service/src/ops_auth.py").read_text(
        encoding="utf-8"
    )
    guard = (REPO / "services/model-service/src/service_guard.py").read_text(
        encoding="utf-8"
    )
    web = (REPO / "apps/web/lib/auth/internal-secret.ts").read_text(
        encoding="utf-8"
    )
    web_env = (REPO / "apps/web/lib/auth/internal-secret-env.ts").read_text(
        encoding="utf-8"
    )
    for src in (ops, guard, web, web_env):
        assert "INTERNAL_API_SECRET" in src
        assert "x-kosedge-secret" in src
    assert 'os.environ.get("INTERNAL_API_SECRET")' in ops
    assert "process.env.INTERNAL_API_SECRET" in web_env


def test_http_remat_and_export_and_smoke_use_the_c10_name() -> None:
    remat = (
        REPO / "services/model-service/src/services/nfl_camp_sot_queue.py"
    ).read_text(encoding="utf-8")
    assert "configured_internal_api_secret" in remat
    assert "x-kosedge-secret" in remat
    assert "INTERNAL_API_SECRET not configured" in remat

    export = (REPO / "apps/web/scripts/export_kei_lines_nfl.py").read_text(
        encoding="utf-8"
    )
    assert 'os.environ.get("INTERNAL_API_SECRET")' in export
    assert "x-kosedge-secret" in export

    smoke = (REPO / "scripts/nfl/final_smoke_season_engine.py").read_text(
        encoding="utf-8"
    )
    assert 'os.environ.get("INTERNAL_API_SECRET")' in smoke
    assert "x-kosedge-secret" in smoke
    assert "_auth_gate_detail" in smoke


def test_final_smoke_auth_headers_never_empty(monkeypatch) -> None:
    import importlib.util

    path = REPO / "scripts/nfl/final_smoke_season_engine.py"
    spec = importlib.util.spec_from_file_location("final_smoke_season_engine", path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
    assert mod._auth_headers() == {}
    assert "401" in mod._auth_gate_detail(401)
    assert "503" in mod._auth_gate_detail(503)
    assert "INTERNAL_API_SECRET" in mod._auth_gate_detail(401)

    monkeypatch.setenv("INTERNAL_API_SECRET", "   ")
    assert mod._auth_headers() == {}

    monkeypatch.setenv("INTERNAL_API_SECRET", "test-synthetic-secret-not-real")
    headers = mod._auth_headers()
    assert headers == {"x-kosedge-secret": "test-synthetic-secret-not-real"}
    assert headers["x-kosedge-secret"].strip() != ""
    assert "x-kosedge-secret present" in mod._auth_gate_detail(401)
