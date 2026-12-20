/**
 * useDocument: manages the document state (pages, strokes, text, layout).
 *
 * The document is the single source of truth. Editing text regenerates strokes
 * via the glyph engine. The GoodNotes export engine serializes the document
 * to a native .goodnotes ZIP blob.
 */

import { useState, useCallback } from 'react';
import {
  GoodDocument,
  GoodPage,
  PAGE_SIZES,
} from '../engines/goodnotes/types';
import { createPage, writeGoodNotesDocument } from '../engines/goodnotes/writer';
import {
  textToGoodStrokes,
  DEFAULT_HANDWRITING_STYLE,
  type HandwritingStyle,
} from '../engines/glyph/glyph-engine';

export interface DocumentState {
  pages: GoodPage[];
  title: string;
  activePageIndex: number;
  pageSize: keyof typeof PAGE_SIZES;
}

export const DEFAULT_PAGE_SIZE: keyof typeof PAGE_SIZES = 'A4';

function pageDims(size: keyof typeof PAGE_SIZES): { width: number; height: number } {
  const dims = PAGE_SIZES[size];
  if (dims) return dims;
  return PAGE_SIZES['A4']!;
}

export function useDocument() {
  const [title, setTitle] = useState<string>('Handwritten Note');
  const [pageSize, setPageSize] = useState<keyof typeof PAGE_SIZES>(DEFAULT_PAGE_SIZE);
  const [handwritingStyle, setHandwritingStyle] = useState<HandwritingStyle>(DEFAULT_HANDWRITING_STYLE);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const initialDims = pageDims(DEFAULT_PAGE_SIZE);
  const [pages, setPages] = useState<GoodPage[]>([
    createPage(initialDims.width, initialDims.height),
  ]);

  /** Rebuild the active page's strokes from the current text. */
  const setPageText = useCallback(
    (text: string, pageIndex: number = activePageIndex) => {
      const strokes = textToGoodStrokes(text, {
        xOffset: 40,
        yOffset: 60,
      }, handwritingStyle);
      setPages((prev) => {
        const next = [...prev];
        const page = { ...next[pageIndex]!, strokes };
        next[pageIndex] = page;
        return next;
      });
    },
    [activePageIndex, handwritingStyle]
  );

  /** Append a blank page. */
  const addPage = useCallback(() => {
    const dims = pageDims(pageSize);
    setPages((prev) => [...prev, createPage(dims.width, dims.height)]);
    setActivePageIndex((i) => i + 1);
  }, [pageSize]);

  /** Change page size for all pages (recenters existing strokes loosely). */
  const changePageSize = useCallback((size: keyof typeof PAGE_SIZES) => {
    setPageSize(size);
    const dims = pageDims(size);
    setPages((prev) => prev.map((p) => ({ ...p, width: dims.width, height: dims.height })));
  }, []);

  /** Build a GoodDocument from current state. */
  const buildDocument = useCallback((): GoodDocument => {
    return {
      id: undefined,
      title,
      pages: pages.map((p) => ({ ...p, paperType: 'blank' })),
    };
  }, [title, pages]);

  /** Export the document to a .goodnotes Uint8Array (ZIP). */
  const exportDocument = useCallback(async (): Promise<Uint8Array> => {
    return writeGoodNotesDocument(buildDocument());
  }, [buildDocument]);

  const activePage = pages[activePageIndex];

  return {
    title,
    setTitle,
    pages,
    activePage,
    activePageIndex,
    setActivePageIndex,
    pageSize,
    setPageSize,
    handwritingStyle,
    setHandwritingStyle,
    setPageText,
    addPage,
    changePageSize,
    buildDocument,
    exportDocument,
  };
}
