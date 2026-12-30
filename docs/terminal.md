[목차](README.md) · [README](../README.md)

## 터미널

오른쪽 미리보기 칸의 **터미널** 탭은 이 컴퓨터(또는 Tailscale 등)에서 띄운 터미널 페이지를 iframe으로 넣습니다. 기본 주소는 ttyd의 `http://localhost:7681/`입니다. 화면 배치는 [화면](ui.md)을 보세요.

### 주소와 칸

칸 머리에서 **미리보기 / 평가 / 형식화 / 터미널**을 바꿉니다. 맥은 `⌥4`, 다른 OS는 `Alt+Shift+4`로도 터미널 칸을 엽니다. 미리보기가 접혀 있으면 이 단축키가 칸을 펼칩니다.

터미널을 처음 열 때만 iframe을 만듭니다. 그 전에는 "이 탭을 처음 열 때 터미널을 불러옵니다."가 보입니다. 미리보기 등 다른 칸으로 돌아가도 iframe은 그대로 남아 세션이 유지됩니다.

주소 줄에는 **주소**, URL 입력, **저장**, **기본값**, **새로고침**이 있습니다.

- 저장한 주소는 브라우저 `localStorage`의 `mark-vector:terminal-url`에 남습니다. `http:`와 `https:`만 받고, 값은 `URL.href`로 정규화합니다. 그 외 스킴이나 빈 값은 "http:// 또는 https:// 주소를 입력하세요."를 보여 주고 이전 주소를 유지합니다.
- **기본값**은 저장된 주소를 지우고 `http://localhost:7681/`로 되돌립니다.
- **저장**과 **새로고침**은 지금 활성인 칸 안 탭에 적용됩니다. 저장한 주소는 이후 **새 탭**의 기본 주소가 됩니다.
- **주소 숨기기** / **주소 보이기**는 주소 줄을 접거나 펼칩니다. 선택은 `localStorage`의 `mark-vector:terminal-address-bar`에 `hidden` 또는 `shown`으로 남습니다. 처음에는 펼쳐져 있습니다.

iframe은 `referrerPolicy`를 `no-referrer`로 두고, 클립보드 읽기·쓰기를 허용합니다.

### 칸 안 탭

**새 탭**은 이 칸 안에 `터미널 1`, `터미널 2`, … 를 더 엽니다. 탭마다 iframe이 따로 있어 탭을 옮겨도 각 세션이 유지됩니다. 탭 이름은 만든 순서 번호이고, 닫은 번호는 다시 쓰지 않습니다.

- 탭을 누르면 그 세션으로 바뀝니다.
- 활성 탭을 닫으면 오른쪽 이웃, 없으면 왼쪽 이웃으로 옮깁니다. 비활성 탭을 닫으면 활성 탭은 그대로입니다.
- 마지막 탭을 닫으면 저장된 기본 주소로 `터미널 1`을 새로 만듭니다. 이전 iframe은 버리고 새 세션을 엽니다.

탭 줄 툴팁은 `⌃⌥←/→ 이전/다음 탭 · ⌃⌥1–9 탭 바로 이동`입니다.

### 단축키

앱 단축키 목록(`?` 또는 ⌨)의 **이동** 그룹에도 아래 키가 있습니다.

| 동작 | 맥 | 다른 OS |
|---|---|---|
| 미리보기 / 평가 / 형식화 / 터미널 | `⌥1` / `⌥2` / `⌥3` / `⌥4` | `Alt+Shift+1`–`4` |
| 이전 / 다음 터미널 탭 | `⌃⌥←` / `⌃⌥→` | `Ctrl+Alt+←` / `Ctrl+Alt+→` |
| 터미널 탭 1–9로 바로 이동 | `⌃⌥1`–`⌃⌥9` | `Ctrl+Alt+1`–`9` |
| 코드 블록을 터미널에서 실행 | `⌃⌥Enter` | `Ctrl+Alt+Enter` |

터미널 칸이 열려 있을 때 이전·다음 탭은 끝에서 반대편으로 돌아갑니다. 탭이 하나면 그 탭에 머뭅니다. `⌃⌥1`–`9`는 있는 탭만 고르고, 없는 번호는 무시합니다. 빠른 열기·본문 검색·단축키 목록이 열려 있으면 탭 단축키는 동작하지 않습니다.

숫자와 Enter는 `KeyboardEvent.code`(`Digit1`–`Digit9`, `Enter`)로 읽습니다. 맥 Option이 숫자를 `¡` 같은 기호로 바꾸거나, 한글 입력기(세벌식 390 포함)가 `e.key`를 바꿔도 같은 물리 키로 동작합니다. `Meta`, `Shift`, 조합 중(`isComposing`)이면 탭 단축키를 받지 않습니다. 숫자 패드의 `Numpad1` 등과 `NumpadEnter`는 해당하지 않습니다.

