import type { ReactNode } from 'react';
import type { SidebarItem } from '@common/components/AppLayout';
import { EXCLUDE_MENU } from './excludeTables';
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

const daemonIcon = icon(
  <>
    <line x1="4" y1="21" x2="4" y2="14" />
    <line x1="4" y1="10" x2="4" y2="3" />
    <line x1="12" y1="21" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12" y2="3" />
    <line x1="20" y1="21" x2="20" y2="16" />
    <line x1="20" y1="12" x2="20" y2="3" />
    <line x1="1" y1="14" x2="7" y2="14" />
    <line x1="9" y1="8" x2="15" y2="8" />
    <line x1="17" y1="16" x2="23" y2="16" />
  </>,
);
const excludeIcon = icon(
  <>
    <circle cx="12" cy="12" r="10" />
    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
  </>,
);
const photonIcon = icon(
  <>
    <circle cx="12" cy="12" r="1.5" />
    <ellipse cx="12" cy="12" rx="10" ry="4" />
    <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
    <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
  </>,
);
const tachyonIcon = icon(<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />);
const inflowIcon = icon(
  <>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </>,
);
const typeIcon = icon(
  <>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
  </>,
);
const hashIcon = icon(
  <>
    <line x1="4" y1="9" x2="20" y2="9" />
    <line x1="4" y1="15" x2="20" y2="15" />
    <line x1="10" y1="3" x2="8" y2="21" />
    <line x1="16" y1="3" x2="14" y2="21" />
  </>,
);
const tagIcon = icon(
  <>
    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
    <line x1="7.5" y1="7.5" x2="7.51" y2="7.5" />
  </>,
);
const registerIcon = icon(
  <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </>,
);

/** 샘플 검색 하위 메뉴 — 화면 제목도 이 이름 */
export const SEARCH_PAGES = [
  { path: '/', label: 'Photon', icon: photonIcon },
  { path: '/tachyon', label: 'Tachyon', icon: tachyonIcon },
] as const;

interface NavOptions {
  canSearch: boolean;
  canStats: boolean;
  canDaemon: boolean;
  canExclude: boolean;
  /** 샘플 등록 메뉴 (register) */
  canRegister?: boolean;
  /** 통계 보기(기간) — 통계 메뉴에 쿼리로 붙여 페이지를 옮겨도 기간이 유지된다 */
  view: View;
}

/** 샘플 앱 사이드바 — 권한 없는 메뉴는 숨긴다 (실제 차단은 BE) */
export function navItems({ canSearch, canStats, canDaemon, canExclude, canRegister = false, view }: NavOptions): SidebarItem[] {
  const items: SidebarItem[] = [];
  if (canSearch) {
    // 샘플 검색 묶음 — Photon(지금 검색 화면, 주소 / 그대로 — 패턴 앱 링크 · 즐겨찾기) · Tachyon(/tachyon). 패턴 앱 "패턴 검색" 과 같은 모양
    items.push({
      label: '샘플 검색',
      icon: searchIcon,
      children: SEARCH_PAGES.map((p) => ({ label: p.label, to: p.path, icon: p.icon })),
    });
  }
  if (canRegister) items.push({ label: '샘플 등록', to: '/register', icon: registerIcon });
  if (canStats) {
    const q = `?view=${view}`;
    items.push({
      label: '통계',
      icon: statsIcon,
      children: [
        { label: '유입', to: `/stats/inflow${q}`, icon: inflowIcon },
        { label: '파일 타입', to: `/stats/type${q}`, icon: typeIcon },
        { label: '진단', to: `/stats/detection${q}`, icon: statsIcon },
      ],
    });
  }
  if (canDaemon) items.push({ label: '데몬 정책', to: '/daemons', icon: daemonIcon });
  if (canExclude) {
    items.push({
      label: '수집 제외',
      icon: excludeIcon,
      children: EXCLUDE_MENU.map((t, i) => ({ label: t.label, to: `/exclude/${t.name}`, icon: i === 0 ? hashIcon : tagIcon })),
    });
  }
  return items;
}

/** 첫 진입 — 볼 수 있는 첫 메뉴 경로 (없으면 null) */
export function firstMenuPath(items: SidebarItem[]): string | null {
  const first = items[0];
  if (!first) return null;
  return 'children' in first ? (first.children[0]?.to ?? null) : first.to;
}
