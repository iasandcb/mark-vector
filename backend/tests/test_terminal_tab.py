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
    assert 'id="terminal-add-btn"' in html
    assert 'id="terminal-address-toggle"' in html
    assert 'id="terminal-tabs"' in html
    assert 'id="terminal-frames"' in html
    assert 'id="terminal-reset-btn"' in html
    assert 'id="terminal-open-btn"' not in html
    assert "<iframe" not in html.split('id="terminal-view"', 1)[1].split('id="analysis-view"', 1)[0]


def test_terminal_labels_include_korean():
    text = (ROOT / "frontend" / "static" / "js" / "i18n.js").read_text(encoding="utf-8")
    assert '"terminal.title": "터미널"' in text
    assert '"preview.title": "미리보기"' in text
    assert '"terminal.reset": "기본값"' in text
    assert '"terminal.tabLabel": "터미널 {n}"' in text
    assert '"terminal.hideAddress": "주소 숨기기"' in text
    assert '"terminal.openTitle": "이 칸에 터미널 탭을 하나 더 엽니다"' in text
    assert '"terminal.tabSwitchHint": "⌃⌥←/→ 이전/다음 탭 · ⌃⌥1–9 탭 바로 이동"' in text
    assert '"shortcuts.terminalTabPrevNext": "이전 / 다음 터미널 탭"' in text
    assert '"shortcuts.terminalTabSelect": "터미널 탭 1–9로 바로 이동"' in text
    assert '"shortcuts.runCodeBlock": "코드 블록 터미널에서 실행"' in text
    assert '"terminal.runNoBlock": "커서가 코드 블록 안에 있지 않습니다."' in text
    assert '"terminal.runEmpty": "실행할 코드가 비어 있습니다."' in text
    bridge = (ROOT / "frontend" / "static" / "js" / "terminal-iframe-bridge.js").read_text(encoding="utf-8")
    assert "mark-vector:terminal-hotkey" in bridge
    assert "mark-vector:terminal-focus" in bridge
    assert "mark-vector:terminal-input" in bridge
    assert "mark-vector:terminal-ready" in bridge
    pane = (ROOT / "frontend" / "static" / "js" / "terminal-pane.mjs").read_text(encoding="utf-8")
    assert "isTrustedTerminalHotkeySource" in pane
    assert "iframe.focus()" in pane or "frame.focus()" in pane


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
        "frontend/static/js/terminal-tabs.test.mjs",
        "frontend/static/js/terminal-hotkeys.test.mjs",
        "frontend/static/js/fenced-code-run.test.mjs",
        "frontend/static/js/terminal-input.test.mjs",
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
