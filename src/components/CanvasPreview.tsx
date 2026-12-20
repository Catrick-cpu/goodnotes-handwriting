/**
 * CanvasPreview: Renders the active page's strokes to a canvas so the user can
 * see the handwriting output before exporting.
 */

import { useEffect, useRef } from 'react';
import { renderPage } from '../engines/preview/preview-engine';
import { GoodPage } from '../engines/goodnotes/types';

interface CanvasPreviewProps {
  page: GoodPage;
  scale?: number;
}

export function CanvasPreview({ page, scale = 1 }: CanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPage(canvas, page.strokes, page.width, page.height, { scale });
  }, [page, scale]);

  return (
    <div className="flex items-center justify-center bg-gray-50 border border-gray-200 rounded-lg shadow-sm">
      <canvas
        ref={canvasRef}
        className="max-w-full max-h-[80vh] object-contain"
        aria-label="Handwriting preview"
      />
    </div>
  );
}

export default CanvasPreview;
