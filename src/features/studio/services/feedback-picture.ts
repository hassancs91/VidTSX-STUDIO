// Taking the picture of a drawing: the preview must stand on the drawing's
// frame before AND after the picture is taken, or the picture shows another
// frame without the marks and misleads whoever applies the feedback.

const TRIES = 3;
const SETTLE_LIMIT_MS = 1500;
const SETTLE_POLL_MS = 30;

const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** Resolves once the preview has painted and its videos show the frame they were sent to. */
export async function previewSettled(root: ParentNode | null): Promise<void> {
  await nextPaint();
  const deadline = performance.now() + SETTLE_LIMIT_MS;
  const busy = () => [...(root?.querySelectorAll('video') ?? [])].some((v) => v.offsetParent !== null && (v.seeking || v.readyState < 2));
  while (busy() && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, SETTLE_POLL_MS));
  }
  await nextPaint();
}

export interface PictureSteps {
  /** Is the preview on the drawing's frame right now? */
  onFrame: () => boolean;
  /** Pause and go to the drawing's frame. */
  goToFrame: () => void;
  settled: () => Promise<void>;
  /** Take and keep the picture; false when it was refused. */
  capture: () => Promise<boolean>;
  /** Drop a kept picture that may show another frame. */
  discard: () => Promise<void>;
}

/** Picture a drawing on its own frame, or leave it with no picture at all. */
export async function pictureOnFrame({ onFrame, goToFrame, settled, capture, discard }: PictureSteps): Promise<boolean> {
  let kept = false;
  for (let i = 0; i < TRIES; i++) {
    if (!onFrame()) goToFrame();
    await settled();
    if (!onFrame()) continue;
    if (!(await capture())) return false;
    kept = true;
    if (onFrame()) return true;
  }
  if (kept) await discard();
  return false;
}
