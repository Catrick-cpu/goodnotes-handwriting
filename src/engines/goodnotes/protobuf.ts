/**
 * Minimaler Protocol Buffers Wire-Format Schreiber.
 *
 * Implementiert die vier Standard-Wire-Types:
 *   0 = Varint, 1 = 64-bit fixed, 2 = length-delimited, 5 = 32-bit fixed
 *
 * Dies ist ein reiner Schreiber (kein Parser) und reicht aus, um
 * Goodnotes-kompatible Objekt-Log-Records zu erzeugen.
 */

function writeVarint(value: number): Uint8Array {
  const out: number[] = [];
  if (value < 0) {
    // Negativ als 64-Bit Varint (10 Bytes)
    for (let i = 0; i < 9; i++) {
      out.push(0xff);
    }
    out.push(0x01);
    return new Uint8Array(out);
  }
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

function writeField(fieldNumber: number, wireType: number, value: Uint8Array): Uint8Array {
  const key = (fieldNumber << 3) | wireType;
  const keyBytes = writeVarint(key);
  const result = new Uint8Array(keyBytes.length + value.length);
  result.set(keyBytes, 0);
  result.set(value, keyBytes.length);
  return result;
}

function writeVarintField(fieldNumber: number, value: number): Uint8Array {
  return writeField(fieldNumber, 0, writeVarint(value));
}

function writeFixed32Field(fieldNumber: number, value: number): Uint8Array {
  const buf = new Uint8Array(4);
  const dv = new DataView(buf.buffer);
  dv.setFloat32(0, value, true);
  return writeField(fieldNumber, 5, buf);
}

function writeLengthDelimitedField(fieldNumber: number, value: Uint8Array): Uint8Array {
  const lenBytes = writeVarint(value.length);
  const payload = new Uint8Array(lenBytes.length + value.length);
  payload.set(lenBytes, 0);
  payload.set(value, lenBytes.length);
  return writeField(fieldNumber, 2, payload);
}

function writeFixed64Field(fieldNumber: number, value: number): Uint8Array {
  const buf = new Uint8Array(8);
  const dv = new DataView(buf.buffer);
  dv.setFloat64(0, value, true);
  return writeField(fieldNumber, 1, buf);
}

/**
 * Serialisiert ein flaches Protobuf-Nachrichtenobjekt.
 * `fields` ist eine Abbildung Feldnummer -> Wert oder Array von Werten.
 * Unterstützte Werttypen:
 *   number                      -> Varint (wireType 0) oder Fixed32 (wireType 5, wenn wireTypes[field] === 5)
 *   Uint8Array                  -> Length-delimited (wireType 2)
 *   { kind: 'fixed32', value }  -> Fixed32 (wireType 5)
 *   { kind: 'fixed64', value }  -> Fixed64 (wireType 1)
 *
 * wireTypes gibt an, welche Felder als Fixed32 (wireType 5) statt Varint kodiert werden sollen.
 */
export function serializeMessage(
  fields:
    | Record<
        number,
        | number
        | Uint8Array
        | { kind: 'fixed32'; value: number }
        | { kind: 'fixed64'; value: number }
        | Array<number | Uint8Array>
      >,
  wireTypes?: Record<number, number>
): Uint8Array {
  const parts: Uint8Array[] = [];
  const fieldNums = Object.keys(fields).map(Number).sort((a, b) => a - b);

  for (const field of fieldNums) {
    const values = Array.isArray(fields[field]) ? fields[field] : [fields[field]];
    const wt = wireTypes?.[field] ?? 2; // Default: length-delimited

    for (const value of values) {
      if (typeof value === 'number') {
        if (wt === 5) {
          parts.push(writeFixed32Field(field, value));
        } else if (wt === 1) {
          parts.push(writeFixed64Field(field, value));
        } else {
          parts.push(writeVarintField(field, value));
        }
      } else if (value instanceof Uint8Array) {
        parts.push(writeLengthDelimitedField(field, value));
      } else if (value && typeof value === 'object' && 'kind' in value) {
        if (value.kind === 'fixed32') {
          parts.push(writeFixed32Field(field, value.value));
        } else if (value.kind === 'fixed64') {
          parts.push(writeFixed64Field(field, value.value));
        }
      }
    }
  }

  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    result.set(p, offset);
    offset += p.length;
  }
  return result;
}

/**
 * Erzeugt einen length-delimited Record: <varint length><message bytes>.
 * Dies ist das Format, in dem GoodNotes die Objekt-Log-Records speichert.
 */
export function lengthDelimitedRecord(messageBytes: Uint8Array): Uint8Array {
  const lenBytes = writeVarint(messageBytes.length);
  const result = new Uint8Array(lenBytes.length + messageBytes.length);
  result.set(lenBytes, 0);
  result.set(messageBytes, lenBytes.length);
  return result;
}

/**
 * Kodiert eine UTF-8 String als length-delimited Feld (Wire Type 2).
 */
export function writeStringField(fieldNumber: number, value: string): Uint8Array {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(value);
  return writeLengthDelimitedField(fieldNumber, bytes);
}

/**
 * Erzeugt ein UUID-Feld (Feldnummer 1, Wire Type 2, ASCII-Bytes).
 */
export function writeUUIDField(uuid: string): Uint8Array {
  return writeStringField(1, uuid);
}
