/**
 * App: Main shell for the GoodNotes Handwriting web app.
 *
 * Layout:
 *   - Header: title + page size selector
 *   - Left: text editor
 *   - Right: handwriting preview + export button
 */

import { useState } from 'react';
import { LayoutPanel } from './components/LayoutPanel';
import { TextEditor } from './components/TextEditor';
import { CanvasPreview } from './components/CanvasPreview';
import { ExportButton } from './components/ExportButton';
import { GlyphEditor } from './components/GlyphEditor';
import { useDocument } from './hooks/useDocument';
import { HANDWRITING_STYLES, type HandwritingStyle } from './engines/glyph/glyph-engine';

export default function App() {
  const {
    title,
    setTitle,
    pages,
    activePage,
    activePageIndex,
    pageSize,
    changePageSize,
    handwritingStyle,
    setHandwritingStyle,
  } = useDocument();

  const [text, setText] = useState('');

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="border-b border-gray-200 bg-white px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900 tracking-tight">
          GoodNotes Handwriting
        </h1>
        <p className="text-sm text-gray-500">
          Convert text to native GoodNotes strokes — export editable .goodnotes
          files, 100% client-side.
        </p>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8 gap-8 grid grid-cols-1 lg:grid-cols-12">
        {/* Left column: editor + layout controls */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-200">
            <LayoutPanel pageSize={pageSize} onChange={changePageSize} />
          </div>

          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-200">
            <TextEditor value={text} onChange={setText} />
          </div>

          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-200">
            <label className="text-sm font-medium text-gray-700 mb-2 block">
              Document title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-200">
            <label className="text-sm font-medium text-gray-700 mb-2 block">
              Handwriting style
            </label>
            <div className="space-y-2">
              {Object.entries(HANDWRITING_STYLES).map(([key, style]) => (
                <button
                  key={key}
                  onClick={() => setHandwritingStyle(key as HandwritingStyle)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-sm
                    ${handwritingStyle === key
                      ? 'bg-blue-50 border-blue-200 text-blue-700 font-medium'
                      : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                >
                  <span>{style.label}</span>
                  {handwritingStyle === key && (
                    <span className="text-xs font-bold">active</span>
                  )}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Each premade style uses a different stroke weight. Pick one, then
              type in the editor to see it render as handwriting.
            </p>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-200">
            <GlyphEditor />
          </div>
        </div>

        {/* Right column: preview + export */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-[70vh]">
            <div className="border-b border-gray-200 px-5 py-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">
                Preview ({activePageIndex + 1} of {pages.length})
              </h2>
              <ExportButton />
            </div>
            <div className="flex-1 overflow-auto p-6 bg-gray-50">
              <CanvasPreview page={activePage!} scale={1} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
