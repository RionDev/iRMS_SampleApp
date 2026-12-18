import { Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { LoginPage } from '@common/pages/LoginPage';
import { SignupPage } from '@common/pages/SignupPage';
import { useAuthStore } from '@common/stores/authStore';
import { SampleLayout } from './components/SampleLayout';
import { DaemonsPage } from './pages/DaemonsPage';
import { ExcludePage } from './pages/ExcludePage';
import { RegisterPage } from './pages/RegisterPage';
import { SearchPage } from './pages/SearchPage';
import { TachyonPage } from './pages/TachyonPage';
import { DetectionPage, InflowPage, TypePage } from './stats/pages/lazy';

function RequireAuth({ children }: { children: React.ReactElement }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    window.location.href =
      '/sample/login?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
    return null;
  }
  return children;
}

/** 통계 화면을 받는 동안에도 사이드바·헤더를 그대로 둔다 (빈 화면이 깜빡이지 않게) */
function StatsGuard({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <RequireAuth>
      <Suspense
        fallback={
          <SampleLayout title={title}>
            <AppCenterMessage>통계 화면을 불러오는 중...</AppCenterMessage>
          </SampleLayout>
        }
      >
        {children}
      </Suspense>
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
      {/* Tachyon 샘플 검색 — 사이드바 "샘플 검색" 아래 Photon(/) · Tachyon */}
      <Route path="/tachyon" element={<RequireAuth><TachyonPage /></RequireAuth>} />
      <Route path="/multi" element={<Navigate to="/" replace />} />
      {/* 통계 — 구 통계 앱(/statistics)을 흡수 */}
      <Route path="/stats" element={<ToInflow />} />
      <Route path="/stats/inflow" element={<StatsGuard title="유입"><InflowPage /></StatsGuard>} />
      <Route path="/stats/type" element={<StatsGuard title="파일 타입"><TypePage /></StatsGuard>} />
      <Route path="/stats/detection" element={<StatsGuard title="진단"><DetectionPage /></StatsGuard>} />
      {/* 데몬 관리(250 데몬 정책) · 수집 제외 — 2026-12-15 패턴 앱 · 위협정보 앱에서 옮김 */}
      <Route path="/daemons" element={<RequireAuth><DaemonsPage /></RequireAuth>} />
      <Route path="/exclude/:table" element={<RequireAuth><ExcludePage /></RequireAuth>} />
      <Route path="/exclude" element={<Navigate to="/exclude/policy_sample_exclude_hash" replace />} />
      {/* 샘플 등록 — 2026-12-18 목업 sample-round2 ③ (API 는 pattern-service) */}
      <Route path="/register" element={<RequireAuth><RegisterPage /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
