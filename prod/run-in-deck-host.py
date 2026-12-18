#!/usr/bin/env python3
"""First Colony -> The Deck Host (desk window)."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

PROD = Path(__file__).resolve().parent
SYS = PROD / "colony_sys"
# prod -> FIRST-COLONY -> Maker_ELLE -> !POCKET_ROMS
DECK = PROD.parents[2] / "Maker_CC" / "ROM_DECK" / "shell" / "deck_host.py"
PORT = os.environ.get("FCO_PORT", "43162")
URL = f"http://127.0.0.1:{PORT}/"
HEALTH = f"http://127.0.0.1:{PORT}/api/health"


def main() -> int:
    if not (SYS / "server.py").is_file():
        print("server missing", file=sys.stderr)
        return 1
    if not DECK.is_file():
        print(f"Deck Host missing: {DECK}", file=sys.stderr)
        return 1
    cmd = [
        sys.executable,
        str(DECK),
        "--title",
        "First Colony",
        "--profile",
        "desk",
        "--width",
        os.environ.get("FCO_WIDTH", "1180"),
        "--height",
        os.environ.get("FCO_HEIGHT", "820"),
        "--url",
        URL,
        "--health",
        HEALTH,
        "--health-timeout",
        "20",
        "--spawn",
        f"{sys.executable} server.py",
        "--spawn-cwd",
        str(SYS),
    ]
    print("First Colony · elle.fco · Deck Host")
    print(f"  url: {URL}")
    return subprocess.call(cmd)


if __name__ == "__main__":
    raise SystemExit(main())
