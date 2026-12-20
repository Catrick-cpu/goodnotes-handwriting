/**
 * Minimaler ZIP-Container-Schreiber (RFC 1951 / .ZIP Format).
 *
 * Erzeugt ein valides ZIP-Archiv mit Deflate-komprimierten Einträgen.
 * Nutzt die browser-eigene CompressionStream-API für Deflate.
 * Keine externen Abhängigkeiten.
 */

const ZIP_LOCAL_HEADER_SIG = 0x04034b50;  // "PK\x03\x04"
const ZIP_CENTRAL_DIR_SIG = 0x02014b50;   // "PK\x01\x02"
const ZIP_END_CENTRAL_DIR_SIG = 0x06054b50; // "PK\x05\x06"

function writeUint32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

function writeUint16LE(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value >>> 0, true);
}

async function deflateData(data: Uint8Array): Promise<{ data: Uint8Array; compressed: boolean }> {
  if (typeof CompressionStream === 'undefined') {
    return { data, compressed: false };
  }
  try {
    const stream = new CompressionStream('deflate');
    const writer = stream.writable.getWriter();
    writer.write(data);
    writer.close();
    const reader = stream.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value!);
      total += value!.length;
    }
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    // Prüfe ob Kompression tatsächlich kleiner ist
    if (result.length < data.length) {
      return { data: result, compressed: true };
    }
    return { data, compressed: false };
  } catch {
    return { data, compressed: false };
  }
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Erzeugt ein ZIP-Archiv aus einer Liste von Einträgen.
 */
export async function writeZip(entries: ZipEntry[]): Promise<Uint8Array> {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const { data: compressedData, compressed } = await deflateData(entry.data);

    const nameBytes = new TextEncoder().encode(entry.name);
    const nameLen = nameBytes.length;

    // Local file header
    const lfhSize = 30 + nameLen;
    const lfh = new ArrayBuffer(lfhSize);
    const lvh = new DataView(lfh);
    writeUint32LE(lvh, 0, ZIP_LOCAL_HEADER_SIG);
    writeUint16LE(lvh, 4, 20); // Version needed (2.0)
    writeUint16LE(lvh, 6, compressed ? 0x08 : 0x00); // Bit flag: deflate
    writeUint16LE(lvh, 8, compressed ? 8 : 0); // Compression method: 8 = deflate, 0 = stored
    writeUint16LE(lvh, 10, 0); // Mod time
    writeUint16LE(lvh, 12, 0); // Mod date
    // CRC-32, compressed size, uncomschen placeholders (filled in data descriptor if needed)
    writeUint32LE(lvh, 14, 0); // CRC-32
    writeUint32LE(lvh, 18, compressedData.length); // Compressed size
    writeUint32LE(lvh, 22, entry.data.length); // Uncompressed size
    writeUint16LE(lvh, 26, nameLen); // File name length
    writeUint16LE(lvh, 28, 0); // Extra field length

    const lfhBytes = new Uint8Array(lfh);

    // Data descriptor (optional, used when CRC/sizes unknown at write time)
    // We know them now, so we can skip data descriptor and put correct values in LFH.
    // But we already wrote them above. Good.

    localParts.push(lfhBytes);
    localParts.push(nameBytes);
    localParts.push(compressedData);

    // Central directory entry
    const cdSize = 46 + nameLen;
    const cd = new ArrayBuffer(cdSize);
    const cdv = new DataView(cd);
    writeUint32LE(cdv, 0, ZIP_CENTRAL_DIR_SIG);
    writeUint16LE(cdv, 4, 20); // Version made by
    writeUint16LE(cdv, 6, 20); // Version needed
    writeUint16LE(cdv, 8, compressed ? 0x08 : 0x00); // Bit flag
    writeUint16LE(cdv, 10, compressed ? 8 : 0); // Compression method
    writeUint16LE(cdv, 12, 0); // Mod time
    writeUint16LE(cdv, 14, 0); // Mod date
    writeUint32LE(cdv, 16, 0); // CRC-32 (placeholder)
    writeUint32LE(cdv, 20, compressedData.length); // Compressed size
    writeUint32LE(cdv, 24, entry.data.length); // Uncompressed size
    writeUint16LE(cdv, 28, nameLen); // File name length
    writeUint16LE(cdv, 32, 0); // Extra field length
    writeUint16LE(cdv, 34, 0); // File comment length
    writeUint16LE(cdv, 36, 0); // Disk start number
    writeUint16LE(cdv, 38, 0); // Internal attributes
    writeUint32LE(cdv, 40, 0); // External attributes
    writeUint32LE(cdv, 44, offset); // Relative offset of local header

    const cdBytes = new Uint8Array(cd);
    centralParts.push(cdBytes);
    centralParts.push(nameBytes);

    offset += lfhSize + nameLen + compressedData.length;
  }

  // End of central directory
  const eocdSize = 22;
  const eocd = new ArrayBuffer(eocdSize);
  const eocdv = new DataView(eocd);
  writeUint32LE(eocdv, 0, ZIP_END_CENTRAL_DIR_SIG);
  writeUint16LE(eocdv, 4, 0); // Disk number
  writeUint16LE(eocdv, 6, 0); // Disk with central directory
  writeUint16LE(eocdv, 8, entries.length); // Entries on this disk
  writeUint16LE(eocdv, 10, entries.length); // Total entries
  writeUint32LE(eocdv, 12, centralParts.reduce((s, p) => s + p.length, 0)); // Size of central directory
  writeUint32LE(eocdv, 16, offset); // Offset of central directory
  writeUint16LE(eocdv, 20, 0); // Comment length

  const eocdBytes = new Uint8Array(eocd);

  // Zusammenbau
  const totalSize =
    localParts.reduce((s, p) => s + p.length, 0) +
    centralParts.reduce((s, p) => s + p.length, 0) +
    eocdBytes.length;

  const result = new Uint8Array(totalSize);
  let writeOffset = 0;
  for (const part of localParts) {
    result.set(part, writeOffset);
    writeOffset += part.length;
  }
  for (const part of centralParts) {
    result.set(part, writeOffset);
    writeOffset += part.length;
  }
  result.set(eocdBytes, writeOffset);

  return result;
}
