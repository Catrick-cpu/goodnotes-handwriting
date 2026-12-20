/**
 * ExportButton: Serializes the document to a native .goodnotes ZIP blob and
 * triggers a browser download.
 */

import { useCallback } from 'react';
import { useDocument } from '../hooks/useDocument';

interface ExportButtonProps {
  disabled?: boolean;
  filename?: string;
}

export function ExportButton({ disabled = false, filename }: ExportButtonProps) {
  const { title, exportDocument } = useDocument();

  const handleExport = useCallback(async () => {
    if (disabled) return;
    const blob = await exportDocument();
    const url = URL.createObjectURL(
      new Blob([blob], { type: 'application/zip' })
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = filename ?? `${title.replace(/\s+/g, '_') || 'note'}.goodnotes`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [disabled, exportDocument, title, filename]);

  return (
    <button
      onClick={handleExport}
      disabled={disabled}
      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg
        bg-blue-600 text-white text-sm font-semibold shadow-sm
        hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500
        focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed
        transition-all"
    >
      <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
        />
      </svg>
      Export .goodnotes
    </button>
  );
}

export default ExportButton;
