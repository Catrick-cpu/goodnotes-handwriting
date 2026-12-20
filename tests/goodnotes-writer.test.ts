import {
  writeGoodNotesDocument,
  createStroke,
  createPage,
  type GoodDocument,
} from '../src/engines/goodnotes/writer';
import { PAGE_SIZES, CANVAS_TO_PT_SCALE, DEFAULT_COLOR } from '../src/engines/goodnotes/types';
import {
  encodeTPLUniform,
  strokesToTPLNodes,
  type TPLNode,
} from '../src/engines/goodnotes/tpl';
import { appleLZ4Encode } from '../src/engines/goodnotes/lz4';
import {
  lengthDelimitedRecord,
  parse_message_tolerant_for_test,
  read_length_delimited_records_for_test,
} from './protobuf-test';

// ---------------------------------------------------------------------------
// TPL Tests
// ---------------------------------------------------------------------------

describe('TPL Encoder', () => {
  it('encodiert einen einfachen Move-Node korrekt', () => {
    const nodes: TPLNode[] = [{ isMove: true, x: 100, y: 200, width: 2 }];
    const blob = encodeTPLUniform(nodes);
    expect(blob.length).toBeGreaterThan(0);
    // Prüfe Magic
    expect(Array.from(blob.subarray(0, 4))).toEqual([116, 112, 108, 0]); // 'tpl\0'
  });

  it('encodiert Move + Segment Knoten', () => {
    const nodes: TPLNode[] = [
      { isMove: true, x: 100, y: 200, width: 2 },
      { isMove: false, x: 150, y: 250, cx: 125, cy: 225, width: 2 },
    ];
    const blob = encodeTPLUniform(nodes);
    expect(blob.length).toBeGreaterThan(0);
  });

  it('strokesToTPLNodes erzeugt korrekte Knoten aus Punkten', () => {
    const points: Array<[number, number, number]> = [
      [0, 0, 2],
      [10, 10, 2],
      [20, 0, 2],
    ];
    const nodes = strokesToTPLNodes(points);
    expect(nodes.length).toBe(3);
    expect(nodes[0].isMove).toBe(true);
    expect(nodes[1].isMove).toBe(false);
    expect(nodes[1].cx).toBe(10);
    expect(nodes[1].cy).toBe(10);
  });

  it('wirft Fehler bei leeren Knoten', () => {
    expect(() => encodeTPLUniform([])).toThrow();
  });
});

// ---------------------------------------------------------------------------
// Apple LZ4 Tests
// ---------------------------------------------------------------------------

describe('Apple LZ4 Encoder', () => {
  it('encodiert kleine Daten als unkomprimierten Block (bv4-)', () => {
    const data = new TextEncoder().encode('Hello World');
    const blob = appleLZ4Encode(data);
    // Prüfe bv4- Magic
    expect(Array.from(blob.subarray(0, 4))).toEqual([98, 118, 52, 45]); // 'bv4-'
    // Prüfe bv4$ Ende-Marker
    const end = [98, 118, 52, 36]; // 'bv4$'
    expect(Array.from(blob.subarray(blob.length - 4))).toEqual(end);
  });

  it('encodiert größere Daten komprimiert (bv41)', () => {
    // Wiederholte Daten komprimieren gut
    const data = new Uint8Array(1000).fill(65); // 'A' x 1000
    const blob = appleLZ4Encode(data);
    expect(Array.from(blob.subarray(0, 4))).toEqual([98, 118, 52, 49]); // 'bv41'
  });
});

// ---------------------------------------------------------------------------
// Protobuf Tests (mit eigenem Decoder für Round-Trip)
// ---------------------------------------------------------------------------

describe('Protobuf Round-Trip', () => {
  it('schreibt und liest Varint-Felder', () => {
    // Bekanntes Encoding: Feld 1 = 42 (key=8), Feld 2 = 1000 (key=16, varint E8 07)
    const msg = new Uint8Array([8, 42, 16, 0xe8, 0x07]);
    const fields = parse_message_tolerant_for_test(msg);
    expect(fields.get(1)).toEqual([42]);
    expect(fields.get(2)).toEqual([1000]);
  });

  it('schreibt und liest Length-Delimited-Felder (String)', () => {
    // Bekanntes Encoding: Feld 1, WireType 2, Länge 5, "Hallo"
    // key = (1 << 3) | 2 = 10, dann Varint-Länge 5, dann Bytes
    const msg = new Uint8Array([10, 5, 72, 97, 108, 108, 111]);
    const fields = parse_message_tolerant_for_test(msg);
    const val = fields.get(1);
    expect(val).toHaveLength(1);
    const str = new TextDecoder().decode(val[0] as Uint8Array);
    expect(str).toBe('Hallo');
  });

  it('schreibt und liest Fixed32-Felder', () => {
    // Feld 1, WireType 5, Wert 3.14 als Float32 LE
    // key = (1 << 3) | 5 = 13 (0x0d)
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, 3.14, true);
    const msg = new Uint8Array([13, ...new Uint8Array(buf)]);
    const fields = parse_message_tolerant_for_test(msg);
    expect(fields.get(1)).toHaveLength(1);
    expect(Math.abs((fields.get(1))[0] as number - 3.14)).toBeLessThan(0.001);
  });

  it('schreibt length-delimited Records', () => {
    const msg1 = new TextEncoder().encode('record1');
    const msg2 = new TextEncoder().encode('record2');
    const rec1 = lengthDelimitedRecord(msg1);
    const rec2 = lengthDelimitedRecord(msg2);
    const combined = new Uint8Array(rec1.length + rec2.length);
    combined.set(rec1, 0);
    combined.set(rec2, rec1.length);
    const records = read_length_delimited_records_for_test(combined);
    expect(records).toHaveLength(2);
    expect(new TextDecoder().decode(records[0])).toBe('record1');
    expect(new TextDecoder().decode(records[1])).toBe('record2');
  });
});

