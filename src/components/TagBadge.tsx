import type { ReactNode } from 'react';
import { useThemeStore } from '@common/stores/themeStore';

interface TagBadgeProps {
  children: ReactNode;
  /** tag 태그 · label VT 라벨 — 둘 다 상태가 아니라 회색 꼬리표 (예전 호출 호환용으로 받는다) */
  variant?: 'tag' | 'label';
  /** sm = 표 안(기본, 22px), md = 상세(24px) */
  size?: 'sm' | 'md';
  /** 지정 시 누를 수 있는 꼬리표 (예: 그 태그로 다시 검색) */
  onClick?: () => void;
  title?: string;
}

/** 태그 · 라벨 회색 꼬리표 — common Chip 과 같은 모양. 칸이 좁으면 … 로 줄인다 */
export function TagBadge({ children, size = 'sm', onClick, title }: TagBadgeProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const h = size === 'md' ? 24 : 22;
  return (
    <span
      title={title}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation(); // 줄 클릭(상세 열기)과 나눈다
              onClick();
            }
          : undefined
      }
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      style={{
        display: 'inline-block',
        maxWidth: '100%',
        height: `${h}px`,
        lineHeight: `${h}px`,
        padding: '0 8px',
        boxSizing: 'border-box',
        borderRadius: theme.radius.sm,
        background: c.surfaceMuted,
        color: c.textSecondary,
        fontSize: theme.fontSize.sm,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        verticalAlign: 'middle',
        cursor: onClick ? 'pointer' : undefined,
      }}
    >
      {children}
    </span>
  );
}
