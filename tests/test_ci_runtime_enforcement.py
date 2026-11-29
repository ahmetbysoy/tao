"""CI Runtime Test Enforcement Verification.

Ensures GitHub Actions actually executes Node/esbuild and React/Chromium runtime tests
(VIS-004, VIS-007, VIS-010, and future runtime suites) rather than running pytest
before `npm ci` / Playwright installation and silently returning early.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from tests.runtime_test_helpers import (
    require_esbuild_and_playwright,
    require_esbuild_node,
)

REPO = Path(__file__).resolve().parents[1]
WORKFLOW = REPO / ".github" / "workflows" / "ruthless-deploy.yml"
TESTS_DIR = REPO / "tests"


def test_ci_workflow_installs_frontend_and_playwright_before_pytest():
    yml = WORKFLOW.read_text(encoding="utf-8")

    idx_npm_ci = yml.find("run: npm ci")
    idx_pw_install = yml.find("playwright install --with-deps chromium")
    idx_require_env = yml.find('TAO_REQUIRE_RUNTIME_TESTS: "1"')
    idx_pytest = yml.find("run: pytest -v")

    assert idx_npm_ci != -1, "CI workflow must run `npm ci`"
    assert idx_pw_install != -1, "CI workflow must install Playwright Chromium with deps"
    assert idx_require_env != -1, "CI workflow must enforce TAO_REQUIRE_RUNTIME_TESTS=1"
    assert idx_pytest != -1, "CI workflow must run pytest"

    assert idx_npm_ci < idx_pytest, "`npm ci` MUST run BEFORE `pytest` in CI"
    assert idx_pw_install < idx_pytest, "Playwright Chromium install MUST run BEFORE `pytest` in CI"
    assert idx_require_env < idx_pytest, "TAO_REQUIRE_RUNTIME_TESTS must be set on the pytest step"


def test_no_silent_early_return_on_missing_esbuild_or_playwright():
    silent_esbuild = re.compile(r"if not .*esbuild.*:\s*\n(?:\s*#.*\n)*\s*return\b")
    silent_playwright = re.compile(
        r"from playwright\.sync_api import sync_playwright\s*\n\s*except[^\n]*:\s*\n(?:\s*#.*\n)*\s*return\b"
    )
    for test_file in sorted(TESTS_DIR.glob("test_*.py")):
        src = test_file.read_text(encoding="utf-8")
        assert not silent_esbuild.search(src), (
            f"{test_file.name} has a silent early return when esbuild is missing; "
            "use tests.runtime_test_helpers instead."
        )
        assert not silent_playwright.search(src), (
            f"{test_file.name} has a silent early return when playwright is missing; "
            "use tests.runtime_test_helpers instead."
        )


def test_runtime_guards_fail_loudly_when_ci_enforced_and_skip_when_bare_local(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    fake_repo = tmp_path / "empty_repo"
    fake_repo.mkdir()

    # In CI or with TAO_REQUIRE_RUNTIME_TESTS=1, missing runtime deps MUST fail (AssertionError)
    monkeypatch.setenv("CI", "true")
    monkeypatch.delenv("TAO_REQUIRE_RUNTIME_TESTS", raising=False)
    with pytest.raises(AssertionError, match="node_modules/esbuild"):
        require_esbuild_node(fake_repo)
    with pytest.raises(AssertionError, match="esbuild binary"):
        require_esbuild_and_playwright(fake_repo)

    monkeypatch.delenv("CI", raising=False)
    monkeypatch.setenv("TAO_REQUIRE_RUNTIME_TESTS", "1")
    with pytest.raises(AssertionError, match="node_modules/esbuild"):
        require_esbuild_node(fake_repo)
    with pytest.raises(AssertionError, match="esbuild binary"):
        require_esbuild_and_playwright(fake_repo)

    # Outside CI on a bare Python-only machine, explicit pytest.skip (NEVER silent PASS)
    monkeypatch.delenv("CI", raising=False)
    monkeypatch.delenv("TAO_REQUIRE_RUNTIME_TESTS", raising=False)
    with pytest.raises(pytest.skip.Exception):
        require_esbuild_node(fake_repo)
    with pytest.raises(pytest.skip.Exception):
        require_esbuild_and_playwright(fake_repo)
