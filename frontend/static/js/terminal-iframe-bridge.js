// Load this script in the terminal page (ttyd or a local mock) so
// Ctrl+Alt tab shortcuts still work while focus is inside the iframe.
// The parent accepts the message only from a mounted terminal iframe.
(function () {
  if (window.parent === window) return;

  var HOTKEY = "mark-vector:terminal-hotkey";
  var FOCUS = "mark-vector:terminal-focus";
  var INPUT = "mark-vector:terminal-input";
  var READY = "mark-vector:terminal-ready";
  var DIGIT = /^Digit([1-9])$/;
  var sockets = [];

  function parseHotkey(event) {
    if (!event || event.isComposing) return null;
    if (event.metaKey || event.shiftKey) return null;
    if (!(event.ctrlKey && event.altKey)) return null;
    if (event.code === "ArrowLeft") return { action: "prev" };
    if (event.code === "ArrowRight") return { action: "next" };
    var digit = DIGIT.exec(event.code || "");
    if (!digit) return null;
    return { action: "select", index: Number(digit[1]) - 1 };
  }

  function allowedParentOrigin(origin) {
    if (!origin || origin === "null") return false;
    try {
      var parsed = new URL(origin);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    } catch (err) {
      return false;
    }
    var ancestors = window.location.ancestorOrigins;
    if (ancestors && ancestors.length) {
      for (var i = 0; i < ancestors.length; i += 1) {
        if (ancestors[i] === origin) return true;
      }
      return false;
    }
    return true;
  }

  function captureSocket(ws) {
    if (!ws) return;
    sockets.push(ws);
    ws.addEventListener("close", function () {
      sockets = sockets.filter(function (item) {
        return item !== ws;
      });
    });
  }

  function wrapWebSocket() {
    var Native = window.WebSocket;
    if (!Native || Native.__markVectorWrapped) return;
    function Wrapped(url, protocols) {
      var ws = protocols === undefined ? new Native(url) : new Native(url, protocols);
      captureSocket(ws);
      return ws;
    }
    Wrapped.prototype = Native.prototype;
    Wrapped.CONNECTING = Native.CONNECTING;
    Wrapped.OPEN = Native.OPEN;
    Wrapped.CLOSING = Native.CLOSING;
    Wrapped.CLOSED = Native.CLOSED;
    Wrapped.__markVectorWrapped = true;
    window.WebSocket = Wrapped;
  }

  function openTtydSocket() {
    var fallback = null;
    for (var i = 0; i < sockets.length; i += 1) {
      var ws = sockets[i];
      if (!ws || ws.readyState !== 1) continue;
      if (ws.protocol === "tty") return ws;
      if (!fallback) fallback = ws;
    }
    return fallback;
  }

  function sendTtydInput(text) {
    var ws = openTtydSocket();
    if (!ws) return false;
    try {
      var encoder = new TextEncoder();
      var body = encoder.encode(String(text || ""));
      var payload = new Uint8Array(body.length + 1);
      payload[0] = 0x30;
      payload.set(body, 1);
      ws.send(payload);
      return true;
    } catch (err) {
      return false;
    }
  }

  function pasteIntoTerminal(text) {
    var field =
      document.querySelector(".xterm-helper-textarea") ||
      document.querySelector("textarea, input, [contenteditable='true']");
    if (!field) return false;
    try {
      field.focus();
    } catch (err) {
      // Focus is best-effort; the input event below still runs.
    }
    var value = String(text || "");
    if (field.isContentEditable) {
      try {
        document.execCommand("insertText", false, value);
        return true;
      } catch (err) {
        return false;
      }
    }
    try {
      field.value = value;
      field.dispatchEvent(
        new InputEvent("input", { bubbles: true, data: value, inputType: "insertFromPaste" })
      );
      return true;
    } catch (err) {
      try {
        field.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      } catch (ignored) {
        return false;
      }
    }
  }

  function injectTerminalInput(text, execute) {
    var payload = String(text || "");
    if (execute) payload += "\r";
    if (sendTtydInput(payload)) return;
    pasteIntoTerminal(payload);
  }

  wrapWebSocket();

  window.addEventListener(
    "keydown",
    function (event) {
      var parsed = parseHotkey(event);
      if (!parsed) return;
      event.preventDefault();
      var payload = { type: HOTKEY, action: parsed.action };
      if (parsed.action === "select") payload.index = parsed.index;
      window.parent.postMessage(payload, "*");
    },
    true
  );

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    if (!event.data || typeof event.data !== "object") return;
    if (!allowedParentOrigin(event.origin)) return;
    if (event.data.type === FOCUS) {
      try {
        window.focus();
      } catch (err) {
        // Focusing the window is best-effort; the field focus below still runs.
      }
      var field = document.querySelector("textarea, input, [contenteditable='true']");
      if (field && typeof field.focus === "function") field.focus();
      return;
    }
    if (event.data.type !== INPUT) return;
    if (typeof event.data.text !== "string") return;
    injectTerminalInput(event.data.text, Boolean(event.data.execute));
  });

  function notifyReady() {
    try {
      window.parent.postMessage({ type: READY }, "*");
    } catch (err) {
      // The parent may already have gone away.
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    notifyReady();
  } else {
    window.addEventListener("DOMContentLoaded", notifyReady);
  }
  window.addEventListener("load", notifyReady);
})();
