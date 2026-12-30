#!/usr/bin/env python3
"""ttyd 기본 index.html에 mark-vector 터미널 브리지를 넣습니다.

브리지는 ttyd가 WebSocket을 열기 전에 실행되어야 하므로 <head> 바로 뒤에
인라인합니다. 결과는 ttyd -I 로 넘깁니다.

예:
  python3 scripts/build-ttyd-index.py --from-url http://127.0.0.1:7681/ \\
    --out ~/.config/ttyd/markvector-index.html
"""

from __future__ import annotations

import argparse
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

MARKER_START = "<!-- mark-vector-terminal-bridge -->"
MARKER_END = "<!-- /mark-vector-terminal-bridge -->"
HEAD_OPEN = re.compile(r"<head\b[^>]*>", re.IGNORECASE)
INJECTED = re.compile(
    re.escape(MARKER_START) + r".*?" + re.escape(MARKER_END),
    re.DOTALL,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_BRIDGE = ROOT / "frontend" / "static" / "js" / "terminal-iframe-bridge.js"


def read_bridge(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    if "</script>" in text.lower():
        raise SystemExit(f"브리지 파일에 </script>가 있어 인라인할 수 없습니다: {path}")
    if "mark-vector:terminal-hotkey" not in text:
        raise SystemExit(f"브리지 파일이 아닙니다: {path}")
    return text


def fetch_index(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "mark-vector-ttyd-index"})
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            charset = response.headers.get_content_charset() or "utf-8"
            return response.read().decode(charset)
    except urllib.error.URLError as exc:
        raise SystemExit(f"ttyd index를 가져오지 못했습니다: {url} ({exc})") from exc


def inject_bridge(html: str, bridge: str) -> str:
    snippet = (
        f"{MARKER_START}<script>\n{bridge.rstrip()}\n</script>{MARKER_END}"
    )
    stripped = INJECTED.sub("", html)
    match = HEAD_OPEN.search(stripped)
    if not match:
        raise SystemExit("index HTML에 <head>가 없습니다.")
    insert_at = match.end()
    return stripped[:insert_at] + snippet + stripped[insert_at:]


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--from-file", type=Path, help="저장해 둔 ttyd index.html")
    source.add_argument(
        "--from-url",
        help="실행 중인 ttyd 주소. 기본값은 http://127.0.0.1:7681/",
    )
    parser.add_argument("--bridge", type=Path, default=DEFAULT_BRIDGE)
    parser.add_argument("--out", type=Path, required=True, help="만들 index.html 경로")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    if args.from_file:
        html = args.from_file.read_text(encoding="utf-8")
    else:
        html = fetch_index(args.from_url or "http://127.0.0.1:7681/")
    bridge = read_bridge(args.bridge)
    out = inject_bridge(html, bridge)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(out, encoding="utf-8")
    print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
