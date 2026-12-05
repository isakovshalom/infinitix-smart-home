"""Runs the Hebrew shopping-text parser tests (tests/js/*.test.mjs) with Node, when Node is installed."""

import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_hebrew_parser_suite():
    root = Path(__file__).parent
    res = subprocess.run(["node", "--test", str(root / "js" / "shoptext.test.mjs")], capture_output=True, text=True, timeout=120)
    assert res.returncode == 0, res.stdout[-3000:] + res.stderr[-1000:]
