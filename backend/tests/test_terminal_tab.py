"""The preview pane's Terminal tab is a frontend embed. These tests lock
the page controls and run the URL / tab-state suites."""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_editor_page_offers_a_terminal_tab_without_loading_the_iframe():
    html = (ROOT / "frontend" / "index.html").read_text(encoding="utf-8")
    assert 'data-view="terminal"' in html
    assert 'id="terminal-view"' in html
    assert 'id="terminal-url-input"' in html
    assert 'id="terminal-reload-btn"' in html
    assert 'id="terminal-open-btn"' in html
    assert 'id="terminal-reset-btn"' in html
    frame = html.split('id="terminal-frame"', 1)[1].split(">", 1)[0]
    assert "src=" not in frame


def test_terminal_labels_include_korean():
    text = (ROOT / "frontend" / "static" / "js" / "i18n.js").read_text(encoding="utf-8")
    assert '"terminal.title": "터미널"' in text
    assert '"preview.title": "미리보기"' in text
    assert '"terminal.reset": "기본값"' in text


def test_homepage_does_not_set_a_frame_blocking_csp():
    html = (ROOT / "frontend" / "index.html").read_text(encoding="utf-8")
    lowered = html.lower()
    assert "content-security-policy" not in lowered
    assert "frame-src" not in lowered
    main = (ROOT / "backend" / "app" / "main.py").read_text(encoding="utf-8")
    assert "Content-Security-Policy" not in main
    assert "X-Frame-Options" not in main


def test_terminal_url_and_preview_view_suites():
    for script in (
        "frontend/static/js/terminal-url.test.mjs",
        "frontend/static/js/preview-view.test.mjs",
    ):
        result = subprocess.run(
            ["node", "--test", script],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        assert result.returncode == 0, result.stdout + "\n" + result.stderr
