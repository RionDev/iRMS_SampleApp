// VT 샘플 조회 서비스 DTO — 계약 SoT: iRMS_BE/docs/plan/vt-sample-service.md
// (BE 1단계 구현 후에는 /api/sample/docs Swagger 기준으로 재검증)
//
// 규약: 응답의 lookup/dict 필드(pool/format/locale/... , tags/labels)는 BE가
// name 문자열로 해석해 내려주고, 검색 필터 파라미터는 id 로 보낸다.

/** 풀 종류 — malware(Black · Gray, sample_malware) · exception(예외, sample_exception) · white(화이트, isarc-db.white_sample) */
export type PoolKind = 'malware' | 'exception' | 'white';

export interface SampleSummary {
  /** 풀 안 id — 같은 md5 가 여러 풀(또는 화이트 여러 행)이면 pool_kind + id 로 구분한다 */
  id: number;
  /** DB 스키마상 NULL 허용 (md5 가 필수 UNIQUE 키) */
  sha256: string | null;
  md5: string;
  /** bs:chunk1:chunk2 조합 문자열, 없으면 null */
  ssdeep: string | null;
  file_size: number;
  /** 풀 이름 — Black · Gray · 예외 · 화이트 */
  pool: string | null;
  /** 해시 검색이면 악성 뒤에 예외 · 화이트 줄이 붙는다 (예전 응답 · mock 은 없음 = malware) */
  pool_kind?: PoolKind;
  format: string | null;
  category: string | null;
  /** 파일 타입 세부 (전부 name 해석, 값 없으면 null) */
  spectype: string | null;
  compiler: string | null;
  linker: string | null;
  library: string | null;
  crypter: string | null;
  overlay: string | null;
  resource: string | null;
  detect_count: number | null;
  total_count: number | null;
  /** 정수 퍼센트 0~100 */
  detect_ratio: number | null;
  locale: string | null;
  source: string | null;
  tags: string[];
  labels: string[];
  /** 화이트는 없음 (null) */
  register_date: string | null;
  storage_status: string | null;
  /** 받을 수 있는지 (보관 상태 · 경로 · 화이트 보관 서버) — 없으면 storage_status 로 판단 */
  downloadable?: boolean;
  /** 화이트만 — 보관 파일 이름 · 경로 */
  file_name?: string | null;
  file_path?: string | null;
}

/** 상세 · 다운로드 · 근거 패턴 수 대상 — 검색 결과 줄의 해시 + 풀 + 풀 안 id */
export interface SampleRef {
  hash: string;
  pool: PoolKind;
  id: number;
}

/** GET /samples/{hash}/patterns — 이 파일(MD5)이 근거인 패턴 수 · 예외 키 수. 풀을 가리지 않고 MD5 전체(패턴 앱 sample= 와 같은 범위) */
export interface SamplePatterns {
  md5: string;
  hdb: number;
  hsb: number;
  ihb: number;
  mdb: number;
  ldb: number;
  cluster_id: number | null;
  except_ihb: number;
  except_mdb: number;
  /** 이 MD5 가 근거인 tachyon 패턴 수 {pe, p2e, p3e, script, binary, ppe} — 0 인 종류는 빠짐(없으면 {}), isarc-db 조회 실패면 null. 옛 BE 는 칸 없음 */
  tachyon?: Record<string, number> | null;
}

/** 파일 세부 타입 (전부 name 해석, 값 없으면 null) */
export interface SampleTypeDetail {
  format: string | null;
  category: string | null;
  spectype: string | null;
  compiler: string | null;
  linker: string | null;
  library: string | null;
  crypter: string | null;
  overlay: string | null;
  resource: string | null;
}

export interface SampleDiagnosis {
  vendor: string;
  diagname: string;
}

export interface SampleDetail extends SampleSummary {
  /** 화면용 중첩 타입 객체 (세부 name 은 SampleSummary 에도 평면으로 포함) */
  type: SampleTypeDetail | null;
  /** 미진단 벤더 제외 (예외 · 화이트는 빈 목록) */
  diagnoses: SampleDiagnosis[];
  /** storage 상태 기반 다운로드 가능 여부 */
  downloadable: boolean;
}

export interface FilterOption {
  id: number;
  name: string;
  label?: string | null;
}

/** GET /api/sample/meta/filters 응답 */
export interface FilterMeta {
  tags: FilterOption[];
  labels: FilterOption[];
  vendors: FilterOption[];
  formats: FilterOption[];
  categories: FilterOption[];
  locales: FilterOption[];
  sources: FilterOption[];
  pools: FilterOption[];
  spectypes: FilterOption[];
  compilers: FilterOption[];
  linkers: FilterOption[];
  libraries: FilterOption[];
  crypters: FilterOption[];
  overlays: FilterOption[];
  resources: FilterOption[];
}

export type MatchMode = 'prefix' | 'substring';

/** GET /api/sample/samples 검색 조건 — lookup/dict 필터는 id 로 전달 */
export interface SampleSearchQuery {
  /** 64/32자리 hex 면 해시 검색, 그 외 진단명 검색 (BE 자동 판별) */
  q?: string;
  /** 진단명 검색 매칭 모드 (기본 prefix) */
  match?: MatchMode;
  /** 단일 lookup 필터 — 반복 지정 시 OR (부분 일치가 여러 id 로 풀릴 수 있음) */
  pool?: number[];
  locale?: number[];
  source?: number[];
  format?: number[];
  category?: number[];
  spectype?: number[];
  compiler?: number[];
  linker?: number[];
  library?: number[];
  crypter?: number[];
  overlay?: number[];
  resource?: number[];
  /** 타사 벤더 — 해당 벤더가 진단한 샘플, 반복 시 OR. q(진단명)와 함께면 같은 진단 행 매칭 */
  vendor?: number[];
  /** 반복 지정 시 AND */
  tag?: number[];
  label?: number[];
  ratio_min?: number;
  ratio_max?: number;
  /** YYYY-MM-DD */
  date_from?: string;
  date_to?: string;
}

/** POST /api/sample/samples/multi-search 응답 */
export interface MultiSearchResult {
  matched: SampleSummary[];
  unmatched: string[];
}

/**
 * 검색바 제출 요청 — 검색어에 유효 해시가 2개 이상이면 멀티 해시 검색으로
 * 전환된다 (VirusTotal 방식: 별도 화면 없이 같은 검색바에서 처리).
 * 멀티 모드에서는 상세 필터가 적용되지 않는다.
 */
export type SearchRequest =
  | { mode: 'single'; query: SampleSearchQuery }
  | { mode: 'multi'; hashes: string[] };

/** 멀티 검색 최대 해시 수 (BE 계약) */
export const MULTI_SEARCH_MAX = 500;
/** 배치 다운로드 최대 개수 (BE 계약) */
export const BATCH_DOWNLOAD_MAX = 200;
/** 배치 다운로드 총 용량 한도 (BE BATCH_MAX_TOTAL_BYTES 기본값 1GiB) */
export const BATCH_DOWNLOAD_MAX_BYTES = 1 << 30;
/** 다운로드 ZIP 비밀번호 — 단건·배치 공통 (BE ZIP_PASSWORD 기본값, env 로 변경 가능) */
export const BATCH_ZIP_PASSWORD = 'infected';

