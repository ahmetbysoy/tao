"""Shared CI/local environment guards for Node/esbuild + Playwright runtime tests.

Guarantees that runtime browser/TypeScript tests NEVER silently early-return as
false-green PASSED results:
- In CI (`CI=true`) or when `TAO_REQUIRE_RUNTIME_TESTS=1`, missing `esbuild` or
  `playwright` fails the test loudly with `AssertionError`.
- In bare local Python-only environments without frontend/browser deps, the test
  explicitly reports `pytest.skip(...)` rather than silently passing.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest


def is_runtime_tests_required() -> bool:
    return (
        os.environ.get("CI", "").lower() in ("1", "true", "yes")
        or os.environ.get("TAO_REQUIRE_RUNTIME_TESTS", "").lower() in ("1", "true", "yes")
    )


def require_esbuild_node(repo: Path) -> Path:
    """Require `node_modules/esbuild` for TypeScript runtime execution via Node."""
    esbuild_dir = repo / "node_modules" / "esbuild"
    if esbuild_dir.exists():
        return esbuild_dir

    msg = (
        f"node_modules/esbuild not found at {esbuild_dir}. "
        "Run `npm ci` before pytest (mandatory in CI / TAO_REQUIRE_RUNTIME_TESTS=1)."
    )
    if is_runtime_tests_required():
        raise AssertionError(msg)
    pytest.skip(msg)


def require_esbuild_and_playwright(repo: Path) -> Path:
    """Require both the `esbuild` binary and Python `playwright` for Chromium React tests."""
    strict = is_runtime_tests_required()

    esbuild_bin = repo / "node_modules" / ".bin" / "esbuild"
    if not esbuild_bin.exists():
        esbuild_bin = repo / "node_modules" / "esbuild" / "bin" / "esbuild"
    if not esbuild_bin.exists():
        msg = (
            f"esbuild binary not found under {repo / 'node_modules'}. "
            "Run `npm ci` before pytest (mandatory in CI / TAO_REQUIRE_RUNTIME_TESTS=1)."
        )
        if strict:
            raise AssertionError(msg)
        pytest.skip(msg)

    try:
        import playwright.sync_api  # noqa: F401
    except Exception as exc:
        msg = (
            f"Python playwright unavailable ({exc}). "
            "Install `playwright` and Chromium (`python -m playwright install --with-deps chromium`) "
            "before pytest (mandatory in CI / TAO_REQUIRE_RUNTIME_TESTS=1)."
        )
        if strict:
            raise AssertionError(msg)
        pytest.skip(msg)

    return esbuild_bin
