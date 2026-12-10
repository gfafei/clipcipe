import { useEffect } from 'react';

// Lightweight in-panel usage dialog (the extension has no UI component
// library). Closes via the Close button, an overlay click, or Esc.
export function HelpModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Clipcipe 使用帮助"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={headerStyle}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Clipcipe 使用说明</span>
          <button onClick={onClose} style={closeButtonStyle} aria-label="关闭帮助">
            ✕
          </button>
        </div>

        <div style={bodyStyle}>
          <p style={paragraphStyle}>
            Clipcipe 可以把网页上的一部分内容抓取为干净的 Markdown。整个过程完全在本地运行——
            无需账号、不联网、不存储数据。
          </p>

          <h3 style={headingStyle}>Single（单选）—— 抓取一个元素</h3>
          <ol style={listStyle}>
            <li>模式保持在 <b>Single</b>，点击 <b>Pick</b>。</li>
            <li>在网页上移动鼠标，光标下的元素会高亮显示，点击它。</li>
            <li>面板中出现 Markdown 预览，点击 <b>Copy</b> 即可复制。</li>
          </ol>

          <h3 style={headingStyle}>Range（范围）—— 抓取连续多个元素</h3>
          <p style={paragraphStyle}>
            适用于想抓取同一个父节点下连续的多个子元素（连续的段落、列表项、表格行……），
            又不想把整个父节点都抓下来的情况。
          </p>
          <ol style={listStyle}>
            <li>切换到 <b>Range</b>，点击 <b>Pick range</b>。</li>
            <li>点击范围的<b>第一个</b>元素。</li>
            <li>点击范围的<b>最后一个</b>元素。它必须和第一个元素在同一个父节点下；
              两者之间（含两端）的所有元素都会被抓取。</li>
            <li>如果两次点击的元素不是兄弟节点，第二次点击会自动成为新的起点，
              重新点击结束元素即可。</li>
          </ol>

          <h3 style={headingStyle}>提示</h3>
          <ul style={{ ...listStyle, paddingLeft: 18 }}>
            <li>选取时 Chrome 顶部会出现"此浏览器正在受到调试"的提示条，这是正常现象；
              关闭该提示条会取消本次选取。</li>
            <li>按 <b>Esc</b> 可以取消选取（也可以关闭本窗口）。</li>
            <li>选取同样支持 iframe 和 shadow DOM 内部的元素。</li>
            <li><b>Clear</b> 会清空当前预览，方便重新选取。</li>
          </ul>
        </div>

        <div style={footerStyle}>
          <button onClick={onClose} style={gotItButtonStyle}>
            知道了
          </button>
        </div>
      </div>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(32, 33, 36, 0.45)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const cardStyle: React.CSSProperties = {
  width: 'calc(100% - 32px)',
  maxWidth: 360,
  maxHeight: '85%',
  background: '#fff',
  borderRadius: 8,
  boxShadow: '0 8px 28px rgba(0,0,0,0.25)',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 14px',
  borderBottom: '1px solid #e0e0e0',
  flexShrink: 0,
};

const closeButtonStyle: React.CSSProperties = {
  border: 'none',
  background: 'transparent',
  fontSize: 14,
  lineHeight: 1,
  cursor: 'pointer',
  color: '#5f6368',
  padding: 4,
};

const bodyStyle: React.CSSProperties = {
  padding: '10px 14px',
  overflow: 'auto',
  fontSize: 12.5,
  lineHeight: 1.5,
  color: '#3c4043',
  flex: 1,
};

const headingStyle: React.CSSProperties = {
  fontSize: 13,
  margin: '14px 0 4px',
};

const paragraphStyle: React.CSSProperties = {
  margin: '4px 0',
};

const listStyle: React.CSSProperties = {
  margin: '4px 0',
  paddingLeft: 20,
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
};

const footerStyle: React.CSSProperties = {
  padding: '10px 14px',
  borderTop: '1px solid #e0e0e0',
  display: 'flex',
  justifyContent: 'flex-end',
  flexShrink: 0,
};

const gotItButtonStyle: React.CSSProperties = {
  background: '#1a73e8',
  color: '#fff',
  border: 'none',
  padding: '6px 16px',
  borderRadius: 4,
  fontSize: 13,
  cursor: 'pointer',
};
