/**
 * Troy Hanson TPL Container Enkoder.
 *
 * GoodNotes speichert Stroke-Geometrie in einem selbstbeschreibenden TPL
 * Container (dekomprimiert aus dem Apple-LZ4 Blob):
 *
 *   b"tpl\0" | u32 total_length | type_signature (ASCII) | b"\0" | values
 *
 * Typ-Signatur-Zeichen:
 *   v = uint16 (2 Bytes), u = float32 (4 Bytes), f = float32 (4 Bytes)
 *   A(T) = uint32 Anzahl + dann so viele T
 *   S(T...) = Struct aus den aufgelisteten Mitgliedern
 *   Alle Werte sind little-endian, ohne Padding/Alignment.
 *
 * Für den Export verwenden wir das "uniform pen" Layout:
 *   vuA(v)A(S(uu))A(S(uuuu))vA(f)
 *
 * Dies entspricht dem von goodparse.decode_ink erkannten Layout für
 * gleichmäßige Stiftstriche (Ballpoint, Marker, Highlighter).
 */

import { DEFAULT_STROKE_WIDTH } from './types';

function writeUint16LE(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}

function writeFloat32LE(view: DataView, offset: number, value: number): void {
  view.setFloat32(offset, value, true);
}

function writeUint32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value, true);
}

function writeStringASCII(view: DataView, offset: number, str: string): number {
  const enc = new TextEncoder();
  const bytes = enc.encode(str);
  for (let i = 0; i < bytes.length; i++) {
    view.setUint8(offset + i, bytes[i]!);
  }
  return bytes.length;
}

/**
 * Ein Knoten im TPL-Pfad.
 *   isMove: true = neuer Sub-Pfad (Move-To), false = Quadratisch-Bézier-Segment
 *   x, y: Position (für Move: Startpunkt; für Segment: Endpunkt)
 *   cx, cy: Kontrollpunkt (nur für Segment)
 *   width: Strichbreite an diesem Punkt (Canvas-Einheiten, volle Breite)
 */
interface TPLNode {
  isMove: boolean;
  x: number;
  y: number;
  cx?: number;
  cy?: number;
  width: number;
}

/**
 * Kodiert einen einzelnen Stroke-Pfad als TPL-Blob (uniform pen Layout).
 *
 * Das Ergebnis ist ein Uint8Array, das direkt als f2-Feld des Stroke-Body-
 * Objekts (nach Apple-LZ4-Kompression) verwendet werden kann.
 */
