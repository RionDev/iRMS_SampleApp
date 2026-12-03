import type { GuideConfig } from '@common/components/GuideTour';
import type { ReactNode } from 'react';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { SampleLayout } from '../../components/SampleLayout';
import { Feature, SAMPLE_APP } from '../../features';
import { useView } from '../hooks/useView';
import type { View } from '../types/stats';
import { PageHeader } from './PageHeader';

interface StatsLayoutProps {
  title: string;
  children: (view: View) => ReactNode;
}

/** 통계 세 화면(유입·파일 타입·진단) 공통 — 처음 연 통계 화면에서 한 번 */
const STATS_GUIDE: GuideConfig = {
  id: 'sample/stats',
  steps: [
    { target: 'sidebar', title: '통계 메뉴', body: '유입 · 파일 타입 · 진단 세 화면이 있습니다. 고른 기간은 화면을 옮겨도 그대로입니다.' },
    { target: 'stats-view', title: '기간', body: '오늘 · 일간 · 주간 · 월간 · 전체 중에 고릅니다. 급상승은 최근 주간에 많이 늘어난 항목을 보여 줍니다. 오늘은 매시, 나머지는 하루 한 번 집계합니다.' },
    { target: 'stats-kpi', title: '요약', body: '고른 기간의 등록 수, Black 비율, 미진단, 전 벤더 일치·미탐 수입니다.' },
    { target: 'stats-cards', title: '차트', body: '막대·조각에 마우스를 올리면 값이 나옵니다. 유입 화면의 file_format 차트는 포맷을 누르면 그 포맷의 분류 · 세부 타입으로 들어갑니다.' },
  ],
};

export function StatsLayout({ title, children }: StatsLayoutProps) {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  const [view, setView] = useView();
  return (
    <SampleLayout title={title} guide={STATS_GUIDE}>
      {/* 기능 권한(admin 앱 → 앱 상세 → 기능 권한 "샘플 통계")을 확인한 뒤에만 통계 API 를 부른다 */}
      {!loaded ? (
        <AppCenterMessage>권한 확인 중...</AppCenterMessage>
      ) : !can(Feature.STATS) ? (
        <AppCenterMessage>통계 조회 권한이 없습니다. 관리자에게 문의하세요.</AppCenterMessage>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <PageHeader view={view} onViewChange={setView} />
          <div data-guide="stats-cards">{children(view)}</div>
        </div>
      )}
    </SampleLayout>
  );
}
