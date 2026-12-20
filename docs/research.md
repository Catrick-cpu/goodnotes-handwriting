# GoodNotes Handwriting — Research & Format Notes

## Objective
Convert digital text to realistic handwriting and export as native `.goodnotes` files with individually editable strokes.

## GoodNotes `.goodnotes` File Format

A `.goodnotes` file is a **ZIP container** (RFC 1951 Deflate) with the following layout:

```
notes/<UUID>          # per-page object log (length-delimited protobuf records)
attachments/<UUID>    # paper background (PDF)
index.notes.pb        # page order (page UUIDs)
index.events.pb       # document event log (page creation events)
```

### Page object log (`notes/<UUID>`)
Each page stores a sequence of **Header + Body** record pairs, each length-delimited (protobuf wire-type 2). One pair per stroke/object.

**Header fields** (object metadata):
- f1: object UUID (string)
- f2: version {f1: counter, f2: hash} (embedded message)
- f3: deleted flag (0 = not deleted)
- f9: Lamport sequence number
- f16: object class (24 = ink/shape)

**Body fields** (kind 7 = stroke/header):
- f7 = embedded stroke message containing:
  - f1: object UUID (string)
  - f2: Apple-LZ4-compressed TPL geometry blob
  - f4: RGBA color (four fixed32 float fields 1-4)
  - f6: translation {dx, dy}
  - f14: not-deleted flag (0)

### TPL geometry container
GoodNotes stores stroke geometry in a self-describing TPL container (decompressed from the Apple-LZ4 `bv41` blob):

```
"tpl\0" | u32 total_length | type_signature (ASCII) | "\0" | values
```

Type signature characters:
- `v` = uint16 (2 bytes)
- `u` = float32 (4 bytes)
- `f` = float32 (4 bytes)
- `A(T)` = uint32 count followed by that many T
- `S(T...)` = struct of listed members
- All little-endian, no padding/alignment

**Uniform pen layout** used for export:
`vuA(v)A(S(uu))A(S(uuuu))vA(f)`

This matches the layout detected by goodparse for uniform-pen strokes (ballpoint/marker/highlighter).

### Midpoint quadratic Bézier smoothing
Stored points are **control points**; the visible curve is the midpoint quadratic between consecutive controls. To reconstruct the drawn path: walk control points, and for each pair `(P[i], P[i+1])` emit a quadratic segment to `mid(P[i], P[i+1])` using `P[i+1]` as the control point. Strokes remain individually selectable, movable, and editable via the lasso tool in GoodNotes because each is a native stroke object.

### Apple LZ4 `bv41` frame encoding
Each geometry blob is wrapped in Apple's libcompression LZ4 frame:

```
bv41 + u32 decompressed_size + u32 compressed_size + LZ4 block
bv4- + u32 size             + raw data (uncompressed block fallback)
bv4$                        # end marker
```

For small stroke data, the uncompressed block (`bv4-`) is used and accepted by GoodNotes.

### Paper attachment
Each page gets an `attachments/<UUID>` containing a minimal valid PDF 1.4 with a blank page sized to the canvas (canvas units × 6/11 = PDF points).

### Coordinate scale
Canvas units → PDF points scale = 6/11. A4 = 1091 × 1543 canvas units (≈ 595 × 842 pt).

## Stack
- Vite + React 18 + TypeScript (strict)
- Tailwind CSS
- Vitest + jsdom (tests)
- Zero external dependencies for the export engine (browser `CompressionStream` for Deflate, `crypto.getRandomValues` for UUIDs)
- 100% client-side, no accounts, no paid APIs

## Reverse-engineering sources
- goodparse (franzthiemann)
- parser-for-goodnotes (Kaih1825)
- gnreader (oenderg)

## Project structure
```
src/
  engines/goodnotes/   # export engine: types, protobuf, lz4, tpl, zip, writer
  engines/glyph/       # glyph engine: char -> handwriting control points
  engines/preview/     # canvas renderer: midpoint-quadratic stroke drawing
  hooks/               # useDocument: document state + export
  components/          # TextEditor, CanvasPreview, LayoutPanel, ExportButton
  App.tsx, main.tsx
tests/
  goodnotes-writer.test.ts   # 16 tests, all passing
```

## Known limitations / future work
- Glyph set covers lowercase a-z + space only; uppercase, digits, punctuation can be added to `GLYPHS`.
- Optional Phase 6: Glyph Editor for custom handwriting glyph design.
- No IndexedDB persistence wired up yet (storage/ dir exists but unused).
