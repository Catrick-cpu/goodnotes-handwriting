/**
 * Apple libcompression LZ4 Frame Encoder (`bv41` Format).
 *
 * GoodNotes komprimiert jeden Stroke-Geometrie-Blob mit Apples COMPRESSION_LZ4,
 * der Standard-LZ4-Blockdaten in einem eigenen Frame verpackt:
 *
 *   bv41 + uint32 decompressed_size + uint32 compressed_size + LZ4 Block
 *   bv4- + uint32 size + Rohdaten (unkomprimierter Block)
 *   bv4$ Ende-Marker
 *
 * Dieses Modul implementiert einen einfachen LZ4-Block-Kompressor sowie den
 * Frame-Enkoder. Für kleine Stroke-Daten wird der unkomprimierte Block
 * (`bv4-`) verwendet, was GoodNotes ebenfalls akzeptiert.
 */

const MAGIC_COMPRESSED = new TextEncoder().encode('bv41');
const MAGIC_UNCOMPRESSED = new TextEncoder().encode('bv4-');
const MAGIC_END = new TextEncoder().encode('bv4$');

const MIN_MATCH = 4;
const HASH_BITS = 15;
const HASH_SIZE = 1 << HASH_BITS;
const HASH_MASK = HASH_SIZE - 1;

function hash4(data: Uint8Array, i: number): number {
  return (
    ((data[i]! << 8) | data[i + 1]!) ^
    (((data[i + 2]! << 8) | data[i + 3]!) * 2654435761)
  ) & HASH_MASK;
}

/**
 * Komprimiert einen Standard-LZ4-Block (ohne Frame-Header).
 * Gibt die komprimierten Bytes zurück oder null, wenn die Daten nicht
 * kleiner werden.
 */
function lz4BlockCompress(input: Uint8Array): Uint8Array | null {
  const n = input.length;
  if (n < MIN_MATCH) return null;

  const hashTable = new Int32Array(HASH_SIZE).fill(-1);
  const output: number[] = [];
  let i = 0;
  let anchor = 0;

  while (i < n - MIN_MATCH + 1) {
    const h = hash4(input, i);
    const prev = hashTable[h]!;
    hashTable[h] = i;

    if (prev < 0 || i - prev > 65535 || !matchAt(input, prev, i)) {
      i++;
      continue;
    }

    // Match gefunden – Literals bis hierher ausgeben
    const literalLen = i - anchor;
    if (literalLen > 0) {
      emitLiteral(output, input, anchor, literalLen);
    }

    // Match-Länge bestimmen
    let matchLen = MIN_MATCH;
    while (anchor + literalLen + matchLen < n && input[anchor + literalLen + matchLen] === input[prev + matchLen]) {
      matchLen++;
    }

    // Offset
    const offset = i - prev;
    output.push(offset & 0xff);
    output.push((offset >> 8) & 0xff);

    // Match-Länge encodieren
    let mLen = matchLen - MIN_MATCH;
    if (mLen >= 15) {
      output.push(0xf0); // token high nibble 15
      let remaining = mLen - 15;
      while (remaining >= 255) {
        output.push(255);
        remaining -= 255;
      }
      output.push(remaining);
    } else {
      output.push(mLen); // low nibble only, high nibble already set
    }

    i += matchLen;
    anchor = i;

    // Hash für die übersprungenen Bytes aktualisieren
    for (let j = i - MIN_MATCH + 1; j < i; j++) {
      if (j < n - MIN_MATCH + 1) {
        hashTable[hash4(input, j)] = j;
      }
    }
  }

  // Restliche Literals
  const remainingLiteral = n - anchor;
  if (remainingLiteral > 0) {
    emitLiteral(output, input, anchor, remainingLiteral);
  }

  const compressed = new Uint8Array(output);
  if (compressed.length >= n) return null;
  return compressed;
}

function matchAt(data: Uint8Array, a: number, b: number): boolean {
  if (a < 0 || b < 0) return false;
  return data[a] === data[b] && data[a + 1] === data[b + 1] && data[a + 2] === data[b + 2] && data[a + 3] === data[b + 3];
}

function emitLiteral(output: number[], input: Uint8Array, anchor: number, len: number): void {
  let litLen = len;
  // Token: High Nibble = Literal Length, Low Nibble = Match Length (0 wenn nur Literals)
  if (litLen >= 15) {
    output.push(0xf0);
    let remaining = litLen - 15;
    while (remaining >= 255) {
      output.push(255);
      remaining -= 255;
    }
    output.push(remaining);
  } else {
    output.push(litLen << 4);
  }
  for (let j = 0; j < len; j++) {
    output.push(input[anchor + j]!);
  }
}

/**
 * Kodiert einen Apple-LZ4 Frame um die gegebenen Rohdaten.
 * Versucht zuerst LZ4-Kompression; falls die Daten nicht kleiner werden,
 * wird der unkomprimierte Block (bv4-) verwendet.
 */
export function appleLZ4Encode(input: Uint8Array): Uint8Array {
  // Versuch: komprimiert
  const compressed = lz4BlockCompress(input);

  if (compressed && compressed.length < input.length) {
    const header = new Uint8Array(12);
    header.set(MAGIC_COMPRESSED, 0);
    new DataView(header.buffer, 4, 4).setUint32(0, input.length, true);     // decompressed size
    new DataView(header.buffer, 8, 4).setUint32(0, compressed.length, true); // compressed size

    const result = new Uint8Array(12 + compressed.length + MAGIC_END.length);
    result.set(header, 0);
    result.set(compressed, 12);
    result.set(MAGIC_END, 12 + compressed.length);
    return result;
  }

  // Fallback: unkomprimierter Block (bv4-), wird von GoodNotes akzeptiert
  const header = new Uint8Array(8);
  header.set(MAGIC_UNCOMPRESSED, 0);
  new DataView(header.buffer, 4, 4).setUint32(0, input.length, true);

  const result = new Uint8Array(8 + input.length + MAGIC_END.length);
  result.set(header, 0);
  result.set(input, 8);
  result.set(MAGIC_END, 8 + input.length);
  return result;
}
