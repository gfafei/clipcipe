import { useCallback, useMemo, useState } from 'react';
import type { PickMode } from '../../lib/messages';
import { htmlToMarkdown } from '../../lib/markdown/turndownSetup';
import { renderMarkdownToHtml } from '../../lib/markdown/markdownPreview';
import { usePagePicker } from '../hooks/usePagePicker';
import { HelpModal } from './HelpModal';

interface Picked {
  markdown: string;
}

export function QuickClipView() {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [mode, setMode] = useState<PickMode>('single');
  const [helpOpen, setHelpOpen] = useState(false);

  const handlePicked = useCallback((html: string) => {
    setPicked({ markdown: htmlToMarkdown(html) });
    setCopied(false);
    setCopyError(null);
  }, []);
  const { picking, mode: activeMode, phase, startName, rangeWarning, pickError, start, cancel } =
    usePagePicker(handlePicked);

  async function handlePick() {
    await start(mode);
  }

  const renderedHtml = useMemo(() => (picked ? renderMarkdownToHtml(picked.markdown) : ''), [picked]);

  async function handleCopy() {
    if (!picked) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(picked.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Copy failed.');
    }
  }

  function handleClear() {
    setPicked(null);
    setCopied(false);
    setCopyError(null);
  }

  const hasMarkdown = !!picked?.markdown;

  return (
    <div
      style={{
        height: '100%',
        boxSizing: 'border-box',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'sans-serif',
        color: '#202124',
      }}
    >
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexShrink: 0 }}>
        <button onClick={handlePick} disabled={picking} style={primaryButtonStyle}>
          {picking ? 'Picking…' : mode === 'range' ? 'Pick range' : 'Pick'}
        </button>
        {picking && (
          <button onClick={cancel} style={secondaryButtonStyle}>
            Cancel
          </button>
        )}
        {hasMarkdown && (
          <>
            <button onClick={handleCopy} style={secondaryButtonStyle}>
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button onClick={handleClear} style={secondaryButtonStyle}>
              Clear
            </button>
          </>
        )}
        <button
          onClick={() => setHelpOpen(true)}
          disabled={picking}
          style={{ ...secondaryButtonStyle, marginLeft: 'auto' }}
          aria-label="Help"
          title="How to use Clipcipe"
        >
          Help
        </button>
      </div>

      <div style={{ display: 'flex', gap: 0, marginBottom: 12, flexShrink: 0 }} role="group" aria-label="Pick mode">
        <button
          onClick={() => setMode('single')}
          disabled={picking}
          style={mode === 'single' ? modeButtonActiveStyle : modeButtonStyle}
        >
          Single
        </button>
        <button
          onClick={() => setMode('range')}
          disabled={picking}
          style={{ ...(mode === 'range' ? modeButtonActiveStyle : modeButtonStyle), borderLeft: 'none' }}
        >
          Range
        </button>
      </div>

      {pickError && <div style={errorStyle}>{pickError}</div>}
      {copyError && <div style={errorStyle}>{copyError}</div>}

      {picking && activeMode === 'single' && (
        <div style={infoStyle}>Click an element in the page to clip it — Esc to cancel</div>
      )}

      {picking && activeMode === 'range' && phase === 'start' && (
        <div style={infoStyle}>Step 1 of 2 — click the first element of the range. Esc to cancel</div>
      )}

      {picking && activeMode === 'range' && phase === 'end' && (
        <>
          <div style={{ ...infoStyle, background: '#fef7e0', color: '#7c4a00' }}>
            Step 2 of 2 — click the last element. It must share the same parent as the start
            {startName ? ` (<${startName}>)` : ''}; everything in between is clipped.
          </div>
          {rangeWarning && <div style={warningStyle}>{rangeWarning}</div>}
        </>
      )}

      {picked && (
        <>
          <style>{markdownPreviewCss}</style>
          <div
            className="clipcipe-markdown-preview"
            style={previewBoxStyle}
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        </>
      )}

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

const errorStyle: React.CSSProperties = {
  background: '#fdecea',
  color: '#b71c1c',
  padding: '8px 10px',
  borderRadius: 4,
  fontSize: 12,
  marginBottom: 12,
};

const warningStyle: React.CSSProperties = {
  background: '#fef7e0',
  color: '#7c4a00',
  padding: '8px 10px',
  borderRadius: 4,
  fontSize: 12,
  marginBottom: 12,
};

const infoStyle: React.CSSProperties = {
  background: '#e8f0fe',
  color: '#174ea6',
  padding: '8px 10px',
  borderRadius: 4,
  fontSize: 12,
  marginBottom: 12,
  flexShrink: 0,
};

const modeButtonStyle: React.CSSProperties = {
  background: '#fff',
  color: '#333',
  border: '1px solid #ccc',
  padding: '4px 12px',
  fontSize: 12,
  cursor: 'pointer',
};

const modeButtonActiveStyle: React.CSSProperties = {
  ...modeButtonStyle,
  background: '#e8f0fe',
  color: '#174ea6',
  borderColor: '#1a73e8',
};

const primaryButtonStyle: React.CSSProperties = {
  background: '#1a73e8',
  color: '#fff',
  border: 'none',
  padding: '8px 16px',
  borderRadius: 4,
  fontSize: 13,
  cursor: 'pointer',
};

const secondaryButtonStyle: React.CSSProperties = {
  background: '#fff',
  color: '#333',
  border: '1px solid #ccc',
  padding: '6px 12px',
  borderRadius: 4,
  fontSize: 13,
  cursor: 'pointer',
};

const previewBoxStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  flex: 1,
  minHeight: 0,
  overflow: 'auto',
  fontSize: 13,
  padding: '8px 12px',
  border: '1px solid #ccc',
  borderRadius: 4,
  background: '#fff',
};

// Scoped to .clipcipe-markdown-preview so it only styles rendered-markdown
// output, never the rest of the side panel's own UI.
const markdownPreviewCss = `
.clipcipe-markdown-preview h1, .clipcipe-markdown-preview h2, .clipcipe-markdown-preview h3 {
  margin: 12px 0 6px;
  line-height: 1.3;
}
.clipcipe-markdown-preview h1 { font-size: 20px; }
.clipcipe-markdown-preview h2 { font-size: 17px; }
.clipcipe-markdown-preview h3 { font-size: 14px; }
.clipcipe-markdown-preview p { margin: 8px 0; line-height: 1.5; }
.clipcipe-markdown-preview ul, .clipcipe-markdown-preview ol { margin: 8px 0; padding-left: 22px; }
.clipcipe-markdown-preview li { margin: 2px 0; }
.clipcipe-markdown-preview blockquote {
  margin: 8px 0;
  padding: 2px 10px;
  border-left: 3px solid #ccc;
  color: #555;
}
.clipcipe-markdown-preview code {
  background: #f1f3f4;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 12px;
}
.clipcipe-markdown-preview pre {
  background: #f1f3f4;
  padding: 8px;
  border-radius: 4px;
  overflow: auto;
}
.clipcipe-markdown-preview pre code { background: none; padding: 0; }
.clipcipe-markdown-preview img { max-width: 100%; }
.clipcipe-markdown-preview a { color: #1a73e8; }
`;
