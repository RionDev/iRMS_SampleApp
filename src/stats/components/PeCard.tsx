import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { SearchSelect } from '@common/components/SearchSelect';
import { useThemeStore } from '@common/stores/themeStore';
import { useStat } from '../hooks/useStat';
import { getPe, getTrend } from '../services/statsService';
import type { View } from '../types/stats';
import { barSection } from '../utils/csvExport';
import { toApiView } from '../utils/view';
import { useCardCsv } from './CardCsv';
import { CardEmpty, ChartCard, SubTitle } from './ChartCard';
import { RankBars } from './RankBars';
import { toRankRows } from './RankCard';
import { StatBody } from './StatBody';
import { TrendPanel } from './TrendTable';

const H = 264;
const LIMIT = 20;

/** photon seed lookup_sample_type_format · stats_service PE_FORMAT_IDS 와 같다 */
export const PE_FORMATS = [
  { id: 1, name: 'PE32' },
  { id: 2, name: 'PE64' },
  { id: 3, name: 'PE32_AutoHotKey' },
  { id: 4, name: 'PE64_AutoHotKey' },
  { id: 5, name: 'PE32_AutoIt' },
  { id: 6, name: 'PE64_AutoIt' },
];

const PANELS = [
  { key: 'category', title: 'file_category' },
  { key: 'spectype', title: 'file_spectype' },
  { key: 'overlay', title: 'file_overlay' },
] as const;

/** 세 칸 나누기 — 칸 사이 1px 선 */
function ThreeCols({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', background: theme.colors.border, gap: '1px' }}>{children}</div>
  );
}

function Col({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  return <div style={{ background: theme.colors.surface, display: 'flex', flexDirection: 'column', minWidth: 0 }}>{children}</div>;
}

/** 5 PE 세부 — 목록은 PE 6종 합산, 급상승은 포맷별 */
export function PeCard({ view, style }: { view: View; style?: CSSProperties }) {
  const rising = view === 'rising';
  const [format, setFormat] = useState(PE_FORMATS[0].id);
  const controls = rising ? (
    <SearchSelect aria-label="PE 포맷" value={format} onChange={(e) => setFormat(Number(e.target.value))} style={{ minWidth: '150px', height: '28px' }}>
      {PE_FORMATS.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </SearchSelect>
  ) : undefined;

  return (
    <ChartCard
      title="PE 세부"
      sub="file_category · file_spectype · file_overlay"
      controls={controls}
      csvLabel={rising ? PE_FORMATS.find((f) => f.id === format)?.name : null}
      style={style}
    >
      {rising ? (
        <ThreeCols>
          {PANELS.map((p) => (
            <Col key={p.key}>
              <TrendPanel title={p.title} fetchTrend={() => getTrend(p.key, { format, limit: LIMIT })} deps={[format]} height={H} />
            </Col>
          ))}
        </ThreeCols>
      ) : (
        <PeLists view={view} />
      )}
    </ChartCard>
  );
}

function PeLists({ view }: { view: View }) {
  const apiView = toApiView(view);
  const state = useStat(() => getPe(apiView, 10), [apiView]);
  useCardCsv(state.data, (d) => PANELS.map((p) => barSection(d[p.key], 0, p.title)));
  return (
    <StatBody state={state} height={H}>
      {(d) => (
        <ThreeCols>
          {PANELS.map((p) => (
            <Col key={p.key}>
              <SubTitle>{p.title}</SubTitle>
              {d[p.key].length === 0 ? <CardEmpty title="해당 기간 데이터가 없습니다" /> : <RankBars rows={toRankRows(d[p.key])} labelWidth={100} />}
            </Col>
          ))}
        </ThreeCols>
      )}
    </StatBody>
  );
}
