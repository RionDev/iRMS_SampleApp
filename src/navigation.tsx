import type { ReactNode } from 'react';
import type { SidebarItem } from '@common/components/AppLayout';
import type { View } from './stats/types/stats';

const icon = (children: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

const searchIcon = icon(
  <>
    <circle cx="11" cy="11" r="7" />
    <line x1="16" y1="16" x2="21" y2="21" />
  </>,
);
const statsIcon = icon(
  <>
    <line x1="18" y1="20" x2="18" y2="10" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="6" y1="20" x2="6" y2="14" />
  </>,
);

interface NavOptions {
  canSearch: boolean;
  canStats: boolean;
  /** 통계 보기(기간) — 통계 메뉴에 쿼리로 붙여 페이지를 옮겨도 기간이 유지된다 */
  view: View;
}

/** 샘플 앱 사이드바 — 권한 없는 메뉴는 숨긴다 (실제 차단은 BE) */
export function navItems({ canSearch, canStats, view }: NavOptions): SidebarItem[] {
  const items: SidebarItem[] = [];
  if (canSearch) items.push({ label: '샘플 검색', to: '/', icon: searchIcon });
  if (canStats) {
    const q = `?view=${view}`;
    items.push({
      label: '통계',
      icon: statsIcon,
      children: [
        { label: '유입', to: `/stats/inflow${q}` },
        { label: '파일 타입', to: `/stats/type${q}` },
        { label: '진단', to: `/stats/detection${q}` },
      ],
    });
  }
  return items;
}