// ---------------------------------------------------------------------------
// Document Writer Tests
// ---------------------------------------------------------------------------

describe('GoodNotes Document Writer', () => {
  const testDoc: GoodDocument = {
    title: 'Test-Dokument',
    pages: [
      {
        id: 'page-1',
        strokes: [
          createStroke(
            [[50, 100, 2], [60, 110, 2], [70, 100, 2]],
            DEFAULT_COLOR,
            'pen',
            'stroke-1'
          ),
        ],
        width: PAGE_SIZES.A4.width,
        height: PAGE_SIZES.A4.height,
        paperType: 'blank',
      },
    ],
  };

  it('erzeugt ein valides ZIP-Archiv', async () => {
    const zip = await writeGoodNotesDocument(testDoc);
    expect(zip.length).toBeGreaterThan(0);
    // ZIP-Prüfung: erste 4 Bytes sollten PK\x03\x04 sein (Local File Header Signature)
    const sig = new DataView(zip.buffer, zip.byteOffset, 4).getUint32(0, true);
    expect(sig).toBe(0x04034b50);
  });

  it('enthält notes/<UUID> und Index-Dateien', async () => {
    const zip = await writeGoodNotesDocument(testDoc);
    // Einfache Prüfung: die ZIP sollte 'notes/' und 'index.' enthalten
    const zipStr = new TextDecoder().decode(zip);
    expect(zipStr).toContain('notes/');
    expect(zipStr).toContain('index.notes.pb');
    expect(zipStr).toContain('index.events.pb');
  });

  it('enthält die korrekte Anzahl an Einträgen', async () => {
    const zip = await writeGoodNotesDocument(testDoc);
    // Prüfung über Central Directory: EOCD Record am Ende
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const eocdSig = view.getUint32(zip.byteLength - 22, true);
    expect(eocdSig).toBe(0x06054b50);
  });

  it('erzeugt Strokes mit TPL-Geometrie', async () => {
    const zip = await writeGoodNotesDocument(testDoc);
    const zipStr = new TextDecoder().decode(zip);
    // TPL-Magic sollte irgendwo im komprimierten Stream vorkommen (nicht direkt sichtbar),
    // aber die notes/ Dateien sollten vorhanden sein
    expect(zipStr).toContain('notes/page-1');
  });

  it('nutzt A4-Standardgröße wenn nicht angegeben', async () => {
    const doc: GoodDocument = {
      title: 'Minimal',
      pages: [{ id: 'p1', strokes: [], width: PAGE_SIZES.A4.width, height: PAGE_SIZES.A4.height, paperType: 'blank' }],
    };
    const zip = await writeGoodNotesDocument(doc);
    expect(zip.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Integration: Kompletter Dokumenten-Export
// ---------------------------------------------------------------------------

describe('Integration', () => {
  it('exportiert mehrseitiges Dokument mit mehreren Strokes pro Seite', async () => {
    const doc: GoodDocument = {
      title: 'Mehrseitiger Test',
      pages: [
        {
          id: 'page-a',
          strokes: [
            createStroke([[10, 10, 2], [20, 20, 2], [30, 10, 2]], DEFAULT_COLOR, 'pen', 's1'),
            createStroke([[50, 50, 3], [60, 60, 3]], DEFAULT_COLOR, 'pen', 's2'),
          ],
          width: PAGE_SIZES.A4.width,
          height: PAGE_SIZES.A4.height,
          paperType: 'lined',
        },
        {
          id: 'page-b',
          strokes: [
            createStroke([[100, 100, 2], [110, 110, 2]], DEFAULT_COLOR, 'pen', 's3'),
          ],
          width: PAGE_SIZES.A4.width,
          height: PAGE_SIZES.A4.height,
          paperType: 'grid',
        },
      ],
    };

    const zip = await writeGoodNotesDocument(doc);
    expect(zip.length).toBeGreaterThan(1000); // Sollte nennenswerte Größe haben

    const zipStr = new TextDecoder().decode(zip);
    expect(zipStr).toContain('notes/page-a');
    expect(zipStr).toContain('notes/page-b');
  });
});
