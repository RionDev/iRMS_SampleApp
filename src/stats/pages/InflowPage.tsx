import { InflowCard } from '../components/InflowCard';
import { RankCard } from '../components/RankCard';
import { StatsLayout } from '../components/StatsLayout';
import { getLocale, getSource, getTrend } from '../services/statsService';

const DESCRIPTION = '고른 기간에 들어온 샘플 수를 Black · Gray, 수집 소스, 로케일별로 봅니다.';
const GRID = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px' } as const;

export function InflowPage() {
  return (
    <StatsLayout title="유입" description={DESCRIPTION}>
      {(view) => (
        <>
          <InflowCard view={view} />
          <div style={GRID}>
            <RankCard
              title="source 별 유입"
              view={view}
              fetchList={(v) => getSource(v, 20)}
              fetchTrend={() => getTrend('source', { limit: 20 })}
              labelWidth={130}
            />
            <RankCard
              title="locale 별 유입"
              view={view}
              fetchList={(v) => getLocale(v, 10)}
              fetchTrend={() => getTrend('locale', { limit: 20 })}
              labelWidth={40}
            />
          </div>
        </>
      )}
    </StatsLayout>
  );
}
