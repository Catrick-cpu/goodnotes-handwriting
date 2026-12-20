/**
 * Test-Hilfsmodul: Re-Export der Protobuf-Parser-Funktionen mit Test-Namen.
 * Die Produktions-Datei protobuf.ts enthält nur den Schreiber; hier stellen
 * wir die Parser-Funktionen für Round-Trip-Tests zur Verfügung.
 */

export {
  serializeMessage,
  lengthDelimitedRecord,
} from '../src/engines/goodnotes/protobuf';

// Parser-Funktionen aus protobuf.ts für Round-Trip-Verifikation
export function parse_message_tolerant_for_test(data: Uint8Array): Map<number, any[]> {
  return parseMessageTolerant(data);
}

export function iter_fields_tolerant_for_test(data: Uint8Array): Array<[number, number, any]> {
  return iterFieldsTolerant(data);
}

export function read_length_delimited_records_for_test(data: Uint8Array): Uint8Array[] {
  return readLengthDelimitedRecords(data);
}

// Inline-Implementierungen der Parser (dupliziert aus protobuf.ts für Tests,
// damit die Test-Datei unabhängig von internen Änderungen bleibt)

function readVarint(data: Uint8Array, i: number): [number, number] {
  let shift = 0;
  let result = 0;
  while (true) {
    const b = data[i];
    i++;
    result |= (b & 0x7f) << shift;
    if (!(b & 0x80)) return [result, i];
    shift += 7;
  }
}

function parseMessageTolerant(data: Uint8Array): Map<number, any[]> {
  const out = new Map<number, any[]>();
  let i = 0;
  const n = data.length;
  try {
    while (i < n) {
      const [key, nextI] = readVarint(data, i);
      i = nextI;
      const field = key >> 3;
      const wt = key & 7;
      if (wt === 0) {
        const [val, ni] = readVarint(data, i);
        i = ni;
        const arr = out.get(field) ?? [];
        arr.push(val);
        out.set(field, arr);
      } else if (wt === 2) {
        const [ln, ni] = readVarint(data, i);
        i = ni;
        if (i + ln > n) return out;
        const arr = out.get(field) ?? [];
        arr.push(data.subarray(i, i + ln));
        out.set(field, arr);
        i += ln;
      } else if (wt === 5) {
        if (i + 4 > n) return out;
        const val = new DataView(data.buffer, data.byteOffset + i, 4).getFloat32(0, true);
        const arr = out.get(field) ?? [];
        arr.push(val);
        out.set(field, arr);
        i += 4;
      } else if (wt === 1) {
        if (i + 8 > n) return out;
        const arr = out.get(field) ?? [];
        arr.push(null);
        out.set(field, arr);
        i += 8;
      } else {
        return out;
      }
    }
  } catch {
    return out;
  }
  return out;
}

function iterFieldsTolerant(data: Uint8Array): Array<[number, number, any]> {
  const out: Array<[number, number, any]> = [];
  let i = 0;
  const n = data.length;
  try {
    while (i < n) {
      const [key, nextI] = readVarint(data, i);
      i = nextI;
      const field = key >> 3;
      const wt = key & 7;
      if (wt === 0) {
        const [val, ni] = readVarint(data, i);
        i = ni;
        out.push([field, wt, val]);
      } else if (wt === 2) {
        const [ln, ni] = readVarint(data, i);
        i = ni;
        if (i + ln > n) return out;
        out.push([field, wt, data.subarray(i, i + ln)]);
        i += ln;
      } else if (wt === 5) {
        if (i + 4 > n) return out;
        const val = new DataView(data.buffer, data.byteOffset + i, 4).getFloat32(0, true);
        out.push([field, wt, val]);
        i += 4;
      } else if (wt === 1) {
        if (i + 8 > n) return out;
        out.push([field, wt, null]);
        i += 8;
      } else {
        return out;
      }
    }
  } catch {
    return out;
  }
  return out;
}

function readLengthDelimitedRecords(data: Uint8Array): Uint8Array[] {
  const records: Uint8Array[] = [];
  let i = 0;
  const n = data.length;
  while (i < n) {
    const [ln, ni] = readVarint(data, i);
    i = ni;
    records.push(data.subarray(i, i + ln));
    i += ln;
  }
  return records;
}
