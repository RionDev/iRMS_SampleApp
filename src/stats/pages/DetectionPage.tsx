import { DiagCard } from '../components/DiagCard';
import { RankCard } from '../components/RankCard';
import { RatioCard } from '../components/RatioCard';
import { StatsLayout } from '../components/StatsLayout';
import { TagCard } from '../components/TagCard';
import { VendorDetectionCard } from '../components/VendorDetectionCard';
import { getLabel, getTrend } from '../services/statsService';

const DESCRIPTION = '고른 기간에 들어온 샘플의 진단명 · 벤더별 탐지 · 진단율 구간 · 라벨 · 태그를 봅니다.';
const GRID = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px' } as const;

export function DetectionPage() {
  return (
    <StatsLayout title="진단" description={DESCRIPTION}>
      {(view) => (
        <>
          <DiagCard view={view} />
          <div style={GRID}>
            <VendorDetectionCard view={view} />
            <RatioCard view={view} />
          </div>
          <div style={GRID}>
            <RankCard
              title="label 별"
              view={view}
              fetchList={(v) => getLabel(v, 15)}
              fetchTrend={() => getTrend('label', { limit: 20 })}
              labelWidth={160}
              show={15}
              height={384}
            />
            <TagCard view={view} />
          </div>
        </>
      )}
    </StatsLayout>
  );
}
