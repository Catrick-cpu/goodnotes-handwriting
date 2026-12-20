/**
 * TextEditor: A text area whose contents are converted to handwriting strokes
 * on the active page via the glyph engine.
 */

import { useCallback } from 'react';
import { useDocument } from '../hooks/useDocument';

interface TextEditorProps {
  value: string;
  onChange: (value: string) => void;
}

export function TextEditor({ value, onChange }: TextEditorProps) {
  const { setPageText } = useDocument();

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const text = e.target.value;
      onChange(text);
      setPageText(text);
    },
    [onChange, setPageText]
  );

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-gray-700">
        Text to convert to handwriting
      </label>
      <textarea
        value={value}
        onChange={handleChange}
        rows={6}
        className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900
          focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none
          transition-all"
        placeholder="Type something here... it will appear as handwriting below."
        spellCheck={false}
      />
      <p className="text-xs text-gray-500">
        Each line becomes one editable stroke in the exported .goodnotes file.
      </p>
    </div>
  );
}

export default TextEditor;
