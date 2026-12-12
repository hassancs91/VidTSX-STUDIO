// Feedback ink: how a stroke is painted and when a pointer gesture counts as
// one. Points and widths are fractions of the frame, so the same strokes paint
// at any preview size. Pure apart from the canvas it is handed.

import type { StudioFeedbackStroke, StudioFeedbackTool } from '@shared/types/studio-feedback';

export const FEEDBACK_COLORS = ['#ff3b30', '#ffd60a', '#32d74b', '#40c8e0', '#ffffff'] as const;
export const FEEDBACK_SIZES = [
  { label: 'S', w: 0.006 },
  { label: 'M', w: 0.01 },
  { label: 'L', w: 0.016 },
] as const;
/** A brush point closer than this to the last one is not recorded. */
const BRUSH_STEP = 0.002;

export type Fraction = [number, number];

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** A pointer position as fractions of the frame, clamped to it. */
export function pointToFraction(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): Fraction {
  if (rect.width <= 0 || rect.height <= 0) return [0, 0];
  return [round4(clamp01((clientX - rect.left) / rect.width)), round4(clamp01((clientY - rect.top) / rect.height))];
}

export function startStroke(tool: StudioFeedbackTool, color: string, w: number, at: Fraction): StudioFeedbackStroke {
  return { tool, color, w, pts: [at, at] };
}

/** The stroke after the pointer moved: a brush grows, a shape follows its end. */
export function extendStroke(stroke: StudioFeedbackStroke, at: Fraction): StudioFeedbackStroke {
  if (stroke.tool !== 'brush') return { ...stroke, pts: [stroke.pts[0], at] };
  const last = stroke.pts[stroke.pts.length - 1];
  if (Math.hypot(at[0] - last[0], at[1] - last[1]) <= BRUSH_STEP) return stroke;
  return { ...stroke, pts: [...stroke.pts, at] };
}

/** False for a stray click: a mark too small to mean anything is dropped. */
export function isStrokeBigEnough(stroke: StudioFeedbackStroke): boolean {
  const a = stroke.pts[0];
  const b = stroke.pts[stroke.pts.length - 1];
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return stroke.tool === 'brush' ? stroke.pts.length > 2 || span > 0.004 : span > 0.012;
}

/** The part of the 2D canvas the painter uses (a real context, or a recorder in tests). */
export type InkContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'beginPath' | 'closePath' | 'moveTo' | 'lineTo' | 'quadraticCurveTo'
  | 'ellipse' | 'strokeRect' | 'stroke' | 'fill'
  | 'lineCap' | 'lineJoin' | 'lineWidth' | 'strokeStyle' | 'fillStyle' | 'shadowColor' | 'shadowBlur'
>;

/** Paint strokes onto a canvas `width` × `height` pixels large. */
export function drawStrokes(ctx: InkContext, strokes: readonly StudioFeedbackStroke[], width: number, height: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    if (s.pts.length < 2) continue;
    const lw = s.w * width;
    const P = s.pts.map((p) => [p[0] * width, p[1] * height] as const);
    const a = P[0];
    const b = P[P.length - 1];
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = lw;
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = lw * 0.9;
    ctx.beginPath();
    if (s.tool === 'brush') {
      ctx.moveTo(a[0], a[1]);
      if (P.length < 3) {
        for (const p of P) ctx.lineTo(p[0], p[1]);
      } else {
        for (let i = 1; i < P.length - 1; i++) {
          ctx.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
        }
        ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();
    } else if (s.tool === 'arrow') {
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const head = Math.max(lw * 4, 0.03 * width);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0] - Math.cos(angle) * head * 0.6, b[1] - Math.sin(angle) * head * 0.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b[0], b[1]);
      ctx.lineTo(b[0] - Math.cos(angle - 0.45) * head, b[1] - Math.sin(angle - 0.45) * head);
      ctx.lineTo(b[0] - Math.cos(angle + 0.45) * head, b[1] - Math.sin(angle + 0.45) * head);
      ctx.closePath();
      ctx.fill();
    } else if (s.tool === 'circle') {
      ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2 + 0.1, Math.abs(b[1] - a[1]) / 2 + 0.1, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    }
    ctx.restore();
  }
}
