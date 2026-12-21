import type { CSSProperties } from 'react';
import { useThemeStore } from '@common/stores/themeStore';
import { useStat } from '../hooks/useStat';
import { getVendorDetection } from '../services/statsService';
import type { VendorDetectionItem, View } from '../types/stats';
import { formatCount } from '../utils/format';
import { toApiView } from '../utils/view';
import { CsvSource } from './CardCsv';
import { BasisBadge, ChartCard, Legend } from './ChartCard';
import { StatBody } from './StatBody';

const H = 200;

/** 9 vendor 별 탐지율 — 벤더마다 탐지 · 미탐을 한 막대로 + 유일 탐지 수. 급상승 없음 */
export function VendorDetectionCard({ view, style }: { view: View; style?: CSSProperties }) {
  const { theme } = useThemeStore();
  const apiView = toApiView(view);
  const state = useStat(() => getVendorDetection(apiView), [apiView]);
  return (
    <ChartCard
      title="vendor 별 탐지율"
      badge={view === 'rising' ? <BasisBadge>주간 기준</BasisBadge> : undefined}
      controls={
        <Legend
          items={[
            { name: '탐지', color: theme.colors.primary },
            { name: '미탐', color: theme.colors.borderStrong },
          ]}
        />
      }
      style={style}
    >
      <CsvSource data={state.data} build={(d) => ({
    columns: ['벤더', '탐지', '미탐', '유일'],
    rows: d.items.map((i) => [i.name, i.detected, i.missed, i.sole]),
  })} />
      <StatBody state={state} height={H} isEmpty={(d) => d.items.length === 0}>
        {(d) => <VendorBars items={d.items} />}
      </StatBody>
    </ChartCard>
  );
}

function VendorBars({ items }: { items: VendorDetectionItem[] }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const max = Math.max(1, ...items.map((i) => i.detected + i.missed));
  return (
    <div style={{ padding: '16px 16px 14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {items.map((i) => {
        const all = i.detected + i.missed;
        const rate = all > 0 ? `${((i.detected / all) * 100).toFixed(1)}%` : '—';
        return (
          <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr) 156px', alignItems: 'center', gap: '10px', fontSize: theme.fontSize.sm }}>
            <span title={i.name} style={{ color: c.textSecondary, textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {i.name}
            </span>
            <span
              title={`탐지 ${formatCount(i.detected)} · 미탐 ${formatCount(i.missed)} · 탐지율 ${rate}`}
              style={{ display: 'flex', height: '12px', background: c.borderSubtle, borderRadius: '2px', overflow: 'hidden' }}
            >
              <span style={{ width: `${(i.detected / max) * 100}%`, background: c.primary }} />
              <span style={{ width: `${(i.missed / max) * 100}%`, background: c.borderStrong }} />
            </span>
            <span style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: c.text }}>
              {formatCount(i.detected)} <span style={{ color: c.textMuted }}>· 유일 {formatCount(i.sole)}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
