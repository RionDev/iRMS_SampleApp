import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { useThemeStore } from '@common/stores/themeStore';
import type { Theme } from '@common/styles/theme';
import { useStat } from '../hooks/useStat';
import { getInflow, getInflowHeatmap, getInflowToday } from '../services/statsService';
import type { ApiView, InflowItem, View } from '../types/stats';
import { heatmapOption, stackedBarOption, vBarOption } from '../utils/chartOptions';
import { heatmapSection, inflowSection, labeledSection } from '../utils/csvExport';
import { fillMonths } from '../utils/fillMonths';
import { formatCount } from '../utils/format';
import { toApiView } from '../utils/view';
import { useCardCsv } from './CardCsv';
import { BasisBadge, ChartCard, Legend } from './ChartCard';
import { EChart } from './EChart';
import { StatBody } from './StatBody';

/** 1440×900 첫 화면에 source · locale 카드까지 들어가는 차트 높이 */
const H = 172;

/** Black 진회 · Gray 연회 — 상태가 아니라 풀 구분이라 회색 두 단계 (테마 토큰) */
export function poolColors(theme: Theme) {
  return { black: theme.colors.textSecondary, gray: theme.colors.borderStrong };
}

function poolSeries(theme: Theme, items: InflowItem[]) {
  const pc = poolColors(theme);
  return [
    { name: 'Black', values: items.map((i) => i.black), color: pc.black },
    { name: 'Gray', values: items.map((i) => i.gray), color: pc.gray },
  ];
}

const SUB: Record<ApiView, string> = {
  today: '오늘 시간별',
  day: '어제 하루 · Black · Gray',
  week: '날짜별 · 요일 × 시간대',
  month: '날짜별 · 요일 × 시간대',
  total: '달별',
};

/** 1 유입 추이 — 보기별로 시간별 / 어제 / 날짜별+요일·시간대 / 달별 */
export function InflowCard({ view, style }: { view: View; style?: CSSProperties }) {
  const { theme } = useThemeStore();
  const apiView = toApiView(view);
  const pc = poolColors(theme);
  return (
    <ChartCard
      title="유입 추이"
      sub={SUB[apiView]}
      badge={view === 'rising' ? <BasisBadge>주간 기준</BasisBadge> : undefined}
      controls={
        apiView === 'today' ? undefined : (
          <Legend
            items={[
              { name: 'Black', color: pc.black },
              { name: 'Gray', color: pc.gray },
            ]}
          />
        )
      }
      style={style}
    >
      {apiView === 'today' && <TodayBody />}
      {apiView === 'day' && <DayBody />}
      {(apiView === 'week' || apiView === 'month') && <RangeBody view={apiView} />}
      {apiView === 'total' && <TotalBody />}
    </ChartCard>
  );
}

function TodayBody() {
  const { theme } = useThemeStore();
  const state = useStat(getInflowToday, []);
  useCardCsv(state.data, (d) => labeledSection('시간', d.items.map((i) => `${i.hour}시`), d.items.map((i) => i.count)));
  const option = useMemo(
    () =>
      state.data
        ? vBarOption(theme, state.data.items.map((i) => `${i.hour}시`), state.data.items.map((i) => i.count), theme.colors.primary)
        : null,
    [state.data, theme],
  );
  return (
    <StatBody state={state} height={H + 12} shape="columns" isEmpty={(d) => d.items.every((i) => i.count === 0)}>
      {() => option && <EChart option={option} height={H} />}
    </StatBody>
  );
}

function DayBody() {
  const { theme } = useThemeStore();
  const state = useStat(() => getInflow('day'), []);
  useCardCsv(state.data, (d) => inflowSection(d.items, '날짜'));
  const option = useMemo(
    () =>
      state.data
        ? stackedBarOption(theme, state.data.items.map((i) => i.date), poolSeries(theme, state.data.items), { horizontal: true, legend: false })
        : null,
    [state.data, theme],
  );
  return (
    <StatBody state={state} height={H + 12} shape="columns" isEmpty={(d) => d.items.every((i) => i.count === 0)}>
      {(d) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '12px 4px 0' }}>
          <span style={{ padding: '0 12px', fontSize: '22px', fontWeight: 600, color: theme.colors.text, fontVariantNumeric: 'tabular-nums' }}>
            합계 {formatCount(d.items.reduce((s, i) => s + i.count, 0))}건
          </span>
          {option && <EChart option={option} height={H - 56} />}
        </div>
      )}
    </StatBody>
  );
}

function RangeBody({ view }: { view: 'week' | 'month' }) {
  const { theme } = useThemeStore();
  const inflow = useStat(() => getInflow(view), [view]);
  const heat = useStat(() => getInflowHeatmap(view), [view]);
  const inflowOption = useMemo(
    () => (inflow.data ? stackedBarOption(theme, inflow.data.items.map((i) => i.date.slice(5)), poolSeries(theme, inflow.data.items), { legend: false }) : null),
    [inflow.data, theme],
  );
  const heatOption = useMemo(() => (heat.data ? heatmapOption(theme, heat.data.cells) : null), [heat.data, theme]);
  const inflowEmpty = inflow.data ? inflow.data.items.every((i) => i.count === 0) : false;
  useCardCsv(inflow.data, (d) => inflowSection(d.items, '날짜', '일별 유입'));
  // 요일 · 시간대는 날짜별 유입이 있을 때만 그리므로 그때만 같이 받는다
  useCardCsv(inflowEmpty ? null : heat.data, (d) => heatmapSection(d.cells, '요일 · 시간대별 유입'));
  // 날짜별 막대(왼쪽)와 요일 × 시간대(오른쪽)를 한 줄에 — 카드 높이를 다른 보기와 같게
  return (
    <StatBody state={inflow} height={H + 12} shape="columns" isEmpty={(d) => d.items.every((i) => i.count === 0)}>
      {() => (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', alignItems: 'stretch' }}>
          {inflowOption && <EChart option={inflowOption} height={H} />}
          <div style={{ borderLeft: `1px solid ${theme.colors.border}`, minWidth: 0 }}>
            <StatBody state={heat} height={H + 12} shape="columns">
              {() => heatOption && <EChart option={heatOption} height={H} />}
            </StatBody>
          </div>
        </div>
      )}
    </StatBody>
  );
}

function TotalBody() {
  const { theme } = useThemeStore();
  const state = useStat(() => getInflow('total'), []);
  useCardCsv(state.data, (d) => inflowSection(fillMonths(d.items), '월'));
  const option = useMemo(() => {
    if (!state.data) return null;
    const months = fillMonths(state.data.items);
    return stackedBarOption(theme, months.map((m) => m.date), poolSeries(theme, months), { legend: false });
  }, [state.data, theme]);
  return (
    <StatBody state={state} height={H + 12} shape="columns" isEmpty={(d) => d.items.every((i) => i.count === 0)}>
      {() => option && <EChart option={option} height={H} />}
    </StatBody>
  );
}
