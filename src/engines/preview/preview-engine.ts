/**
 * Preview Engine: Renders GoodNotes strokes onto an HTML canvas.
 *
 * GoodNotes strokes store control points; the visible curve is the midpoint
 * quadratic Bézier between consecutive control points. We reconstruct the
 * drawn path using midpoint-quadratic segments: each internal control point
 * P[i] is the control point of a quadratic from mid(P[i-1],P[i]) to
 * mid(P[i],P[i+1]).
 *
 * Coordinates: GoodNotes canvas units, origin top-left (canvas matches).
 */

import { GoodStroke } from '../goodnotes/types';

/**
 * Render a single stroke's midpoint-quadratic path onto the current ctx sub-path.
 * Caller must have called ctx.beginPath() and set stroke style.
 */
export function renderStrokePath(ctx: CanvasRenderingContext2D, stroke: GoodStroke): void {
  const { points } = stroke;
  if (points.length === 0) return;

  const first = points[0];
  if (!first) return;
  ctx.moveTo(first[0], first[1]);
  if (points.length === 1) {
    ctx.lineTo(first[0], first[1]);
    return;
  }

  // Midpoint-quadratic reconstruction.
  // Segment i connects mid(P[i], P[i+1]) using P[i+1]... actually we walk:
  // from P[0], for each next control point P[i], quadratic to mid(P[i],P[i+1])
  // with control P[i]. End by lining to the last point.
  for (let i = 1; i < points.length; i++) {
    const ctrl = points[i];
    const nxt = points[i + 1];
    if (!ctrl) continue;
    if (!nxt) {
      // Last control point: line to it
      ctx.lineTo(ctrl[0], ctrl[1]);
      break;
    }
    const midX = (ctrl[0] + nxt[0]) / 2;
    const midY = (ctrl[1] + nxt[1]) / 2;
    ctx.quadraticCurveTo(ctrl[0], ctrl[1], midX, midY);
  }

  // End at the last point
  const last = points[points.length - 1];
  if (last) ctx.lineTo(last[0], last[1]);
}

/**
 * Render all strokes of a page onto a canvas.
 * Canvas size matches the page's canvas units (scaled by `scale`).
 */
export function renderPage(
  canvas: HTMLCanvasElement,
  strokes: GoodStroke[],
  pageWidth: number,
  pageHeight: number,
  options: { scale?: number; backgroundColor?: string } = {}
): void {
  const { scale = 1, backgroundColor = '#ffffff' } = options;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = Math.max(1, Math.round(pageWidth * scale));
  canvas.height = Math.max(1, Math.round(pageHeight * scale));

  ctx.save();
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, pageWidth, pageHeight);

  // Strokes
  for (const stroke of strokes) {
    const [r, g, b, a] = stroke.color;
    ctx.beginPath();
    ctx.strokeStyle = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
    ctx.lineWidth = stroke.points[0]?.[2] ?? 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    renderStrokePath(ctx, stroke);
    ctx.stroke();
  }

  ctx.restore();
}
