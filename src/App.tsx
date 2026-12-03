import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { LoginPage } from '@common/pages/LoginPage';
import { SignupPage } from '@common/pages/SignupPage';
import { useAuthStore } from '@common/stores/authStore';
import { SearchPage } from './pages/SearchPage';

// 통계 화면은 echarts 가 커서 들어갈 때만 불러온다
const InflowPage = lazy(() => import('./stats/pages/InflowPage').then((m) => ({ default: m.InflowPage })));
const TypePage = lazy(() => import('./stats/pages/TypePage').then((m) => ({ default: m.TypePage })));
const DetectionPage = lazy(() => import('./stats/pages/DetectionPage').then((m) => ({ default: m.DetectionPage })));

function RequireAuth({ children }: { children: React.ReactElement }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    window.location.href =
      '/sample/login?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
    return null;
  }
  return children;
}

function StatsGuard({ children }: { children: React.ReactElement }) {
  return (
    <RequireAuth>
      <Suspense fallback={<AppCenterMessage>통계 화면을 불러오는 중...</AppCenterMessage>}>{children}</Suspense>
    </RequireAuth>
  );
}

/** /stats → /stats/inflow (쿼리 유지) */
function ToInflow() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/stats/inflow', search }} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage signupUrl="/sample/signup" defaultRedirect="/sample/" />} />
      <Route path="/signup" element={<SignupPage loginUrl="/sample/login" />} />
      <Route path="/" element={<RequireAuth><SearchPage /></RequireAuth>} />
      {/* 샘플 상세는 라우트 없이 검색 화면의 오버레이 드로어로 처리 (admin 패턴) */}
      {/* 멀티 검색은 검색바에 해시 목록을 붙여넣으면 메인 화면에서 처리 (구 /multi 경로 흡수) */}
      <Route path="/multi" element={<Navigate to="/" replace />} />
      {/* 통계 — 구 통계 앱(/statistics)을 흡수. 게이트웨이가 /statistics/* 를 여기로 넘긴다 */}
      <Route path="/stats" element={<ToInflow />} />
      <Route path="/stats/inflow" element={<StatsGuard><InflowPage /></StatsGuard>} />
      <Route path="/stats/type" element={<StatsGuard><TypePage /></StatsGuard>} />
      <Route path="/stats/detection" element={<StatsGuard><DetectionPage /></StatsGuard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
