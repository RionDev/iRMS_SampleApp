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

export function StatsLayout({ title, children }: StatsLayoutProps) {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  const [view, setView] = useView();
  return (
    <SampleLayout title={title}>
      {/* 기능 권한(admin 앱 → 앱 상세 → 기능 권한 "샘플 통계")을 확인한 뒤에만 통계 API 를 부른다 */}
      {!loaded ? (
        <AppCenterMessage>권한 확인 중...</AppCenterMessage>
      ) : !can(Feature.STATS) ? (
        <AppCenterMessage>통계 조회 권한이 없습니다. 관리자에게 문의하세요.</AppCenterMessage>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <PageHeader view={view} onViewChange={setView} />
          {children(view)}
        </div>
      )}
    </SampleLayout>
  );
}
