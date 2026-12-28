/**
 * Things only a person does. "scroll" is left out on purpose: some pages scroll
 * by themselves (a blog post jumps to its breadcrumb), and a phone or mouse
 * wheel scroll already starts with one of these.
 */
const EVENTS = [
  "pointerdown",
  "pointermove",
  "touchstart",
  "wheel",
  "keydown",
] as const;

const OPTIONS = { passive: true, capture: true } as const;

/**
 * Calls `run` once, the first time the visitor touches, clicks, types, turns
 * the mouse wheel or moves the mouse. For files a page does not need to open,
 * so they do not compete with it. Returns a function that stops waiting.
 */
export function onFirstInteraction(run: () => void): () => void {
  let done = false;

  const stop = () => {
    for (const event of EVENTS) {
      window.removeEventListener(event, handle, OPTIONS);
    }
  };
  function handle() {
    if (done) return;
    done = true;
    stop();
    run();
  }

  for (const event of EVENTS) {
    window.addEventListener(event, handle, OPTIONS);
  }
  return stop;
}
