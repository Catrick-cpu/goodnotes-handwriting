/**
 * Datenmodelle für den Goodnotes-Export.
 *
 * Koordinaten sind GoodNotes-Canvas-Einheiten mit Ursprung oben links.
 * Eine A4-Seite ist 1091 x 1543 Canvas-Einheiten (Scale 6/11 -> PDF Points).
 */

export type StrokeKind = 'pen' | 'pencil' | 'highlighter';

export interface GoodStroke {
  /** Punkte als [x, y, breite] in Canvas-Einheiten. Breite = volle Strichbreite. */
  points: Array<[number, number, number]>;
  /** RGBA-Farbe, Werte 0..1. */
  color: [number, number, number, number];
  kind: StrokeKind;
  /** Objekt-UUID. Wenn leer, wird eine generiert. */
  id?: string;
}

export interface GoodPage {
  id: string;
  strokes: GoodStroke[];
  /** Canvas-Größe in Einheiten (A4 = 1091 x 1543). */
  width: number;
  height: number;
  /** Papier-Hintergrund (optional, als attachment-URL oder Daten). */
  background?: string;
  /** Papier-Typ für die Event-Log-Metadaten. */
  paperType: 'blank' | 'lined' | 'grid' | 'dotted';
}

export interface GoodDocument {
  pages: GoodPage[];
  title: string;
  /** Dokument-UUID (wird generiert, falls nicht gesetzt). */
  id?: string;
}

/** Vorgabe-Seitengrößen in Canvas-Einheiten (Scale 6/11 zu PDF Points). */
export const PAGE_SIZES: Record<string, { width: number; height: number }> = {
  A4: { width: 1091, height: 1543 },
  Letter: { width: 1035, height: 1485 },
  A4_Landscape: { width: 1543, height: 1091 },
  Letter_Landscape: { width: 1485, height: 1035 },
};

/** Canvas -> PDF Points Scale (6/11 wie in allen beobachteten GoodNotes-Dateien). */
export const CANVAS_TO_PT_SCALE = 6 / 11;

/** Einheitliche Strichbreite in Canvas-Einheiten (0.5 pt per unit bei Scale 6/11). */
export const DEFAULT_STROKE_WIDTH = 1.5; // Canvas units

/** Standard-Stiftfarbe (schwarz, opak). */
export const DEFAULT_COLOR: [number, number, number, number] = [0, 0, 0, 1];
