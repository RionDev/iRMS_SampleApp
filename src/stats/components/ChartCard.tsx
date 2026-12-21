import { useContext } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Chip } from '@common/components/StatusBadge';
import { useThemeStore } from '@common/stores/themeStore';
import { CardCsvProvider, CsvButton, StatsCsvContext, useCardCsvRegistry } from './CardCsv';

interface ChartCardProps {
  title: string;
  /** 제목 옆 흐린 설명 */
  sub?: ReactNode;
  /** 제목 옆 작은 꼬리표 (예: 급상승 보기의 "주간 기준") */
  badge?: ReactNode;
  /** 머리 오른쪽, CSV 앞 (범례 · 벤더 · 포맷 고르기 등) */
  controls?: ReactNode;
  /** CSV 파일 이름에 넣을 카드 안 선택 값 (예: 벤더 · 포맷 이름) */
  csvLabel?: string | null;
  children: ReactNode;
  style?: CSSProperties;
}

/**
 * 통계 카드 — 머리 44px(제목 · 흐린 설명 · 조작 · CSV) / 본문 (목업 K.card + K.ch).
 * StatsLayout 이 CSV 권한을 주면 머리 맨 오른쪽에 흐린 "CSV" 단추를 붙이고, 본문이 useCardCsv 로 올린 값을 받는다.
 */
export function ChartCard({ title, sub, badge, controls, csvLabel, children, style }: ChartCardProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const csvInfo = useContext(StatsCsvContext);
  const csv = useCardCsvRegistry();
  return (
    <section
      style={{
        backgroundColor: c.surface,
        border: `1px solid ${c.border}`,
        borderRadius: theme.radius.lg,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        overflow: 'hidden',
        ...style,
      }}
    >
      <header
        style={{
          flex: '0 0 44px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '0 12px 0 16px',
          borderBottom: `1px solid ${c.border}`,
          whiteSpace: 'nowrap',
          minWidth: 0,
          boxSizing: 'border-box',
        }}
      >
        <h3 style={{ margin: 0, fontSize: theme.fontSize.lg, fontWeight: 600, color: c.text }}>{title}</h3>
        {sub && <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{sub}</span>}
        {badge}
        <span style={{ flex: 1 }} />
        {controls}
        {csvInfo && <CsvButton info={csvInfo} card={title} extra={csvLabel} ready={csv.ready} collect={csv.collect} />}
      </header>
      <div style={{ flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {csvInfo ? <CardCsvProvider registry={csv.registry}>{children}</CardCsvProvider> : children}
      </div>
    </section>
  );
}

/** 제목 옆 회색 꼬리표 — 급상승 보기에서 급상승이 없는 카드의 "주간 기준" */
export function BasisBadge({ children }: { children: ReactNode }) {
  return <Chip>{children}</Chip>;
}

/** 카드 머리 범례 — 색 상자 + 이름 (목업 .lgd) */
export function Legend({ items }: { items: { name: string; color: string }[] }) {
  const { theme } = useThemeStore();
  return (
    <span style={{ display: 'inline-flex', gap: '12px', fontSize: theme.fontSize.sm, color: theme.colors.textSecondary }}>
      {items.map((i) => (
        <span key={i.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span aria-hidden style={{ width: '10px', height: '10px', borderRadius: '2px', background: i.color, display: 'inline-block' }} />
          {i.name}
        </span>
      ))}
    </span>
  );
}

/** 카드 본문 안내 — 한 줄 + 흐린 안내 (목업 K.empty). 자리 높이를 지킨다 */
export function CardEmpty({ title, hint, height }: { title: ReactNode; hint?: ReactNode; height?: number }) {
  const { theme } = useThemeStore();
  return (
    <div
      style={{
        flex: 1,
        minHeight: height ? `${height}px` : '96px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: '16px 24px',
        boxSizing: 'border-box',
        textAlign: 'center',
        fontSize: theme.fontSize.base,
        color: theme.colors.textSecondary,
      }}
    >
      {title}
      {hint && <span style={{ fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>{hint}</span>}
    </div>
  );
}

/** 카드 안 작은 제목 (예: "PE32 — file_category") */
export function SubTitle({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ padding: '10px 16px 0', fontSize: theme.fontSize.sm, fontWeight: 600, color: theme.colors.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {children}
    </div>
  );
}
