import { FormatDrillCard } from '../components/FormatDrillCard';
import { PeCard } from '../components/PeCard';
import { RankCard } from '../components/RankCard';
import { SizeCard } from '../components/SizeCard';
import { StatsLayout } from '../components/StatsLayout';
import { getCompiler, getLibrary, getTrend } from '../services/statsService';

const DESCRIPTION = '고른 기간에 들어온 샘플을 파일 포맷 · PE 세부 · 컴파일러 · 라이브러리 · 크기별로 봅니다.';
const GRID = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px' } as const;

export function TypePage() {
  return (
    <StatsLayout title="파일 타입" description={DESCRIPTION}>
      {(view) => (
        <>
          <FormatDrillCard view={view} />
          <PeCard view={view} />
          <div style={GRID}>
            <RankCard
              title="file_compiler 별"
              view={view}
              fetchList={(v) => getCompiler(v, 10)}
              fetchTrend={() => getTrend('compiler', { limit: 20 })}
              labelWidth={120}
            />
            <RankCard
              title="file_library 별"
              view={view}
              fetchList={(v) => getLibrary(v, 10)}
              fetchTrend={() => getTrend('library', { limit: 20 })}
              labelWidth={120}
            />
            <SizeCard view={view} />
          </div>
        </>
      )}
    </StatsLayout>
  );
}
