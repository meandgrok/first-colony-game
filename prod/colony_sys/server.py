#!/usr/bin/env python3
"""First Colony · elle.fco: tiny static server.

Binds 127.0.0.1 by default. LAN only when FCO_HOST is set AND a passphrase
is available from FCO_LAN_FILE (SURFACE_LAN_PASS in the ROM Surface lan.local,
same file FIND and THE FILE CABINET use). Loopback always passes. Anyone else
meets the passphrase gate (cookie fco_lan). The passphrase is never printed.
"""

from __future__ import annotations

import json
import mimetypes
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent
ROM = ROOT.parent.parent
ASSETS = ROM / "prod" / "assets"
HOST = (os.environ.get("FCO_HOST") or "127.0.0.1").strip() or "127.0.0.1"
PORT = int(os.environ.get("FCO_PORT") or "43162")
SKU = "elle.fco"
COOKIE = "fco_lan"
TITLE = "First Colony"
LAN_FILE = os.environ.get("FCO_LAN_FILE", "")

mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")

sys.path.insert(0, str(ROOT))
import lan_gate  # noqa: E402  (First Colony's own copy; cookie fco_lan)


def read_passphrase(path: str) -> str:
    """SURFACE_LAN_PASS (or FCO_LAN_PASS) from a git-ignored *.local file. Never logged."""
    if not path:
        return ""
    try:
        for ln in Path(path).read_text(encoding="utf-8-sig").splitlines():
            k, _, v = ln.strip().partition("=")
            if k.strip() in ("SURFACE_LAN_PASS", "FCO_LAN_PASS") and v.strip():
                return v.strip()
    except OSError:
        return ""
    return ""


def is_loopback_host(host: str) -> bool:
    return host in ("127.0.0.1", "localhost", "::1")


LAN_PASS = os.environ.get("FCO_LAN_PASS") or os.environ.get("LAN_PASS") or ""
if LAN_FILE and not LAN_PASS:
    LAN_PASS = read_passphrase(LAN_FILE)


def asset_list() -> list[str]:
    if not ASSETS.is_dir():
        return []
    out = []
    for p in sorted(ASSETS.rglob("*.png")):
        out.append(p.relative_to(ASSETS).as_posix())
    return out


class Handler(SimpleHTTPRequestHandler):
    server_version = "FirstColony/1"

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):  # quiet — never log the passphrase
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _let_in(self) -> bool:
        if lan_gate.is_local(self):
            return True
        if not LAN_PASS:
            self.close_connection = True
            self._json({"ok": False, "error": "First Colony is local only"}, 403)
            return False
        return lan_gate.gate(self, LAN_PASS, COOKIE, TITLE)

    def translate_path(self, path):
        p = unquote(urlparse(path).path)
        if p.startswith("/assets/"):
            rel = p[len("/assets/"):]
            target = (ASSETS / rel).resolve()
            if ASSETS.resolve() in target.parents or target == ASSETS.resolve():
                return str(target)
            return str(ROOT / "__nope__")
        return super().translate_path(path)

    def do_POST(self):
        self._let_in()  # login POST is answered inside the gate

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self._let_in():
            return
        p = urlparse(self.path).path
        if p == "/api/health":
            return self._json({"ok": True, "sku": SKU, "port": PORT,
                               "lan": bool(LAN_PASS) and not is_loopback_host(HOST)})
        if p == "/api/assets":
            return self._json({"files": asset_list()})
        return super().do_GET()


def main() -> int:
    host, port = HOST, PORT
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    if not is_loopback_host(host) and not LAN_PASS:
        print(f"First Colony: refusing to bind {host} without a LAN passphrase in a *.local file", file=sys.stderr)
        return 2
    srv = ThreadingHTTPServer((host, port), Handler)
    lan = "LAN gate on" if (not is_loopback_host(host) and LAN_PASS) else (
        "LAN bound, no passphrase: loopback only" if not is_loopback_host(host) else "loopback"
    )
    print(f"First Colony ({SKU}) on http://{host}:{port}/ ({lan})", flush=True)
    srv.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
