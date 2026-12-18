/**
 * 샘플 앱 기능 키 — BE sample_service `src/features.py` 와 같은 값.
 * 관리자가 admin 앱 → 앱 상세 → 기능 권한에서 기능별 최소 등급·허용 팀을 정한다.
 * 화면은 useFeatures(SAMPLE_APP).can(키) 로 버튼을 숨기고, 실제 차단은 BE 가 한다.
 */
export const SAMPLE_APP = '/sample';

export const Feature = {
  SEARCH: 'search',
  EXPORT_CSV: 'export_csv',
  DOWNLOAD: 'download',
  /** 샘플 통계 (BE stats_service) — 구 통계 앱(/statistics)을 흡수한 사이드바 메뉴 */
  STATS: 'stats',
  /** 데몬 관리 메뉴 · 화면 — 250 데몬 정책 조회 (Member~) */
  DAEMON_VIEW: 'daemon_view',
  /** 데몬 정책 입력 칸 · 되돌리기 · 저장 (Lead~) */
  DAEMON_EDIT: 'daemon_edit',
  /** 수집 제외 메뉴 · 화면 — 샘플 수집 제외 해시 · 라벨 조회 (Member~) */
  EXCLUDE_VIEW: 'exclude_view',
  /** 수집 제외 행 추가 · 수정 · 삭제 (Lead~) */
  EXCLUDE_EDIT: 'exclude_edit',
  /** 샘플 등록 메뉴 · 화면 — 파일을 올려 Black · Gray · 화이트로 등록 (API 는 pattern-service, 검사는 이 키) */
  REGISTER: 'register',
  /** 타입 다시 판정 버튼 — 상세 · 검색 결과 (API 는 pattern-service, 검사는 이 키) */
  RECLASSIFY: 'reclassify',
} as const;
