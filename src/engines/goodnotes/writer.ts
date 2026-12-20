/**
 * GoodNotes-Dokument-Schreiber.
 *
 * Erzeugt eine echte .goodnotes-Datei (ZIP-Container mit Protobuf-Records),
 * in der jede handgeschriebene Spur als natives GoodNotes-Stroke-Objekt
 * gespeichert ist. Die erzeugten Strokes sind in GoodNotes einzeln auswählbar,
 * verschiebbar und bearbeitbar (Lasso-Werkzeug).
 *
 * Format basierend auf Reverse-Engineering-Ergebnissen von:
 *   - goodparse (franzthiemann)
 *   - parser-for-goodnotes (Kaih1825)
 *   - gnreader (oenderg)
 */

import {
  GoodDocument,
  GoodPage,
  GoodStroke,
  PAGE_SIZES,
  CANVAS_TO_PT_SCALE,
  DEFAULT_COLOR,
} from './types';
import { serializeMessage, lengthDelimitedRecord, writeStringField } from './protobuf';
import { appleLZ4Encode } from './lz4';
import { encodeTPLUniform, strokesToTPLNodes, TPLNode } from './tpl';
import { writeZip } from './zip';

const KIND_STROKE = 7;
const OBJECT_CLASS_INK = 24; // f16 im Header: 24 = ink/shape

/**
 * Generiert eine RFC-4122-kompatible UUID (v4).
 */
