import type { CSSProperties, ReactNode } from 'react';
import { useStat } from '../hooks/useStat';
import type { ApiView, Distribution, Item, LocaleItem, TrendStats, View } from '../types/stats';
import { barItemLabel } from '../utils/chartOptions';
import { barSection } from '../utils/csvExport';
import { toApiView } from '../utils/view';
import { useCardCsv } from './CardCsv';
import { ChartCard } from './ChartCard';
import { RankBars, foldRows } from './RankBars';
import type { RankRow } from './RankBars';
import { StatBody } from './StatBody';
import { TrendPanel } from './TrendTable';

type ListData = Distribution<Item | LocaleItem>;

interface RankCardProps {
  title: string;
  sub?: ReactNode;
  view: View;
  fetchList: (view: ApiView) => Promise<ListData>;
  fetchTrend: () => Promise<TrendStats>;
  /** 카드 안 선택기 값 — 바뀌면 다시 부른다 */
  deps?: unknown[];
  controls?: ReactNode;
  /** CSV 파일 이름에 넣을 카드 안 선택 값 */
  csvLabel?: string | null;
  labelWidth?: number;
  /** 화면에 보일 줄 수 — 나머지는 기타에 더한다 (CSV 는 받은 값 그대로) */
  show?: number;
  /** 본문 자리 높이(로딩 · 실패 · 빈 상태) */
  height?: number;
  style?: CSSProperties;
  /** 급상승/목록 본문 대신 보여줄 내용(선행 조건 로딩·실패·빈 상태 등). 있으면 fetchTrend/fetchList 를 부르지 않는다 */
  override?: ReactNode;
}

/** 응답 항목 → 순위 줄. 큰 값이 위, 로케일은 코드로 보이고 올리면 나라 이름 */
export function toRankRows(items: (Item | LocaleItem)[]): RankRow[] {
  return [...items]
    .sort((a, b) => b.count - a.count)
    .map((it) => ({ key: it.id, label: it.name, title: barItemLabel(it), value: it.count }));
}

/** TOP-N 순위 막대 공통. 급상승 보기에서는 급상승/신규 등장 표 */
export function RankCard({ title, sub, view, fetchList, fetchTrend, deps = [], controls, csvLabel, labelWidth = 140, show = 10, height = 280, style, override }: RankCardProps) {
  return (
    <ChartCard title={title} sub={sub} controls={controls} csvLabel={csvLabel} style={style}>
      {override ??
        (view === 'rising' ? (
          <TrendPanel fetchTrend={fetchTrend} deps={deps} height={height} />
        ) : (
          <ListBody view={toApiView(view)} fetchList={fetchList} deps={deps} labelWidth={labelWidth} show={show} height={height} />
        ))}
    </ChartCard>
  );
}

interface ListBodyProps {
  view: ApiView;
  fetchList: (view: ApiView) => Promise<ListData>;
  deps: unknown[];
  labelWidth: number;
  show: number;
  height: number;
}

function ListBody({ view, fetchList, deps, labelWidth, show, height }: ListBodyProps) {
  const state = useStat(() => fetchList(view), [view, ...deps]);
  useCardCsv(state.data, (d) => barSection(d.items, d.others));
  return (
    <StatBody state={state} height={height} isEmpty={(d) => d.items.length === 0}>
      {(d) => {
        const folded = foldRows(toRankRows(d.items), d.others, show);
        return <RankBars rows={folded.rows} others={folded.others} labelWidth={labelWidth} />;
      }}
    </StatBody>
  );
}
