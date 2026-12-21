import type { CSSProperties } from 'react';
import { useStat } from '../hooks/useStat';
import { getSize } from '../services/statsService';
import type { View } from '../types/stats';
import { labeledSection } from '../utils/csvExport';
import { toApiView } from '../utils/view';
import { CsvSource } from './CardCsv';
import { BasisBadge, ChartCard } from './ChartCard';
import { RankBars } from './RankBars';
import { StatBody } from './StatBody';

/** 7 file_size 구간 — 구간 순서 그대로 순위 막대 모양. 급상승 없음 */
export function SizeCard({ view, style }: { view: View; style?: CSSProperties }) {
  const apiView = toApiView(view);
  const state = useStat(() => getSize(apiView), [apiView]);
  return (
    <ChartCard title="file_size 구간" badge={view === 'rising' ? <BasisBadge>주간 기준</BasisBadge> : undefined} style={style}>
      <CsvSource data={state.data} build={(d) => labeledSection('구간', d.items.map((i) => i.name), d.items.map((i) => i.count))} />
      <StatBody state={state} height={264} isEmpty={(d) => d.items.every((i) => i.count === 0)}>
        {(d) => <RankBars rows={d.items.map((i) => ({ key: i.id, label: i.name, value: i.count }))} labelWidth={110} />}
      </StatBody>
    </ChartCard>
  );
}
