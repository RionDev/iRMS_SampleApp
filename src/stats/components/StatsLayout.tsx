import type { GuideConfig } from '@common/components/GuideTour';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { SampleLayout } from '../../components/SampleLayout';
import { Feature, SAMPLE_APP } from '../../features';
import { useView } from '../hooks/useView';
import type { View } from '../types/stats';
import { StatsCsvContext } from './CardCsv';
import { PageHeader } from './PageHeader';

interface StatsLayoutProps {
  title: string;
  /** 머리 띠 설명 한 줄 — 이 화면에서 무엇을 보는지 */
  description?: string;
  children: (view: View) => ReactNode;
}

/** 통계 세 화면(유입·파일 타입·진단) 공통 — 처음 연 통계 화면에서 한 번 */
const STATS_GUIDE: GuideConfig = {
  // @3: 2026-12-21 화면 개편(기간 카드 · 숫자 칸 · 순위 막대)으로 올림 — 한 번 다시 뜬다
  id: 'sample/stats@3',
  steps: [
    { target: 'sidebar', title: '통계 메뉴', body: '유입 · 파일 타입 · 진단 세 화면이 있습니다. 고른 기간은 화면을 옮겨도 그대로입니다.' },
    { target: 'stats-view', title: '기간', body: '오늘 · 일간 · 주간 · 월간 · 전체 중에 고릅니다. 급상승은 최근 주간에 많이 늘어난 항목을 보여 줍니다. 오늘은 매시, 나머지는 하루 한 번 집계하고, 마지막 집계 시각은 줄 오른쪽에 있습니다.' },
    { target: 'stats-kpi', title: '숫자 칸', body: '전체 샘플 수와 고른 기간의 등록 수, Black 비율, 미진단, 전 벤더 일치 · 미탐 수입니다.' },
    { target: 'stats-cards', title: '카드', body: '순위 막대는 이름 · 막대 · 수, 상위 밖은 맨 아래 "기타" 로 묶습니다. 차트 막대에 마우스를 올리면 값이 나옵니다. 파일 타입 화면의 file_format 카드는 포맷 줄을 누르면 오른쪽에 그 포맷의 file_category · file_spectype 이 열립니다.' },
    { target: 'stats-csv', title: 'CSV 받기', body: '카드 머리 오른쪽 CSV 를 누르면 그 카드가 받은 값(기간 · 고른 벤더 · 포맷 그대로)을 바로 CSV 파일로 받습니다.' },
  ],
};

export function StatsLayout({ title, description, children }: StatsLayoutProps) {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  const [view, setView] = useView();
  // 카드 CSV 버튼 — 통계와 CSV 내보내기 권한이 둘 다 있을 때만
  const canCsv = loaded && can(Feature.STATS) && can(Feature.EXPORT_CSV);
  const csvInfo = useMemo(() => (canCsv ? { page: title, view } : null), [canCsv, title, view]);
  return (
    <SampleLayout title={title} description={description} guide={STATS_GUIDE}>
      {/* 기능 권한(admin 앱 → 앱 상세 → 기능 권한 "샘플 통계")을 확인한 뒤에만 통계 API 를 부른다 */}
      {!loaded ? (
        <AppCenterMessage>권한 확인 중...</AppCenterMessage>
      ) : !can(Feature.STATS) ? (
        <AppCenterMessage>통계 조회 권한이 없습니다. 관리자에게 문의하세요.</AppCenterMessage>
      ) : (
        <>
          <PageHeader view={view} onViewChange={setView} />
          <StatsCsvContext.Provider value={csvInfo}>
            <div data-guide="stats-cards" style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
              {children(view)}
            </div>
          </StatsCsvContext.Provider>
        </>
      )}
    </SampleLayout>
  );
}
