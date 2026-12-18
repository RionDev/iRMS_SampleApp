import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useThemeStore } from '@common/stores/themeStore';
import { useStat } from '../hooks/useStat';
import type { ApiView, Distribution, Item, LocaleItem, TrendStats, View } from '../types/stats';
import { hBarOption } from '../utils/chartOptions';
import { barSection } from '../utils/csvExport';
import { formatCount } from '../utils/format';
import { toApiView } from '../utils/view';
import { useCardCsv } from './CardCsv';
import { ChartCard } from './ChartCard';
import { EChart } from './EChart';
import { StatBody } from './StatBody';
import { TrendPanel } from './TrendTable';

type ListData = Distribution<Item | LocaleItem>;

interface RankCardProps {
  title: string;
  view: View;
  fetchList: (view: ApiView) => Promise<ListData>;
  fetchTrend: () => Promise<TrendStats>;
  /** 카드 안 선택기 값 — 바뀌면 다시 부른다 */
  deps?: unknown[];
  controls?: ReactNode;
  /** CSV 파일 이름에 넣을 카드 안 선택 값 */
  csvLabel?: string | null;
  color?: string;
  labelWidth?: number;
  height?: number;
  style?: CSSProperties;
  /** 급상승/목록 본문 대신 보여줄 내용(선행 조건 로딩·실패·빈 상태 등). 있으면 fetchTrend/fetchList 를 부르지 않는다 */
  override?: ReactNode;
}

/** TOP-N 수평 막대 7종 공통. 급상승 보기에서는 급상승/신규 등장 표 */
export function RankCard({ title, view, fetchList, fetchTrend, deps = [], controls, csvLabel, color, labelWidth = 120, height = 320, style, override }: RankCardProps) {
  return (
    <ChartCard title={title} controls={controls} csvLabel={csvLabel} style={style}>
      {override ??
        (view === 'rising' ? (
          <TrendPanel fetchTrend={fetchTrend} deps={deps} height={height} />
        ) : (
          <ListBody view={toApiView(view)} fetchList={fetchList} deps={deps} color={color} labelWidth={labelWidth} height={height} />
        ))}
    </ChartCard>
  );
}

interface ListBodyProps {
  view: ApiView;
  fetchList: (view: ApiView) => Promise<ListData>;
  deps: unknown[];
  color?: string;
  labelWidth: number;
  height: number;
}

function ListBody({ view, fetchList, deps, color, labelWidth, height }: ListBodyProps) {
  const { theme } = useThemeStore();
  const state = useStat(() => fetchList(view), [view, ...deps]);
  useCardCsv(state.data, (d) => barSection(d.items, d.others));
  const option = useMemo(
    () => (state.data ? hBarOption(theme, state.data.items, color ?? theme.colors.primary, labelWidth) : null),
    [state.data, theme, color, labelWidth],
  );
  return (
    <StatBody state={state} height={height} isEmpty={(d) => d.items.length === 0}>
      {(d) => (
        <>
          {option && <EChart option={option} height={height} />}
          {d.others > 0 && (
            <div style={{ fontSize: theme.fontSize.sm, color: theme.colors.textMuted, textAlign: 'right' }}>기타 {formatCount(d.others)}건</div>
          )}
        </>
      )}
    </StatBody>
  );
}
