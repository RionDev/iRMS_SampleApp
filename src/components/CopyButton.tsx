import { useEffect, useRef, useState } from 'react';
import { useThemeStore } from '@common/stores/themeStore';

interface CopyButtonProps {
  text: string;
  title?: string;
}

/** 클립보드 복사 아이콘 단추 (흐린 글자색, 20px) — 복사하면 1.5초 동안 체크 */
export function CopyButton({ text, title = '복사' }: CopyButtonProps) {
  const { theme } = useThemeStore();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // HTTPS 가 아닌 곳 — textarea 로 복사
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopied(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={copied ? '복사됨' : title}
      aria-label={title}
      className="irms-btn-ghost"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '20px',
        height: '20px',
        padding: 0,
        border: 'none',
        borderRadius: theme.radius.sm,
        backgroundColor: 'transparent',
        color: copied ? theme.colors.successSoftText : theme.colors.textMuted,
        cursor: 'pointer',
        flexShrink: 0,
        verticalAlign: 'middle',
      }}
    >
      {copied ? (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      )}
    </button>
  );
}
