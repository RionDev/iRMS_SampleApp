// 샘플 등록 · 타입 다시 판정 DTO — API 는 pattern-service(/api/pattern/jobs/*/sample-register · /sample-reclassify/*).
// 권한은 샘플 앱 기능 키 register · reclassify (BE sample_service features.py).

/** 파일 타입 9칸 — lookup id (이름은 /api/sample/meta/filters 로 바꿔 보인다) */
export interface TypeIds {
  format: number;
  category: number;
  spectype: number;
  compiler: number;
  linker: number;
  library: number;
  crypter: number;
  overlay: number;
  resource: number;
}

export type TypeKey = keyof TypeIds;

export type RegisterPool = 'black' | 'gray' | 'white';

/** 이 MD5 가 지금 어디에 있나 — white 는 화이트 표를 못 읽으면 null */
export interface RegisterCurrent {
  malware: { id: number; pool: 'black' | 'gray' | string; stored: boolean } | null;
  exception: { id: number } | null;
  white: boolean | null;
}

export type RegisterResultKind = 'new' | 'existing' | 'promoted' | 'white' | 'skipped' | 'failed';

export interface RegisterResultItem {
  seq: number;
  name: string;
  md5: string | null;
  pool: RegisterPool;
  kind: RegisterResultKind;
  sample_id: number | null;
  detail: string;
  at: string;
}

/** 작업의 파일 한 줄 — 추출 전(queued · running)이면 md5 · type · current 가 null */
export interface RegisterFile {
  seq: number;
  name: string;
  size: number;
  /** queued · running · ok · warn · fail */
  status: string;
  message: string;
  md5: string | null;
  sha256: string | null;
  file_size: number | null;
  type: TypeIds | null;
  type_fail: boolean | null;
  current: RegisterCurrent | null;
  result: RegisterResultItem | null;
}

export interface RegisterJob {
  job_id: string;
  created_at: string;
  root: boolean;
  progress: { done: number; total: number };
  files: RegisterFile[];
}

export interface RegisterApplyResult {
  job_id: string;
  pool: RegisterPool;
  items: RegisterResultItem[];
}

/** 타입 다시 판정 대상 — 악성(Black · Gray) · 예외 풀 */
export type ReclassifyPoolKind = 'malware' | 'exception';

export interface ReclassifyRef {
  pool_kind: ReclassifyPoolKind;
  id: number;
}

export type ReclassifyReason = 'not_found' | 'file_missing' | 'fetch_failed' | 'phtracy_failed' | 'type_fail';

export interface ReclassifyPreviewItem extends ReclassifyRef {
  md5: string | null;
  pool: string | null;
  current: TypeIds | null;
  new: TypeIds | null;
  changed: TypeKey[];
  reason: ReclassifyReason | null;
  detail: string;
}

export interface ReclassifyApplyItem extends ReclassifyRef {
  type: TypeIds;
}

export interface ReclassifyApplyResult extends ReclassifyRef {
  ok: boolean;
  detail: string;
}
