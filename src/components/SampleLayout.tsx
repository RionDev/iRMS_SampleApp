import { useEffect, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLayout } from '@common/components/AppLayout';
import type { GuideConfig } from '@common/components/GuideTour';
import { useFeatures } from '@common/hooks/useFeatures';
import { Feature, SAMPLE_APP } from '../features';
import { navItems } from '../navigation';
import { preloadStatsPages } from '../stats/pages/lazy';
import { parseView } from '../stats/utils/view';

interface SampleLayoutProps {
  title: string;
  /** 머리 띠 제목 아래 설명 한 줄 — 이 화면에서 무엇을 하는지 */
  description?: string;
  /** 화면 사용 안내 — 서비스 화면(검색 · 통계 · 데몬 관리 · 수집 제외)마다 준다 */
  guide?: GuideConfig;
  children: ReactNode;
}

/** 샘플 앱 공통 레이아웃 — 사이드바(검색 · 통계 · 데몬 관리 · 수집 제외) + 앱 이름/버전/본문 폭 고정 */
export function SampleLayout({ title, description, guide, children }: SampleLayoutProps) {
  const { can } = useFeatures(SAMPLE_APP);
  const [params] = useSearchParams();
  const canStats = can(Feature.STATS);
  useEffect(() => {
    if (canStats) preloadStatsPages();
  }, [canStats]);
  const items = navItems({
    canSearch: can(Feature.SEARCH),
    canStats,
    canDaemon: can(Feature.DAEMON_VIEW),
    canExclude: can(Feature.EXCLUDE_VIEW),
    canRegister: can(Feature.REGISTER),
    view: parseView(params.get('view')),
  });
  return (
    <AppLayout
      title={title}
      description={description}
      appName="샘플"
      sidebarItems={items}
      version={__APP_VERSION__}
      contentMaxWidth="none"
      guide={guide}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, minHeight: 0, minWidth: 0 }}>{children}</div>
    </AppLayout>
  );
}