탭을 단축키로 바꾸면 새 iframe에 포커스를 주고, 그 iframe 출처로 `{ type: "mark-vector:terminal-focus" }`를 보냅니다.

포커스가 교차 출처 iframe 안에 있으면 부모 페이지는 키 입력을 받지 못합니다. 터미널 페이지에 [브리지](#ttyd에-브리지-넣기)를 넣어야 같은 단축키가 iframe 안에서도 동작합니다.

### 코드 블록 실행

편집기에 포커스가 있을 때 `Ctrl+Alt+Enter`(맥 `⌃⌥Enter`)를 누르면, 커서(`selection.main.head`)가 있는 펜스 코드 블록을 활성 터미널 탭으로 보냅니다. 여는 펜스 줄과 닫는 펜스 줄에 커서가 있어도 그 블록으로 봅니다. 닫히지 않은 펜스는 문서 끝까지가 본문입니다. 펜스 규칙은 CommonMark와 같이 앞 공백 0–3칸, 백틱 또는 물결 3개 이상입니다.

미리보기 칸이 접혀 있으면 펼치고, 오른쪽 칸이 터미널이 아니면 터미널로 바꿉니다. 포커스는 편집기에 남아서 다음 블록으로 옮겨 다시 실행할 수 있습니다. iframe이 포커스를 가져가면 최대 5초 동안 편집기 포커스를 되돌립니다.

커서가 블록 밖이면 "커서가 코드 블록 안에 있지 않습니다.", 본문이 비었거나 공백만 있으면 "실행할 코드가 비어 있습니다."를 보여 주고 터미널에는 보내지 않습니다.

언어 태그(`info` 문자열의 첫 단어, 대소문자 무시)에 따라 명령을 만듭니다.

- `bash`, `sh`, `zsh`, `shell`, `console`: 본문을 그대로 보냅니다.
- 그 밖(`python`, `py`, `python3`, 태그 없음 포함): 셸이 내용을 펼치지 않도록 `python3` 작은따옴표 heredoc으로 감쌉니다. 기본 구분자는 `__MV_PY_EOF__`이고, 본문에 그 문자열이 있으면 `__MV_PY_EOF_1__`, `__MV_PY_EOF_2__`, … 로 올립니다.

예:

````markdown
```python
print(1)
```
````

커서가 이 블록 안에 있을 때 실행하면 터미널에 다음이 들어갑니다.

```bash
python3 - <<'__MV_PY_EOF__'
print(1)
__MV_PY_EOF__
```

````markdown
```bash
echo hi
```
````

이면 `echo hi`만 보냅니다.

부모는 활성 탭 iframe 출처로 `{ type: "mark-vector:terminal-input", text, execute: true }`를 보냅니다. iframe이 `{ type: "mark-vector:terminal-ready" }`를 보내거나 로드된 뒤에 한 번만 전달합니다. 브리지가 입력을 받으면 `execute`가 참일 때 끝에 `\r`을 붙여 실행합니다.

### iframe 메시지

교차 출처 iframe과 부모는 `postMessage`로만 이야기합니다. 부모는 지금 붙어 있는 터미널 iframe의 `contentWindow`에서 온 메시지만 받습니다.

iframe → 부모:

```js
{ type: "mark-vector:terminal-hotkey", action: "prev" | "next" | "select", index?: number }
{ type: "mark-vector:terminal-ready" }
```

`select`의 `index`는 0부터 8까지의 정수입니다(`⌃⌥1`이 `0`).

부모 → iframe (대상 출처는 그 탭 URL의 `http:`/`https:` origin):

```js
{ type: "mark-vector:terminal-focus" }
{ type: "mark-vector:terminal-input", text, execute }
```

브리지(`frontend/static/js/terminal-iframe-bridge.js`)는 부모 창에서 온 메시지만 받고, 부모 출처가 `http:` 또는 `https:`인지 봅니다. `window.location.ancestorOrigins`가 있으면 그 목록에 있는 출처만 받습니다. 그래서 `https://markvector.fly.dev`, `http://localhost:8000`, `http://127.0.0.1:8000`처럼 실제로 이 페이지를 감싼 출처가 통과합니다. `ancestorOrigins`가 없는 브라우저에서는 `http:`/`https:` 부모 출처를 받습니다. iframe이 부모로 보내는 단축키·준비 메시지는 `targetOrigin` `*`이고, 부모가 `contentWindow`로 걸러 받습니다.

브리지는 ttyd WebSocket을 감싸 연 소켓을 기억합니다. 입력은 프로토콜이 `tty`인 열린 소켓에 `'0'` + UTF-8 바이트로 보내고, 그런 소켓이 없으면 xterm.js `.xterm-helper-textarea`(또는 페이지의 textarea/input)에 넣습니다. 포커스 메시지를 받으면 창과 입력 칸에 포커스를 줍니다.

### ttyd에 브리지 넣기

기본 ttyd 페이지만으로는 iframe 안 단축키와 코드 실행이 되지 않습니다. ttyd는 `-I`로 준 `index.html` 하나만 바꿔 끼우므로, 브리지는 그 HTML 안에 인라인합니다. 브리지는 ttyd가 WebSocket을 열기 전에 실행되어야 해서 `<head>` 바로 뒤에 넣습니다.

저장소의 `scripts/build-ttyd-index.py`가 실행 중인 ttyd(또는 저장해 둔 index)에서 기본 페이지를 가져와 브리지를 넣습니다.

```bash
mkdir -p ~/.config/ttyd
# 기본 페이지를 받으려면 브리지 없는 ttyd를 잠깐 띄웁니다.
ttyd -p 7681 -i 127.0.0.1 zsh
python3 scripts/build-ttyd-index.py \
  --from-url http://127.0.0.1:7681/ \
  --out ~/.config/ttyd/markvector-index.html
```

그다음 브리지가 들어간 페이지로 다시 띄웁니다.

```bash
ttyd -W -i 127.0.0.1 -I ~/.config/ttyd/markvector-index.html -t fontSize=18 zsh
```

- `-i 127.0.0.1`: 이 컴퓨터에서만 받게 합니다. ttyd 기본값은 모든 인터페이스입니다.
- `-W` (`--writable`): 브라우저에서 터미널에 입력할 수 있게 합니다. ttyd 기본은 읽기 전용이라, 이 옵션이 없으면 코드 실행과 타이핑이 들어가지 않습니다. 페이지를 연 사람은 그 셸에 명령을 보낼 수 있으므로, 쓰기 가능으로 열 때는 루프백에만 묶는 편이 안전합니다.
- `-I`: 위에서 만든 index.html
- `-t fontSize=18`: 글자 크기. 다른 클라이언트 옵션은 ttyd 문서를 보세요.
- 포트 기본값은 7681입니다.

이미 받아 둔 기본 index가 있으면 `--from-file`을 씁니다. 같은 파일에 다시 실행하면 이전 브리지 블록을 지우고 새로 넣습니다.

### HTTPS 페이지와 localhost

[markvector.fly.dev](https://markvector.fly.dev)처럼 HTTPS로 연 앱이 `http://localhost:7681/`을 iframe에 넣는 것은 혼합 콘텐츠입니다. iframe은 원래 차단 대상이지만, `localhost`와 `127.0.0.1`은 루프백이라 브라우저가 잠재적으로 신뢰할 수 있는 출처로 다루는 예외에 기댑니다.

- Chrome: 루프백 HTTP는 혼합 콘텐츠로 막지 않는 쪽으로 동작합니다. 이 저장소를 확인한 Linux의 Chrome 154 헤드리스에서도, HTTPS 부모(`https://127.0.0.1` 및 호스트를 `public.test`로 바꾼 페이지)가 `http://localhost`와 `http://127.0.0.1` iframe을 불러왔습니다. 공개 HTTPS 출처가 루프백에 닿을 때는 Chrome의 Local Network Access 권한 창이 뜰 수 있습니다. 허용하지 않으면 iframe이 비어 보일 수 있습니다.
- Safari: 이 문서를 쓰는 Linux 환경에서는 Safari를 실행하지 못했습니다. WebKit은 한동안 루프백 HTTP를 혼합 콘텐츠로 막았고, Safari 18 / iOS 18에서 HTTPS 페이지의 localhost 로드가 막힌 회귀가 있었습니다. 2025년 3월 WebKit 수정(버그 279249) 이후에는 localhost를 잠재적으로 신뢰할 수 있는 출처로 다시 허용합니다. Safari 버전에 따라 결과가 다를 수 있습니다.

막히면 다음을 쓰면 됩니다.

- 앱을 `http://localhost:8000` 또는 `http://127.0.0.1:8000`으로 엽니다. 부모와 ttyd가 둘 다 HTTP입니다.
- ttyd를 HTTPS로 띄웁니다. 예: `ttyd -S -C cert.pem -K key.pem -W -i 127.0.0.1 -I ~/.config/ttyd/markvector-index.html zsh`. 터미널 주소를 `https://localhost:7681/`처럼 저장합니다. 인증서는 그 브라우저가 신뢰해야 합니다.
- 다른 기기의 Safari처럼 localhost 대신 Tailscale HTTPS 이름이 필요하면, 그 주소를 터미널 칸에 저장합니다.

관련 코드는 `frontend/static/js/terminal-pane.mjs`, `terminal-tabs.mjs`, `terminal-url.mjs`, `terminal-hotkeys.mjs`, `terminal-input.mjs`, `fenced-code-run.mjs`, `terminal-iframe-bridge.js`입니다.
