// tachyon 샘플 검색 (BE sample-service `GET /tachyon-samples` — isarc-db.malware_sample, 레거시 NEO Sample 화면 Malware 탭)

export type TachyonPoolKind = 'tachyon' | 'white';

/** 그 샘플이 근거인 tachyon 패턴 한 줄 */
export interface TachyonSamplePattern {
  /** pe · p2e · p3e · ppe · script · binary */
  kind: string;
  /** 그 종류 표의 패턴 id */
  id: number;
  sub_type: number;
  release_state: number;
  release_name: string;
  diagname: string | null;
  register_date: string | null;
  exception_desc: string | null;
}

/**
 * 한 줄 = 샘플 하나. 상태 1(패턴연동) 검색은 NEO 처럼 한 줄 = 패턴 하나(patterns 한 개) — 같은 샘플이 여러 줄일 수 있고,
 * 근거 샘플이 없는 패턴 줄은 샘플 칸(id · md5 · file_size · state · locale · third …)이 null (BE dcde213)
 */
export interface TachyonSample {
  /**
   * tachyon(isarc-db.malware_sample) | white(isarc-db.white_sample) — hash: 검색이고 상태 · Locale · 3rdname · diagname 조건이 없으면
   * 첫 쪽 끝에 화이트 줄이 붙는다(id · md5 · file_size 만, 나머지 null · patterns []). 예전 응답 · mock 은 없음 = tachyon
   */
  pool_kind?: TachyonPoolKind;
  /** tachyon 줄: malware_sample id — 받기는 /api/sample/tachyon/{id}/download. null 이면 근거 샘플 없음. 화이트 줄: id_white_sample */
  id: number | null;
  md5: string | null;
  file_size: number | null;
  state: number | null;
  /** NEO 화면 표기 (예: 5 기간만료패턴) */
  state_name: string | null;
  locale_idx: number | null;
  locale_name: string | null;
  third_idx: number | null;
  third_vendor: string | null;
  third_name: string | null;
  binary_type: number | null;
  binary_type_name: string | null;
  /** NEO 등록일자 칸 — 상태 1(패턴연동)은 패턴 등록일, 그 밖은 샘플 등록일 (정렬 기준) */
  register_date: string | null;
  /** 샘플 등록일 */
  sample_register_date: string | null;
  diagname: string | null;
  patterns: TachyonSamplePattern[];
}

/** 목록 응답 — total 은 늘 null (건수는 /count 로 따로) */
export interface TachyonSamplePage {
  items: TachyonSample[];
  next_cursor: string | null;
  has_more: boolean;
  total: number | null;
  total_capped: boolean;
  snapshot_idx: number;
}

/** 건수 — 상한 10000(total_capped), 시간 한도를 넘으면 total null */
export interface TachyonSampleCount {
  total: number | null;
  total_capped: boolean;
  snapshot_idx: number;
}

export interface TachyonSampleMeta {
  states: { value: number; name: string }[];
  /** 코드표를 못 읽으면 빈 목록 — 그때 Locale 조건을 숨긴다 */
  locales: { id: number; name: string }[];
}

/** 화면 조건 (적용된 것) */
export interface TachyonQuery {
  /** BE q 로 보낼 값 (hash: · diagname: · 3rdname: 접두가 붙은 것) */
  q?: string;
  state?: number;
  locale?: number;
  date_from?: string;
  date_to?: string;
}
