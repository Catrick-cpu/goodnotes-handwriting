/**
 * LayoutPanel: Lets the user choose the page size (A4 / Letter / ...).
 */

import { useCallback } from 'react';
import { PAGE_SIZES } from '../engines/goodnotes/types';
interface LayoutPanelProps {
  pageSize: keyof typeof PAGE_SIZES;
  onChange: (size: keyof typeof PAGE_SIZES) => void;
}

export function LayoutPanel({ pageSize, onChange }: LayoutPanelProps) {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      onChange(e.target.value as keyof typeof PAGE_SIZES);
    },
    [onChange]
  );

  return (
    <div className="flex items-center gap-4">
      <label className="text-sm font-medium text-gray-700">Page size</label>
      <select
        value={pageSize}
        onChange={handleChange}
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
          focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
      >
        {Object.entries(PAGE_SIZES).map(([key, dims]) => (
          <option key={key} value={key as keyof typeof PAGE_SIZES}>
            {key} ({dims.width} × {dims.height} canvas units)
          </option>
        ))}
      </select>
      <p className="text-xs text-gray-500">
        Changing the page size rescales the document canvas.
      </p>
    </div>
  );
}

export default LayoutPanel;
