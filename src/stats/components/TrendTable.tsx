import { useState } from 'react';
import { Chips } from '@common/components/Chips';
import { useThemeStore } from '@common/stores/themeStore';
import { useStat } from '../hooks/useStat';
import type { TrendItem, TrendStats } from '../types/stats';
import { trendSection } from '../utils/csvExport';
import { formatCount, formatGrowth } from '../utils/format';
import { useCardCsv } from './CardCsv';
import { CardEmpty, SubTitle } from './ChartCard';
import { StatBody } from './StatBody';

/** 급상승/신규 등장 표 (목업 sample-tr) — 순위 · 이름 · 이번 주 · 지난주 · 늘어난 비율 */
export function TrendTable({ items, nameLabel = '이름', numbered = false }: { items: TrendItem[]; nameLabel?: string; numbered?: boolean }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  if (items.length === 0) return <CardEmpty title="항목이 없습니다" />;
  const cell = { height: '32px', padding: '0 10px', borderBottom: `1px solid ${c.borderSubtle}`, fontSize: theme.fontSize.sm, whiteSpace: 'nowrap' as const };
  const num = { ...cell, textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const };
  const head = { ...cell, height: '30px', color: c.textSecondary, fontWeight: 600, textAlign: 'left' as const, background: c.tableHead, borderBottom: `1px solid ${c.border}` };
  return (
    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', color: c.text }}>
      <colgroup>
        <col style={{ width: '52px' }} />
        <col />
        <col style={{ width: '80px' }} />
        <col style={{ width: '80px' }} />
        <col style={{ width: '96px' }} />
      </colgroup>
      <thead>
        <tr>
          <th style={head}>순위</th>
          <th style={head}>{nameLabel}</th>
          <th style={{ ...head, textAlign: 'right' }}>이번 주</th>
          <th style={{ ...head, textAlign: 'right' }}>지난주</th>
          <th style={{ ...head, textAlign: 'right' }}>늘어난 비율</th>
        </tr>
      </thead>
      <tbody>
        {items.map((it, i) => (
          <tr key={`${it.id}-${i}`}>
            <td style={{ ...num, textAlign: 'left', color: c.textMuted }}>{numbered ? i + 1 : it.rank}</td>
            <td style={{ ...cell, overflow: 'hidden', textOverflow: 'ellipsis' }} title={it.name}>
              {it.name}
            </td>
            <td style={num}>{formatCount(it.cur_count)}</td>
            <td style={{ ...num, color: c.textMuted }}>{formatCount(it.prev_count)}</td>
            <td style={{ ...num, color: c.textSecondary }}>{formatGrowth(it.growth_pct)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface TrendPanelProps {
  fetchTrend: () => Promise<TrendStats>;
  deps: unknown[];
  height: number;
  /** 한 카드에 여러 패널이 있을 때 작은 제목 */
  title?: string;
}

type Tab = 'rising' | 'new';

/** 급상승 보기 본문 — [급상승 | 신규 등장] 칩 + 표 (미집계면 안내) */
export function TrendPanel({ fetchTrend, deps, height, title }: TrendPanelProps) {
  const state = useStat(fetchTrend, deps);
  const [tab, setTab] = useState<Tab>('rising');
  useCardCsv(state.data?.computed_date != null ? state.data : null, (d) =>
    trendSection(tab === 'rising' ? d.rising : d.new, tab, title),
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {title && <SubTitle>{title}</SubTitle>}
      <StatBody state={state} height={height} isEmpty={(d) => d.computed_date === null} emptyText="급상승은 일일 집계 후 표시됩니다">
        {(d) => (
          <>
            <div style={{ padding: '10px 16px 8px' }}>
              <Chips<Tab>
                size="sm"
                options={[
                  { value: 'rising', label: '급상승', count: d.rising.length },
                  { value: 'new', label: '신규 등장', count: d.new.length },
                ]}
                value={tab}
                onChange={setTab}
                ariaLabel="급상승 구분"
              />
            </div>
            <div style={{ maxHeight: `${height}px`, overflowY: 'auto', padding: '0 16px 12px' }}>
              <TrendTable items={tab === 'rising' ? d.rising : d.new} />
            </div>
          </>
        )}
      </StatBody>
    </div>
  );
}
