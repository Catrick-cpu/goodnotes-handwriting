/**
 * Glyph Store: extensible registry of handwriting glyphs.
 *
 * Combines the built-in GLYPHS map (from glyph-engine) with user-defined
 * custom glyphs persisted to localStorage. Custom glyphs let users design
 * their own handwriting style (Phase 6).
 */

import { GLYPHS } from './glyph-engine';

export type Point = [number, number, number];
export type Glyph = Point[];

const CUSTOM_KEY = 'goodnotes-handwriting:custom-glyphs';

function loadCustom(): Map<string, Glyph> {
  if (typeof localStorage === 'undefined') return new Map();
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as Record<string, number[][]>;
    const map = new Map<string, Glyph>();
    for (const [ch, pts] of Object.entries(parsed)) {
      map.set(ch, pts.map((p) => [p[0], p[1], p[2]] as Point));
    }
    return map;
  } catch {
    return new Map();
  }
}

function saveCustom(custom: Map<string, Glyph>): void {
  if (typeof localStorage === 'undefined') return;
  const obj: Record<string, number[][]> = {};
  for (const [ch, pts] of custom.entries()) {
    obj[ch] = pts.map((p) => [...p]);
  }
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(obj));
}

/** Built-in glyphs merged with user custom glyphs (custom overrides built-in). */
export class GlyphStore {
  private builtIn: Record<string, Glyph>;
  private custom: Map<string, Glyph>;

  constructor() {
    this.builtIn = { ...GLYPHS };
    this.custom = loadCustom();
  }

  /** All known characters (built-in + custom). */
  get characters(): string[] {
    return Array.from(new Set([...Object.keys(this.builtIn), ...this.custom.keys()])).sort();
  }

  /** Get a glyph by character. Returns undefined if not defined. */
  get(ch: string): Glyph | undefined {
    return this.custom.get(ch) ?? this.builtIn[ch];
  }

  /** Check if a glyph is user-defined. */
  isCustom(ch: string): boolean {
    return this.custom.has(ch);
  }

  /** Save a custom glyph for a character. */
  set(ch: string, points: Glyph): void {
    this.custom.set(ch, points);
    saveCustom(this.custom);
  }

  /** Remove a custom glyph (reverts to built-in if one exists). */
  remove(ch: string): void {
    this.custom.delete(ch);
    saveCustom(this.custom);
  }

  /** Clear all custom glyphs. */
  clear(): void {
    this.custom.clear();
    saveCustom(this.custom);
  }
}

export const glyphStore = new GlyphStore();
