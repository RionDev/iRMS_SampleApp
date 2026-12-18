import type { RegisterFile, RegisterJob, RegisterPool, RegisterResultKind } from '../types/register';

/** 추출이 끝나 등록할 수 있는 파일 (warn 은 경고가 있어도 원본은 됨) */
export function isExtracted(f: RegisterFile): boolean {
  return f.status === 'ok' || f.status === 'warn';
}

export function isFileDone(f: RegisterFile): boolean {
  return f.status === 'ok' || f.status === 'warn' || f.status === 'fail';
}

/** 추출이 다 끝났나 (progress.done == total) */
export function jobDone(job: RegisterJob): boolean {
  return job.progress.done >= job.progress.total;
}

export type ChipTone = 'new' | 'promote' | 'same' | 'skip' | 'wait' | 'fail';

export interface Chip {
  label: string;
  tone: ChipTone;
  /** 등록을 누르면 실제로 무엇이 바뀌나 (새로 등록 · 승격) — 등록 버튼 수 */
  counts: boolean;
}

/**
 * 고른 풀 + 지금 상태 → 미리보기 칩 (목업 sample-round2 ③ "이미 있는 해시 처리 규칙").
 * 화이트로 올렸는데 이미 Black · Gray 면 그대로 둔다(BE 가 처리, 사용자 결정 2026-12-18).
 */
export function chipFor(pool: RegisterPool, f: RegisterFile): Chip {
  if (f.status === 'fail') return { label: '추출 실패', tone: 'fail', counts: false };
  if (!isExtracted(f) || !f.current) return { label: '판정 중', tone: 'wait', counts: false };
  const { malware, exception, white } = f.current;
  const mal = malware ? (malware.pool === 'black' ? 'Black' : 'Gray') : null;
  if (pool === 'white') {
    if (mal) return { label: `이미 ${mal} — 그대로`, tone: 'same', counts: false };
    if (exception) return { label: '이미 예외 풀', tone: 'same', counts: false };
    return { label: '새로 등록', tone: 'new', counts: true };
  }
  if (white === true) return { label: '화이트 — 건너뜀', tone: 'skip', counts: false };
  if (pool === 'black') {
    if (mal === 'Black') return { label: '이미 Black', tone: 'same', counts: false };
    if (mal === 'Gray') return { label: 'Gray→Black 승격', tone: 'promote', counts: true };
  } else {
    if (mal) return { label: `이미 ${mal}`, tone: 'same', counts: false };
  }
  return { label: '새로 등록', tone: 'new', counts: true };
}

/** 화이트 표를 못 읽었다 (Black · Gray 로 올릴 때만 뜻이 있다) */
export function whiteUnknown(pool: RegisterPool, f: RegisterFile): boolean {
  return pool !== 'white' && isExtracted(f) && !!f.current && f.current.white === null;
}

/** 등록 결과 한 줄 → 성공 · 그대로 · 건너뜀 · 실패 */
export type ResultGroup = 'ok' | 'same' | 'skip' | 'fail';

export function resultGroup(kind: RegisterResultKind): ResultGroup {
  if (kind === 'new' || kind === 'promoted') return 'ok';
  if (kind === 'existing') return 'same';
  if (kind === 'failed') return 'fail';
  return 'skip';
}

export const RESULT_KIND_LABEL: Record<RegisterResultKind, string> = {
  new: '새로 등록',
  promoted: 'Gray→Black 승격',
  existing: '그대로',
  white: '화이트 — 건너뜀',
  skipped: '건너뜀',
  failed: '실패',
};

export const RESULT_GROUP_LABEL: Record<ResultGroup, string> = { ok: '성공', same: '그대로', skip: '건너뜀', fail: '실패' };

/** 패턴 앱에서 이어서 할 일이 있나 — Black + 시그니처 추출 · 화이트 + 키 추출해서 예외 */
export function continuesInPattern(pool: RegisterPool, signature: boolean, whiteMode: 'simple' | 'except'): boolean {
  return (pool === 'black' && signature) || (pool === 'white' && whiteMode === 'except');
}

/** 패턴 앱 키 추출 화면 — 같은 작업을 연다 */
export function patternExtractUrl(jobId: string): string {
  return `/pattern/tools/extract?job=${encodeURIComponent(jobId)}`;
}

export function fmtSize(n: number | null | undefined): string {
  if (n == null) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