function generateUUID(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // Version 4
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.substr(0, 8)}-${hex.substr(8, 4)}-${hex.substr(12, 4)}-${hex.substr(16, 4)}-${hex.substr(20, 12)}`;
}

/**
 * Kodiert eine RGBA-Farbe als Protobuf-Nachricht mit Wire-Type 5 (Fixed32).
 */
function encodeRGBAFixed32(color: [number, number, number, number]): Uint8Array {
  const [r, g, b, a] = color;
  const parts: Uint8Array[] = [];
  const buf = new ArrayBuffer(4);
  const dv = new DataView(buf);
  for (const [field, val] of [[1, r], [2, g], [3, b], [4, a]]) {
    dv.setFloat32(0, val, true);
    parts.push(new Uint8Array(buf));
  }
  // Jedes Feld einzeln als Fixed32-Feld
  const result: Uint8Array[] = [];
  for (let i = 0; i < parts.length; i++) {
    const field = i + 1;
    const key = (field << 3) | 5; // Wire type 5 = fixed32
    const keyBytes = writeVarint(key);
    const part = new Uint8Array(keyBytes.length + 4);
    part.set(keyBytes, 0);
    part.set(parts[i], keyBytes.length);
    result.push(part);
  }
  const total = result.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of result) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function writeVarint(value: number): Uint8Array {
  const out: number[] = [];
  while (true) {
    let byte = value & 0x7f;
    value >>>= 7;
    if (value !== 0) {
      byte |= 0x80;
    }
    out.push(byte);
    if (value === 0) break;
  }
  return new Uint8Array(out);
}

/**
 * Kodiert ein Point-Message {1: x float32, 2: y float32}.
 * Nutzt serializeMessage aus protobuf.ts (unterstützt { kind: 'fixed32', value }).
 */
function encodePoint(x: number, y: number): Uint8Array {
  return serializeMessage({
    1: { kind: 'fixed32', value: x },
    2: { kind: 'fixed32', value: y },
  });
}

/**
 * Kodiert ein Translation-Message {1: dx float32, 2: dy float32} (Feld 6).
 */
function encodeTranslation(dx: number, dy: number): Uint8Array {
  return encodePoint(dx, dy);
}

/**
 * Kodiert den Header eines Page-Objekts.
 * Felder:
 *   f1: Objekt-UUID (string)
 *   f2: Version {f1: counter, f2: hash}
 *   f3: 0 (nicht gelöscht)
 *   f9: Lamport-Sequenznummer
 *   f16: Objekt-Klasse (24 = ink/shape)
 */
function encodeObjectHeader(uuid: string, sequence: number): Uint8Array {
  const fields: Uint8Array[] = [];

  // f1: UUID string
  fields.push(writeStringField(1, uuid));

  // f2: Version message {1: counter uint, 2: hash uint}
  const counter = sequence;
  const hash = 0;
  const verBuf = new ArrayBuffer(8);
  const verDv = new DataView(verBuf);
  verDv.setUint32(0, counter, true);
  verDv.setUint32(4, hash, true);
  const verBytes = new Uint8Array(verBuf);
  // f2 ist length-delimited (embedded message)
  const f2Len = writeVarint(verBytes.length);
  const f2Payload = new Uint8Array(f2Len.length + verBytes.length);
  f2Payload.set(f2Len, 0);
  f2Payload.set(verBytes, f2Len.length);
  const f2Key = writeVarint((2 << 3) | 2);
  const f2 = new Uint8Array(f2Key.length + f2Payload.length);
  f2.set(f2Key, 0);
  f2.set(f2Payload, f2Key.length);
  fields.push(f2);

  // f3: 0 (nicht gelöscht)
  fields.push(writeVarintFieldRaw(3, 0));

  // f9: Lamport sequence
  fields.push(writeVarintFieldRaw(9, sequence));

  // f16: Objekt-Klasse 24
  fields.push(writeVarintFieldRaw(16, OBJECT_CLASS_INK));

  const total = fields.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of fields) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function writeVarintFieldRaw(field: number, value: number): Uint8Array {
  const key = (field << 3) | 0; // Wire type 0 = varint
  const keyBytes = writeVarint(key);
  const valBytes = writeVarint(value);
  const result = new Uint8Array(keyBytes.length + valBytes.length);
  result.set(keyBytes, 0);
  result.set(valBytes, keyBytes.length);
  return result;
}

/**
 * Kodiert den Body eines Stroke-Objekts (Kind 7).
 * Der Body ist eine Protobuf-Nachricht mit genau einem Feld:
 *   Feld 7 = Stroke-Daten (embedded message)
 * 
 * Innerhalb der Stroke-Daten (Feld 7):
 *   f1: Objekt-UUID
 *   f2: Apple-LZ4 komprimierter TPL-Blob (Geometrie)
 *   f4: RGBA-Farbe
 *   f6: Translation {dx, dy}
 *   f14: 0 (nicht gelöscht)
 */
function encodeStrokeBody(stroke: GoodStroke, tplBlob: Uint8Array): Uint8Array {
  const innerFields: Uint8Array[] = [];

  // f1: UUID
  innerFields.push(writeStringField(1, stroke.id ?? generateUUID()));

  // f2: LZ4-komprimierter TPL-Blob
  const f2Len = writeVarint(tplBlob.length);
  const f2Payload = new Uint8Array(f2Len.length + tplBlob.length);
  f2Payload.set(f2Len, 0);
  f2Payload.set(tplBlob, f2Len.length);
  const f2Key = writeVarint((2 << 3) | 2);
  const f2 = new Uint8Array(f2Key.length + f2Payload.length);
  f2.set(f2Key, 0);
  f2.set(f2Payload, f2Key.length);
  innerFields.push(f2);

  // f4: RGBA-Farbe (Fixed32-Felder 1-4)
  innerFields.push(encodeRGBAFixed32(stroke.color));

  // f6: Translation {1: 0, 2: 0} (Stroke nicht verschoben)
  innerFields.push(encodeTranslation(0, 0));

  // f14: 0 (nicht gelöscht)
  innerFields.push(writeVarintFieldRaw(14, 0));

  const innerTotal = innerFields.reduce((s, p) => s + p.length, 0);
  const innerBytes = new Uint8Array(innerTotal);
  let innerOff = 0;
  for (const p of innerFields) {
    innerBytes.set(p, innerOff);
    innerOff += p.length;
  }

  // Der Body hat genau ein Feld: Feld 7 = die Stroke-Inner-Nachricht
  const bodyLen = writeVarint(innerBytes.length);
  const bodyPayload = new Uint8Array(bodyLen.length + innerBytes.length);
  bodyPayload.set(bodyLen, 0);
  bodyPayload.set(innerBytes, bodyLen.length);
  const bodyKey = writeVarint((7 << 3) | 2);
  const body = new Uint8Array(bodyKey.length + bodyPayload.length);
  body.set(bodyKey, 0);
  body.set(bodyPayload, bodyKey.length);
  return body;
}

/**
 * Erzeugt die Page-Objekt-Log-Daten für eine Seite.
 * Jedes Objekt besteht aus Header + Body Record (length-delimited).
 */
function encodePageObjectLog(strokes: GoodStroke[]): Uint8Array {
  const records: Uint8Array[] = [];
  let sequence = 1;

  for (const stroke of strokes) {
    const uuid = stroke.id ?? generateUUID();

    // TPL-Geometrie aus den Stroke-Punkten erzeugen
    const nodes = strokesToTPLNodes(stroke.points);
    const tplBlob = encodeTPLUniform(nodes);

    // Apple-LZ4 komprimieren
    const compressedBlob = appleLZ4Encode(tplBlob);

    // Header-Record
    const header = encodeObjectHeader(uuid, sequence);
    const headerRecord = lengthDelimitedRecord(header);

    // Body-Record (Kind 7 = Stroke)
    const body = encodeStrokeBody(stroke, compressedBlob);
    const bodyRecord = lengthDelimitedRecord(body);

    records.push(headerRecord);
    records.push(bodyRecord);
    sequence++;
  }

  const total = records.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of records) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/**
 * Erzeugt index.notes.pb: Liste der Seiten in Anzeigereihenfolge.
 * Jeder Record: f1 = Seiten-UUID (string)
 */
function encodeIndexNotes(pageIds: string[]): Uint8Array {
  const records: Uint8Array[] = [];
  for (const id of pageIds) {
    const msg = writeStringField(1, id);
    records.push(lengthDelimitedRecord(msg));
  }
  const total = records.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of records) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/**
 * Erzeugt index.events.pb: Dokumenten-Event-Log.
 * Enthält Seiten-Erstellungs-Events (f54) mit:
 *   f2: Seiten-UUID
 *   f3: Papier-Layer-UUID
 *   f4: Positionsschlüssel
 */
function encodeIndexEvents(pages: GoodPage[]): Uint8Array {
  const records: Uint8Array[] = [];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const layerUUID = generateUUID();
    const positionKey = `P${String(i).padStart(4, '0')}`;

    // f54: Create page op
    // f2 = page UUID
    // f3 = layer UUID
    // f4 = position key
    const pageIdBytes = new TextEncoder().encode(page.id);
    const layerIdBytes = new TextEncoder().encode(layerUUID);
    const posKeyBytes = new TextEncoder().encode(positionKey);

    const inner: Uint8Array[] = [];
    inner.push(writeStringField(2, page.id));
    inner.push(writeStringField(3, layerUUID));
    inner.push(writeStringField(4, positionKey));

    const innerTotal = inner.reduce((s, p) => s + p.length, 0);
    const innerBytes = new Uint8Array(innerTotal);
    let innerOff = 0;
    for (const p of inner) {
      innerBytes.set(p, innerOff);
      innerOff += p.length;
    }

    // f54 ist length-delimited
    const f54Len = writeVarint(innerBytes.length);
    const f54Payload = new Uint8Array(f54Len.length + innerBytes.length);
    f54Payload.set(f54Len, 0);
    f54Payload.set(innerBytes, f54Len.length);
    const f54Key = writeVarint((54 << 3) | 2);
    const f54 = new Uint8Array(f54Key.length + f54Payload.length);
    f54.set(f54Key, 0);
    f54.set(f54Payload, f54Key.length);

    records.push(lengthDelimitedRecord(f54));
  }

  const total = records.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of records) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/**
 * Erzeugt eine einfache Blanko-Papier-PDF als Attachment.
 * Dies ist ein minimales gültiges PDF mit einer leeren Seite der gegebenen Größe.
 * Größe in PDF Points (Canvas-Einheiten * 6/11).
 */
function createBlankPaperPDF(width: number, height: number): Uint8Array {
  const ptWidth = width * CANVAS_TO_PT_SCALE;
  const ptHeight = height * CANVAS_TO_PT_SCALE;

  // Minimales PDF 1.4 mit einer leeren Seite
  const pdf = [
    '%PDF-1.4',
    '1 0 obj',
    '<< /Type /Catalog /Pages 2 0 R >>',
    'endobj',
    '2 0 obj',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    'endobj',
    '3 0 obj',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + ptWidth.toFixed(2) + ' ' + ptHeight.toFixed(2) + '] /Resources << >> >>',
    'endobj',
    'xref',
    '0 4',
    '0000000000 65535 f ',
    '0000000009 00000 n ',
    '0000000058 00000 n ',
    '0000000115 00000 n ',
    'trailer',
    '<< /Size 4 /Root 1 0 R >>',
    'startxref',
    '178',
    '%%EOF',
  ].join('\n');

  return new TextEncoder().encode(pdf);
}

/**
 * Hauptfunktion: Erzeugt ein .goodnotes-Datei-ArrayBuffer aus einem
 * GoodDocument-Modell.
 *
 * Das Ergebnis kann direkt als .goodnotes-Datei heruntergeladen und in
 * GoodNotes geöffnet werden. Die enthaltenen Strokes sind native
 * GoodNotes-Stiftstriche, einzeln auswählbar und bearbeitbar.
 */
export async function writeGoodNotesDocument(doc: GoodDocument): Promise<Uint8Array> {
  const documentId = doc.id ?? generateUUID();
  const pages: GoodPage[] = doc.pages.map((p, i) => ({
    ...p,
    id: p.id ?? generateUUID(),
    width: p.width || PAGE_SIZES.A4.width,
    height: p.height || PAGE_SIZES.A4.height,
    paperType: p.paperType ?? 'blank',
  }));

  const entries: { name: string; data: Uint8Array }[] = [];

  // 1. Jede Seite als notes/<UUID>
  const pageUUIDs: string[] = [];
  for (const page of pages) {
    pageUUIDs.push(page.id);

    const pageData = encodePageObjectLog(page.strokes);
    entries.push({ name: `notes/${page.id}`, data: pageData });

    // Papier-Hintergrund als Attachment (leeres PDF)
    const paperPDF = createBlankPaperPDF(page.width, page.height);
    const paperUUID = generateUUID();
    entries.push({ name: `attachments/${paperUUID}`, data: paperPDF });
  }

  // 2. index.notes.pb
  entries.push({ name: 'index.notes.pb', data: encodeIndexNotes(pageUUIDs) });

  // 3. index.events.pb
  entries.push({ name: 'index.events.pb', data: encodeIndexEvents(pages) });

  // ZIP-Archiv erstellen
  const zipData = await writeZip(entries);
  return zipData;
}

/**
 * Hilfsfunktion: Erzeugt einen GoodStroke aus einem Array von Punkten.
 * Punkte sind [x, y, width] in Canvas-Einheiten.
 */
export function createStroke(
  points: Array<[number, number, number]>,
  color: [number, number, number, number] = DEFAULT_COLOR,
  kind: 'pen' | 'pencil' | 'highlighter' = 'pen',
  id?: string
): GoodStroke {
  return {
    points,
    color,
    kind,
    id,
  };
}

/**
 * Hilfsfunktion: Erzeugt eine leere GoodPage.
 */
export function createPage(
  width: number = PAGE_SIZES.A4.width,
  height: number = PAGE_SIZES.A4.height,
  id?: string
): GoodPage {
  return {
    id: id ?? generateUUID(),
    strokes: [],
    width,
    height,
    paperType: 'blank',
  };
}
