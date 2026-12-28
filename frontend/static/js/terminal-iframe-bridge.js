// Load this script in the terminal page (ttyd or a local mock) so
// Ctrl+Alt tab shortcuts still work while focus is inside the iframe.
// The parent accepts the message only from a mounted terminal iframe.
(function () {
  if (window.parent === window) return;

  var HOTKEY = "mark-vector:terminal-hotkey";
  var FOCUS = "mark-vector:terminal-focus";
  var DIGIT = /^Digit([1-9])$/;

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
    if (!event.data || event.data.type !== FOCUS) return;
    if (event.source !== window.parent) return;
    try {
      window.focus();
    } catch (err) {
      // Focusing the window is best-effort; the field focus below still runs.
    }
    var field = document.querySelector("textarea, input, [contenteditable='true']");
    if (field && typeof field.focus === "function") field.focus();
  });
})();
