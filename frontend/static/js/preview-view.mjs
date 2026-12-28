// Right-pane views: markdown Preview, the two analysis tabs, and Terminal.
// Terminal iframes are created only after the Terminal panel is opened once,
// then kept mounted so switching away does not drop a session.

export const PREVIEW_VIEWS = ["preview", "evaluate", "formalize", "terminal"];

export function normalizePreviewView(view) {
  return PREVIEW_VIEWS.includes(view) ? view : "preview";
}

export function previewViewShowsAnalysis(view) {
  return view === "evaluate" || view === "formalize";
}

export function terminalFramePlan({ view, loaded }) {
  const show = normalizePreviewView(view) === "terminal";
  return {
    show,
    load: show && !loaded,
    keepMounted: Boolean(loaded) || show,
  };
}