export function encodeTPLUniform(nodes: TPLNode[]): Uint8Array {
  if (nodes.length === 0) {
    throw new Error('TPL-Encode: mindestens ein Knoten erforderlich');
  }

  // Flags-Array: ein uint16 pro Knoten. Bit 0 = 0 (Move), Bit 0 = 1 (Quad).
  const flags: number[] = [];
  // Startpunkte (nur für Move-Knoten): {x, y}
  const startPoints: Array<[number, number]> = [];
  // Segmente (nur für Quad-Knoten): {cx, cy, ex, ey}
  const segments: Array<[number, number, number, number]> = [];

  let lastPoint: [number, number] | null = null;

  for (const node of nodes) {
    if (node.isMove) {
      flags.push(0); // Move-Node
      startPoints.push([node.x, node.y]);
      lastPoint = [node.x, node.y];
    } else {
      if (lastPoint === null) {
        throw new Error('TPL-Encode: Segment ohne vorherigen Move-Punkt');
      }
      flags.push(1); // Quad-Segment-Node
      segments.push([node.cx!, node.cy!, node.x, node.y]);
      lastPoint = [node.x, node.y];
    }
  }

  // Berechne die benötigte Größen für den Werte-Bereich
  // Signatur: v u A(v) A(S(uu)) A(S(uuuu)) v A(f)
  //   v = uint16 (0)
  //   u = float32 (width)
  //   A(v) = flags array
  //   A(S(uu)) = start points array
  //   A(S(uuuu)) = segments array
  //   v = uint16 (0)
  //   A(f) = empty float array

  // Abschnitt 1: v (2 bytes)
  // Abschnitt 2: u (4 bytes)
  // Abschnitt 3: A(v) = 4 bytes count + flags.length * 2 bytes
  // Abschnitt 4: A(S(uu)) = 4 bytes count + startPoints.length * 8 bytes
  // Abschnitt 5: A(S(uuuu)) = 4 bytes count + segments.length * 16 bytes
  // Abschnitt 6: v (2 bytes)
  // Abschnitt 7: A(f) = 4 bytes count + 0 bytes

  const valuesSize =
    2 + // v
    4 + // u
    4 + flags.length * 2 + // A(v)
    4 + startPoints.length * 8 + // A(S(uu))
    4 + segments.length * 16 + // A(S(uuuu))
    2 + // v
    4; // A(f) empty

  const signature = 'vuA(v)A(S(uu))A(S(uuuu))vA(f)';

  // Gesamtgröße: 4 (magic) + 4 (length) + signature.length + 1 (null) + valuesSize
  const totalLength = 4 + 4 + signature.length + 1 + valuesSize;

  const buffer = new ArrayBuffer(totalLength);
  const view = new DataView(buffer);

  let offset = 0;

  // Magic "tpl\0"
  const enc = new TextEncoder();
  const magicBytes = enc.encode('tpl\0');
  for (let i = 0; i < magicBytes.length; i++) {
    view.setUint8(offset + i, magicBytes[i]!);
  }
  offset += 4;

  // u32 total length
  writeUint32LE(view, offset, totalLength);
  offset += 4;

  // Type signature (ASCII) + \0
  const sigLen = writeStringASCII(view, offset, signature);
  offset += sigLen;
  view.setUint8(offset, 0);
  offset += 1;

  // --- Werte-Bereich ---

  // v (uint16 = 0)
  writeUint16LE(view, offset, 0);
  offset += 2;

  // u (float32 = width in canvas units)
  writeFloat32LE(view, offset, DEFAULT_STROKE_WIDTH);
  offset += 4;

  // A(v) = flags array
  writeUint32LE(view, offset, flags.length);
  offset += 4;
  for (const flag of flags) {
    writeUint16LE(view, offset, flag);
    offset += 2;
  }

  // A(S(uu)) = start points array
  writeUint32LE(view, offset, startPoints.length);
  offset += 4;
  for (const [x, y] of startPoints) {
    writeFloat32LE(view, offset, x);
    offset += 4;
    writeFloat32LE(view, offset, y);
    offset += 4;
  }

  // A(S(uuuu)) = segments array
  writeUint32LE(view, offset, segments.length);
  offset += 4;
  for (const [cx, cy, ex, ey] of segments) {
    writeFloat32LE(view, offset, cx);
    offset += 4;
    writeFloat32LE(view, offset, cy);
    offset += 4;
    writeFloat32LE(view, offset, ex);
    offset += 4;
    writeFloat32LE(view, offset, ey);
    offset += 4;
  }

  // v (uint16 = 0)
  writeUint16LE(view, offset, 0);
  offset += 2;

  // A(f) = empty float array
  writeUint32LE(view, offset, 0);
  offset += 4;

  // offset sollte jetzt totalLength sein
  if (offset !== totalLength) {
    throw new Error(`TPL-Encode: Größeninkonsequenz (${offset} !== ${totalLength})`);
  }

  return new Uint8Array(buffer);
}

/**
 * Konvertiert GoodStroke-Punkte in TPL-Knoten.
 * Punkte werden als Midpoint-Quadratic-Bézier aufgeteilt:
 * Jeder aufeinanderfolgende Punktpaar (p0, p1) wird durch den Kontrollpunkt
 * p0 und Endpunkt midpoint(p0, p1) dargestellt. Das entspricht dem
 * GoodNotes-Format, bei dem die gespeicherten Punkte Kontrollpunkte sind
 * und die gezeichneten Kurven die Midpoint-Quadratics dazwischen.
 */
export function strokesToTPLNodes(points: Array<[number, number, number]>): TPLNode[] {
  if (points.length === 0) return [];
  const nodes: TPLNode[] = [];

  // Erster Punkt ist ein Move
  const first = points[0]!;
  nodes.push({
    isMove: true,
    x: first[0],
    y: first[1],
    width: first[2],
  });

  // Für jedes folgende Punktpaar: Quadratisch-Bézier von letztem Punkt
  // zum nächsten, wobei der aktuelle Punkt als Kontrolle dient.
  // GoodNotes speichert die "rohen" Pen-Samples als Kontrolle und zeichnet
  // Midpoint-Quadratics zwischen ihnen. Wir approximieren das, indem wir
  // jedes Punktpaar als (Kontrolle = aktueller Punkt, Ende = nächster Punkt)
  // behandeln und den Mittelpunkt als tatsächlichen Kurvenpunkt nutzen.
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;

    // Midpoint zwischen prev und curr als tatsächliches Segment-Ende
    const mx = (prev[0] + curr[0]) / 2;
    const my = (prev[1] + curr[1]) / 2;
    const mw = (prev[2] + curr[2]) / 2;

    nodes.push({
      isMove: false,
      x: mx,
      y: my,
      cx: curr[0],
      cy: curr[1],
      width: mw,
    });
  }

  return nodes;
}
