import type { ReactNode } from 'react';
import { useThemeStore } from '@common/stores/themeStore';

/** 숫자 칸 한 개 — 흐린 이름 · 검정 큰 숫자 (색 없음, 앱 NumberTiles 와 같은 모양). 처음 읽는 동안은 흐린 자리 */
export function KpiCard({ label, value, loading = false }: { label: string; value: ReactNode; loading?: boolean }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div style={{ padding: '12px 16px', background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radius.lg, minWidth: 0 }}>
      <div style={{ fontSize: theme.fontSize.sm, color: c.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div>
      <div style={{ height: '29px', display: 'flex', alignItems: 'center' }}>
        {loading ? (
          <span role="status" aria-label={`${label} 불러오는 중`} style={{ display: 'block', width: '56%', height: '16px', borderRadius: '3px', background: c.surfaceMuted }} />
        ) : (
          <span style={{ fontSize: '22px', fontWeight: 600, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums', color: c.text }}>{value}</span>
        )}
      </div>
    </div>
  );
}

/** 숫자 칸 줄 — 같은 폭 */
export function KpiRow({ children, columns }: { children: ReactNode; columns: number }) {
  return (
    <div data-guide="stats-kpi" style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: '12px', flex: 'none' }}>
      {children}
    </div>
  );
}
