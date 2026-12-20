/**
 * GlyphEditor: Canvas-based editor for designing custom handwriting glyphs.
 *
 * Users select a character, place/drag control points on a grid, see the
 * resulting midpoint-quadratic curve in real time, and save the glyph as a
 * custom override in the GlyphStore (persisted to localStorage).
 */

import React, { useEffect, useRef, useState } from 'react';
import { renderStrokePath } from '../engines/preview/preview-engine';
import { glyphStore, type Glyph, type Point } from '../engines/glyph/glyph-store';

const CANVAS_SIZE = 300; // logical canvas units (square workspace)
const GRID_SPACING = 30;
const POINT_RADIUS = 6;

interface GlyphEditorProps {
  onSave?: (char: string, points: Glyph) => void;
}

export function GlyphEditor({ onSave }: GlyphEditorProps) {
  const [char, setChar] = useState<string>('a');
  const [points, setPoints] = useState<Glyph>([]);
  const [isCustom, setIsCustom] = useState(false);
  const [status, setStatus] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef<number | null>(null);

  const chars = glyphStore.characters;

  useEffect(() => {
    const g = glyphStore.get(char);
    setPoints(g ? [...g] : []);
    setIsCustom(glyphStore.isCustom(char));
    setStatus('');
  }, [char]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    draw(ctx, points);
  }, [points]);

  function draw(ctx: CanvasRenderingContext2D, pts: Glyph): void {
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    for (let x = 0; x <= CANVAS_SIZE; x += GRID_SPACING) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CANVAS_SIZE); ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_SIZE; y += GRID_SPACING) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CANVAS_SIZE, y); ctx.stroke();
    }
    // Center crosshair
    ctx.strokeStyle = '#d1d5db';
    ctx.beginPath();
    ctx.moveTo(CANVAS_SIZE / 2, 0);
    ctx.lineTo(CANVAS_SIZE / 2, CANVAS_SIZE);
    ctx.moveTo(0, CANVAS_SIZE / 2);
    ctx.lineTo(CANVAS_SIZE, CANVAS_SIZE / 2);
    ctx.stroke();

    // Control polygon (thin)
    if (pts.length > 1) {
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Rendered curve (reuse preview engine)
    if (pts.length > 0) {
      const stroke = { points: pts, color: [0, 0, 0, 1] as [number, number, number, number], kind: 'pen' as const };
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#111827';
      ctx.beginPath();
      renderStrokePath(ctx, stroke);
      ctx.stroke();
    }

    // Control points
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i]!;
      const active = draggingRef.current === i;
      ctx.fillStyle = active ? '#2563eb' : '#ef4444';
      ctx.beginPath();
      ctx.arc(x, y, POINT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Index label
      ctx.fillStyle = '#ffffff';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i), x, y);
    }
  }

  function getMousePos(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;
    return [(e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY];
  }

  function snap(x: number, y: number): [number, number] {
    return [Math.round(x / GRID_SPACING) * GRID_SPACING, Math.round(y / GRID_SPACING) * GRID_SPACING];
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>): void {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const [mx, my] = getMousePos(e);
    let hit = -1;
    for (let i = points.length - 1; i >= 0; i--) {
      const [px, py] = points[i]!;
      if (Math.hypot(mx - px, my - py) <= POINT_RADIUS * 2) { hit = i; break; }
    }
    if (hit >= 0) {
      draggingRef.current = hit;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // Add new point (snap to grid)
    const [nx, ny] = snap(mx, my);
    setPoints((prev: Glyph) => [...prev, [nx, ny, 2.0]]);
    canvas.setPointerCapture(e.pointerId);
    draggingRef.current = points.length; // new point index
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (draggingRef.current === null) return;
    const [mx, my] = getMousePos(e);
    const [nx, ny] = snap(mx, my);
    setPoints((prev: Glyph) => {
      const next = [...prev];
      next[draggingRef.current!] = [nx, ny, (next[draggingRef.current!] as Point)[2]];
      return next;
    });
  }

  function handlePointerUp(): void {
    draggingRef.current = null;
  }

  function clearPoints(): void {
    setPoints([]);
    setStatus('Cleared.');
  }

  function saveGlyph(): void {
    if (points.length === 0) { setStatus('Nothing to save.'); return; }
    glyphStore.set(char, points);
    setIsCustom(true);
    setStatus(`Saved custom glyph for "${char}".`);
    onSave?.(char, points);
  }

  function resetGlyph(): void {
    glyphStore.remove(char);
    setIsCustom(false);
    const g = glyphStore.get(char);
    setPoints(g ? [...g] : []);
    setStatus('Reset to built-in.');
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Character</label>
          <select
            value={char}
            onChange={(e) => setChar(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm
              focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            {chars.map((c) => (
              <option key={c} value={c}>
                {c === ' ' ? '(space)' : c} {glyphStore.isCustom(c) ? '●' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button
            onClick={clearPoints}
            disabled={points.length === 0}
            className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm text-gray-700
              disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Clear
          </button>
          {isCustom ? (
            <button
              onClick={resetGlyph}
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm text-gray-700"
            >
              Reset
            </button>
          ) : null}
          <button
            onClick={saveGlyph}
            disabled={points.length === 0}
            className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-semibold
              disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700"
          >
            Save custom glyph
          </button>
        </div>
      </div>

      <div className="flex items-center justify-center bg-gray-50 rounded-lg border border-gray-200 relative">
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="w-64 h-64 rounded cursor-crosshair"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          aria-label="Glyph editor canvas"
        />
        {status && (
          <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs
            px-2 py-1 rounded whitespace-nowrap">{status}</span>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Click to add a control point (snaps to grid). Drag to move. Red dots are
        control points; the black curve is the rendered handwriting stroke.
        {isCustom ? 'This is a custom glyph saved to localStorage.' : ''}
      </p>
    </div>
  );
}

export default GlyphEditor;
