import type { ReactNode } from 'react';
import { ErrorBanner } from '@common/components/ErrorBanner';
import { useThemeStore } from '@common/stores/themeStore';
import type { StatState } from '../hooks/useStat';
import { CardEmpty } from './ChartCard';

/** 처음 뜰 때 자리 — 막대 목록(rows) 또는 세로 막대 차트(columns) 모양의 흐린 상자. 글자 없이 자리만 잡는다 */
export function CardSkeleton({ height, shape = 'rows' }: { height: number; shape?: 'rows' | 'columns' }) {
  const { theme } = useThemeStore();
  const fill = theme.colors.surfaceMuted;
  const rows = shape === 'rows' ? Math.max(1, Math.min(10, Math.floor((height - 24) / 24))) : 0;
  return (
    <div role="status" aria-label="불러오는 중" style={{ height: `${height}px`, boxSizing: 'border-box', padding: '12px 16px', overflow: 'hidden' }}>
      {shape === 'rows' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '25% minmax(0, 1fr) 48px', gap: '10px', alignItems: 'center', height: '14px' }}>
              <span style={{ height: '8px', background: fill, borderRadius: '2px', opacity: 0.8 }} />
              <span style={{ height: '10px', width: `${Math.max(12, 92 - i * 9)}%`, background: fill, borderRadius: '2px' }} />
              <span style={{ height: '8px', background: fill, borderRadius: '2px', opacity: 0.8 }} />
            </div>
          ))}
        </div>
      ) : (
        <div style={{ height: '100%', display: 'flex', alignItems: 'flex-end', gap: '6%', padding: '0 4%', borderBottom: `1px solid ${theme.colors.border}`, boxSizing: 'border-box' }}>
          {[38, 62, 48, 80, 55, 70, 42, 60].map((h, i) => (
            <span key={i} style={{ flex: 1, height: `${h}%`, background: fill, borderRadius: '2px 2px 0 0' }} />
          ))}
        </div>
      )}
    </div>
  );
}

interface StatBodyProps<T> {
  state: StatState<T>;
  /** 본문 자리 높이 — 로딩 · 실패 · 빈 상태도 이 높이를 지킨다 */
  height: number;
  /** 로딩 자리 모양 */
  shape?: 'rows' | 'columns';
  isEmpty?: (data: T) => boolean;
  emptyText?: string;
  emptyHint?: string;
  children: (data: T) => ReactNode;
}

/** 카드 본문 상태 — 로딩(흐린 자리) · 실패(그 카드만 빨간 띠 + 다시 시도) · 빈 상태 · 정상 */
export function StatBody<T>({ state, height, shape, isEmpty, emptyText = '해당 기간 데이터가 없습니다', emptyHint, children }: StatBodyProps<T>) {
  if (state.loading) return <CardSkeleton height={height} shape={shape} />;
  if (state.failed || state.data === null) {
    return (
      <div style={{ minHeight: `${height}px`, display: 'flex', flexDirection: 'column' }}>
        <ErrorBanner onRetry={state.reload}>통계를 불러오지 못했습니다</ErrorBanner>
        <CardEmpty title="이 카드만 못 읽었습니다" hint="다시 시도를 누르세요. 다른 카드는 그대로 봅니다." />
      </div>
    );
  }
  if (isEmpty?.(state.data)) return <CardEmpty title={emptyText} hint={emptyHint} height={height} />;
  return <>{children(state.data)}</>;
}
