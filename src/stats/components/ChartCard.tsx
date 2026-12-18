import { useContext } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useThemeStore } from '@common/stores/themeStore';
import { CardCsvProvider, CsvButton, StatsCsvContext, useCardCsvRegistry } from './CardCsv';

interface ChartCardProps {
  title: string;
  /** 제목 옆 작은 배지 (예: BasisBadge) */
  badge?: ReactNode;
  /** 우측 컨트롤 (기간 버튼, 벤더 셀렉트 등) */
  controls?: ReactNode;
  /** CSV 파일 이름에 넣을 카드 안 선택 값 (예: 벤더 · 포맷 이름) */
  csvLabel?: string | null;
  children: ReactNode;
  style?: CSSProperties;
}

/**
 * 통계 차트 · 표 카드. StatsLayout 이 CSV 권한을 주면 머리 맨 오른쪽에 "CSV" 버튼을 붙이고,
 * 본문이 useCardCsv 로 올린 값을 받는다(KPI 는 KpiCard 라 없음).
 */
export function ChartCard({ title, badge, controls, csvLabel, children, style }: ChartCardProps) {
  const { theme } = useThemeStore();
  const csvInfo = useContext(StatsCsvContext);
  const csv = useCardCsvRegistry();
  return (
    <div
      style={{
        backgroundColor: theme.colors.surface,
        border: `1px solid ${theme.colors.border}`,
        borderRadius: theme.radius.md,
        boxShadow: theme.shadow.card,
        padding: '16px 20px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        ...style,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          marginBottom: '8px',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span style={{ fontSize: theme.fontSize.base, fontWeight: 700, color: theme.colors.text }}>{title}</span>
          {badge}
        </span>
        {csvInfo ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {controls}
            <CsvButton info={csvInfo} card={title} extra={csvLabel} ready={csv.ready} collect={csv.collect} />
          </span>
        ) : (
          controls
        )}
      </div>
      {csvInfo ? <CardCsvProvider registry={csv.registry}>{children}</CardCsvProvider> : children}
    </div>
  );
}

/** 차트 로딩/실패 표시 — 차트와 같은 높이를 유지한다 */
export function ChartState({ height, children }: { height: number; children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div
      style={{
        height: `${height}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: theme.colors.textMuted,
        fontSize: theme.fontSize.base,
      }}
    >
      {children}
    </div>
  );
}

/** 제목 옆 작은 배지 — 예: 급상승 없는 카드의 "주간 기준" */
export function BasisBadge({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <span
      style={{
        fontSize: theme.fontSize.xs,
        color: theme.colors.textMuted,
        backgroundColor: theme.colors.surfaceMuted,
        borderRadius: theme.radius.sm,
        padding: '2px 6px',
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}
