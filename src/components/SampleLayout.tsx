import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLayout } from '@common/components/AppLayout';
import { useFeatures } from '@common/hooks/useFeatures';
import { Feature, SAMPLE_APP } from '../features';
import { navItems } from '../navigation';
import { parseView } from '../stats/utils/view';

interface SampleLayoutProps {
  title: string;
  children: ReactNode;
}

/** 샘플 앱 공통 레이아웃 — 사이드바(검색 · 통계) + 앱 이름/버전/본문 폭 고정 */
export function SampleLayout({ title, children }: SampleLayoutProps) {
  const { can } = useFeatures(SAMPLE_APP);
  const [params] = useSearchParams();
  const items = navItems({
    canSearch: can(Feature.SEARCH),
    canStats: can(Feature.STATS),
    view: parseView(params.get('view')),
  });
  return (
    <AppLayout
      title={title}
      appName="샘플"
      sidebarItems={items}
      version={__APP_VERSION__}
      contentMaxWidth="1700px"
    >
      {children}
    </AppLayout>
  );
}
