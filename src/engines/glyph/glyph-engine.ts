/**
 * Glyph Engine: Maps ASCII characters to handwriting-style TPL control points.
 *
 * Coordinates in GoodNotes canvas units (A4 = 1091 x 1543, origin top-left).
 * Each glyph is defined by a sequence of [x, y, width] control points that
 * encode a midpoint quadratic Bézier path. Consecutive points are joined by
 * quadratic Bézier curves whose control point is the midpoint between them;
 * the stroke is drawn through the on-curve points (midpoints).
 *
 * Glyph height: ~60 canvas units, baseline at y=60, ascender to y=10, descender to y=80.
 * Stroke width: 2.0 canvas units.
 *
 * This is a minimal handwritten font covering lowercase a-z, space, period, comma.
 * Uppercase and digits can be added later.
 */

import { GoodStroke } from '../goodnotes/types';

const W = 2.0; // stroke width

type Point = [number, number, number];
type Glyph = Point[];

function curve(p0: [number, number], p1: [number, number], p2: [number, number]): Point[] {
  return [
    [p0[0], p0[1], W],
    [p1[0], p1[1], W],
    [p2[0], p2[1], W],
  ];
}

function line(p0: [number, number], p1: [number, number]): Point[] {
  return [[p0[0], p0[1], W], [p1[0], p1[1], W]];
}

// Lowercase glyphs (control points, not final curve points).
// Each glyph advances the pen by ~40 units horizontally.
export const GLYPHS: Record<string, Glyph> = {
  ' ': [], // space: no stroke

  a: curve([10, 50], [10, 40], [22, 35]).concat(curve([22, 35], [34, 35], [42, 42])).concat(curve([42, 42], [42, 55], [32, 58])),
  b: curve([10, 15], [10, 55], [20, 55]).concat(curve([20, 55], [30, 55], [32, 48])).concat(curve([32, 48], [30, 40], [20, 38])).concat(curve([20, 38], [10, 38], [10, 50])),
  c: curve([38, 38], [28, 33], [18, 33]).concat(curve([18, 33], [10, 40], [10, 50])).concat(curve([10, 50], [10, 58], [20, 62])),
  d: curve([10, 20], [10, 55], [20, 58]).concat(curve([20, 58], [32, 58], [40, 50])).concat(curve([40, 50], [40, 38], [30, 34])).concat(curve([30, 34], [20, 34], [12, 38])),
  e: curve([38, 48], [28, 45], [16, 45]).concat(curve([16, 45], [10, 48], [10, 55])).concat(curve([10, 55], [10, 60], [20, 62])).concat(curve([20, 62], [30, 60], [38, 52])),
  f: curve([22, 10], [22, 62], [30, 60]).concat(curve([20, 30], [14, 30], [10, 36])),
  g: curve([38, 38], [28, 33], [18, 33]).concat(curve([18, 33], [10, 40], [10, 50])).concat(curve([10, 50], [10, 60], [20, 64])).concat(curve([20, 64], [32, 64], [40, 56])).concat(curve([40, 56], [40, 48], [30, 45])),
  h: curve([10, 15], [10, 55], [20, 55]).concat(curve([20, 55], [30, 55], [32, 48])).concat(curve([32, 48], [30, 40], [20, 38])).concat(curve([22, 55], [32, 55], [40, 55])),
  i: line([22, 30], [22, 55]).concat([[22, 18, W], [22, 14, W]]),
  j: curve([22, 30], [22, 72], [30, 76]).concat([[22, 18, W], [22, 14, W]]),
  k: line([10, 15], [10, 55]).concat(curve([20, 55], [30, 45], [40, 35])).concat(curve([12, 42], [22, 48], [32, 45])),
  l: curve([10, 15], [10, 55], [18, 55]),
  m: curve([10, 50], [10, 42], [22, 38]).concat(curve([22, 38], [34, 38], [42, 46])).concat(curve([42, 46], [42, 54], [32, 58])),
  n: curve([10, 50], [10, 42], [22, 38]).concat(curve([22, 38], [34, 38], [42, 46])).concat(line([42, 46], [42, 54])),
  o: curve([38, 48], [28, 42], [18, 42]).concat(curve([18, 42], [10, 50], [10, 60])).concat(curve([10, 60], [10, 68], [20, 72])).concat(curve([20, 72], [30, 72], [38, 64])),
  p: curve([10, 15], [10, 55], [20, 55]).concat(curve([20, 55], [30, 55], [32, 48])).concat(curve([32, 48], [30, 40], [20, 38])).concat(curve([20, 55], [20, 70], [28, 76])),
  q: curve([38, 38], [28, 33], [18, 33]).concat(curve([18, 33], [10, 40], [10, 50])).concat(curve([10, 50], [10, 60], [20, 64])).concat(curve([20, 64], [32, 64], [40, 56])).concat(line([38, 56], [38, 72])),
  r: curve([10, 50], [10, 42], [22, 38]).concat(curve([22, 38], [38, 38], [40, 45])),
  s: curve([38, 50], [30, 48], [20, 48]).concat(curve([20, 48], [10, 52], [10, 60])).concat(curve([10, 60], [18, 64], [30, 62])),
  t: line([22, 10], [22, 55]).concat(curve([10, 40], [10, 44], [22, 44])).concat(curve([22, 44], [34, 44], [36, 40])),
  u: curve([10, 50], [10, 58], [20, 62]).concat(curve([20, 62], [30, 62], [40, 58])).concat(line([40, 58], [40, 50])),
  v: curve([10, 50], [24, 36], [38, 50]),
  w: curve([10, 50], [20, 36], [30, 50]).concat(curve([30, 50], [40, 36], [50, 50])),
  x: curve([10, 36], [24, 43], [38, 50]).concat(curve([10, 50], [24, 43], [38, 36])),
  y: curve([10, 50], [24, 36], [30, 50]).concat(curve([30, 50], [30, 68], [36, 74])),
  z: curve([10, 36], [24, 36], [38, 36]).concat(curve([10, 50], [24, 50], [38, 50])),
};

