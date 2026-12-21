import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { SearchSelect } from '@common/components/SearchSelect';
import { useThemeStore } from '@common/stores/themeStore';
import { useStat } from '../hooks/useStat';
import { getFormat, getFormatCategory, getFormatSpectype, getTrend } from '../services/statsService';
import type { ApiView, View } from '../types/stats';
import { barSection } from '../utils/csvExport';
import { toApiView } from '../utils/view';
import { useCardCsv } from './CardCsv';
import { CardEmpty, ChartCard, SubTitle } from './ChartCard';
import { RankBars, foldRows } from './RankBars';
import { toRankRows } from './RankCard';
import { StatBody } from './StatBody';
import { TrendPanel, TrendTable } from './TrendTable';

/** 카드 본문 높이 — 두 칸이 같은 높이로 서고, 넘치면 칸 안에서 내린다 (목업 file_format 카드 368px) */
const BODY = 324;
const HALF = 130;
const LIMIT = 20;
const HINT = '포맷을 왼쪽에서 누르거나 오른쪽 위에서 고르면 그 포맷의 file_category · file_spectype 이 열립니다.';

/** 4 file_format 별 유입 — 왼쪽 포맷 막대, 오른쪽은 고르기 전 급상승 표 · 고른 뒤 그 포맷의 file_category · file_spectype */
export function FormatDrillCard({ view, style }: { view: View; style?: CSSProperties }) {
  const { theme } = useThemeStore();
  const [selected, setSelected] = useState<number | null>(null);
  const formats = useStat(() => getFormat('total', 100), []);
  const rising = view === 'rising';
  const nameOf = (id: number) => formats.data?.items.find((f) => f.id === id)?.name ?? String(id);

  const controls = (
    <SearchSelect
      aria-label="포맷"
      value={selected ?? ''}
      onChange={(e) => setSelected(e.target.value === '' ? null : Number(e.target.value))}
      style={{ minWidth: '150px', height: '28px' }}
    >
      <option value="">전체 포맷</option>
      {(formats.data?.items ?? []).map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </SearchSelect>
  );

  const col = (children: ReactNode) => (
    <div style={{ background: theme.colors.surface, minWidth: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>{children}</div>
  );

  return (
    <ChartCard title="file_format 별 유입" controls={controls} csvLabel={selected == null ? null : nameOf(selected)} style={style}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1px', background: theme.colors.border, height: `${BODY}px` }}>
        {col(
          rising ? (
            <TrendPanel fetchTrend={() => getTrend('format', { limit: LIMIT })} deps={[]} height={BODY - 60} />
          ) : (
            <FormatList view={toApiView(view)} selected={selected} onSelect={setSelected} />
          ),
        )}
        {col(
          selected == null ? (
            rising ? (
              <CardEmpty title="포맷을 고르면 그 포맷의 급상승이 열립니다" hint="오른쪽 위에서 포맷을 고르세요." height={BODY} />
            ) : (
              <RisingPreview />
            )
          ) : rising ? (
            <>
              <TrendPanel fetchTrend={() => getTrend('category', { format: selected, limit: LIMIT })} deps={[selected]} height={HALF} title={`${nameOf(selected)} — file_category`} />
              <TrendPanel fetchTrend={() => getTrend('spectype', { format: selected, limit: LIMIT })} deps={[selected]} height={HALF} title={`${nameOf(selected)} — file_spectype`} />
            </>
          ) : (
            <FormatDetail formatId={selected} name={nameOf(selected)} view={toApiView(view)} />
          ),
        )}
      </div>
    </ChartCard>
  );
}

function FormatList({ view, selected, onSelect }: { view: ApiView; selected: number | null; onSelect: (id: number) => void }) {
  const state = useStat(() => getFormat(view, 8), [view]);
  useCardCsv(state.data, (d) => barSection(d.items, d.others, 'file_format'));
  return (
    <StatBody state={state} height={BODY} isEmpty={(d) => d.items.length === 0}>
      {(d) => <RankBars rows={toRankRows(d.items)} others={d.others} labelWidth={110} selectedKey={selected} onSelect={(k) => onSelect(Number(k))} />}
    </StatBody>
  );
}

/** 포맷을 고르기 전 오른쪽 — 이번 주 file_format 급상승 · 새로 나타남 상위 5 + 안내 (CSV 에는 넣지 않는다) */
function RisingPreview() {
  const { theme } = useThemeStore();
  const state = useStat(() => getTrend('format', { limit: LIMIT }), []);
  const d = state.data;
  const items = d ? [...d.rising, ...d.new].slice(0, 5) : [];
  const win = d?.window ? `${d.window.cur.from} ~ ${d.window.cur.to.slice(5)}, 지난주와 견줌` : '';
  return (
    <>
      <SubTitle>
        급상승 · 새로 나타남 {win && <span style={{ fontWeight: 400, color: theme.colors.textMuted }}>— {win}</span>}
      </SubTitle>
      {state.loading ? null : d && d.computed_date != null && items.length > 0 ? (
        <div style={{ padding: '8px 16px 0' }}>
          <TrendTable items={items} nameLabel="file_format" numbered />
        </div>
      ) : (
        <div style={{ padding: '8px 16px 0', fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>
          {d && d.computed_date == null ? '급상승은 일일 집계 후 표시됩니다.' : '이번 주에 크게 는 포맷이 없습니다.'}
        </div>
      )}
      <div style={{ padding: '12px 16px', fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>{HINT}</div>
    </>
  );
}

function FormatDetail({ formatId, name, view }: { formatId: number; name: string; view: ApiView }) {
  const category = useStat(() => getFormatCategory(formatId, view), [formatId, view]);
  const spectype = useStat(() => getFormatSpectype(formatId, view, 10), [formatId, view]);
  useCardCsv(category.data, (d) => barSection(d.items, d.others, 'file_category'));
  useCardCsv(spectype.data, (d) => barSection(d.items, d.others, 'file_spectype'));
  return (
    <>
      <SubTitle>{name} — file_category</SubTitle>
      <StatBody state={category} height={HALF} isEmpty={(d) => d.items.length === 0}>
        {(d) => {
          const f = foldRows(toRankRows(d.items), d.others, 5);
          return <RankBars rows={f.rows} others={f.others} labelWidth={96} />;
        }}
      </StatBody>
      <SubTitle>{name} — file_spectype</SubTitle>
      <StatBody state={spectype} height={HALF} isEmpty={(d) => d.items.length === 0}>
        {(d) => {
          const f = foldRows(toRankRows(d.items), d.others, 5);
          return <RankBars rows={f.rows} others={f.others} labelWidth={96} />;
        }}
      </StatBody>
    </>
  );
}