/** Replace every glyph's stroke width with `w` (keeps geometry, changes boldness). */
function setWidth(glyphs: Record<string, Glyph>, w: number): Record<string, Glyph> {
  const out: Record<string, Glyph> = {};
  for (const [ch, pts] of Object.entries(glyphs)) {
    out[ch] = pts.map(([x, y]) => [x, y, w]);
  }
  return out;
}

/**
 * Premade handwriting styles. Each style is a complete char → control-point map.
 * Users pick one in the UI; it's applied to all text on the page.
 *
 * - Casual: the original handwriting (width 2.0)
 * - Neat Print: thinner, cleaner strokes (width 1.8)
 * - Light Pencil: delicate, thin strokes (width 1.4)
 * - Bold Marker: thick, heavy strokes (width 3.2)
 */
export const HANDWRITING_STYLES: Record<string, { label: string; glyphs: Record<string, Glyph> }> = {
  casual: { label: 'Casual', glyphs: GLYPHS },
  neat: { label: 'Neat Print', glyphs: setWidth(GLYPHS, 1.8) },
  pencil: { label: 'Light Pencil', glyphs: setWidth(GLYPHS, 1.4) },
  marker: { label: 'Bold Marker', glyphs: setWidth(GLYPHS, 3.2) },
};

export type HandwritingStyle = keyof typeof HANDWRITING_STYLES;

export const DEFAULT_HANDWRITING_STYLE: HandwritingStyle = 'casual';

export interface TextToStrokesOptions {
  fontSize?: number;      // canvas units per line height (default 60)
  lineHeight?: number;    // vertical advance per line (default 75)
  letterSpacing?: number; // horizontal advance per char (default 40)
  color?: [number, number, number, number];
  xOffset?: number;
  yOffset?: number;
}

export const DEFAULT_TEXT_OPTIONS: Required<TextToStrokesOptions> = {
  fontSize: 60,
  lineHeight: 75,
  letterSpacing: 40,
  color: [0, 0, 0, 1],
  xOffset: 40,
  yOffset: 60,
};

/**
 * Convert a string into an array of GoodStroke-compatible point arrays.
 * Each line of text becomes one stroke (so lines are individually editable).
 * Handles newlines by starting new strokes per line.
 */
export function textToStrokes(
  text: string,
  opts: Partial<TextToStrokesOptions> = {},
  glyphs: Record<string, Glyph> = GLYPHS
): Point[][] {
  const o = { ...DEFAULT_TEXT_OPTIONS, ...opts };
  const lineStrokes: Point[][] = [];
  let x = o.xOffset;
  let y = o.yOffset;
  let linePoints: Point[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i] ?? '';
    if (ch === '\n') {
      if (linePoints.length > 0) lineStrokes.push(linePoints);
      linePoints = [];
      x = o.xOffset;
      y += o.lineHeight;
      continue;
    }
    const glyph = ch in glyphs ? glyphs[ch] : undefined;
    if (!glyph || glyph.length === 0) {
      // unknown char / space: advance only
      x += o.letterSpacing;
      continue;
    }
    for (const [px, py, pw] of glyph) {
      linePoints.push([x + px, y + py, pw]);
    }
    x += o.letterSpacing;
  }
  if (linePoints.length > 0) lineStrokes.push(linePoints);

  return lineStrokes;
}

/**
 * Convert text to GoodStroke[] (one stroke per line) ready for the GoodNotes writer.
 * `style` selects which premade handwriting glyph set to render.
 */
export function textToGoodStrokes(
  text: string,
  opts: Partial<TextToStrokesOptions> = {},
  style: HandwritingStyle = DEFAULT_HANDWRITING_STYLE
): GoodStroke[] {
  const glyphs = HANDWRITING_STYLES[style]!.glyphs;
  const lines = textToStrokes(text, opts, glyphs);
  return lines.map((pts) => ({
    points: pts,
    color: DEFAULT_TEXT_OPTIONS.color,
    kind: 'pen' as const,
  }));
}
