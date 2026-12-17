import type { PoolKind, SampleRef, SampleSummary } from '../types/sample';

/** 줄의 풀 종류 (예전 응답 · mock 은 pool_kind 가 없다 = 악성) */
export function poolKind(s: Pick<SampleSummary, 'pool_kind'>): PoolKind {
  return s.pool_kind ?? 'malware';
}

/** 줄 고유 키 — 풀 + 풀 안 id. 같은 md5 가 여러 풀(화이트 여러 행)이어도 선택 · 상세 · 다운로드가 섞이지 않는다 */
export function sampleKey(s: Pick<SampleSummary, 'pool_kind' | 'id'>): string {
  return `${poolKind(s)}:${s.id}`;
}

/** BE 에 넘기는 해시 — sha256 이 있으면 sha256, 없으면 md5 (화이트는 늘 md5) */
export function sampleHash(s: Pick<SampleSummary, 'sha256' | 'md5'>): string {
  return s.sha256 ?? s.md5;
}

/** 상세 · 다운로드 · 근거 패턴 수 대상 */
export function sampleRef(s: SampleSummary): SampleRef {
  return { hash: sampleHash(s), pool: poolKind(s), id: s.id };
}

/** 받을 수 있는 줄인가 — BE downloadable, 없으면(예전 응답) 보관 상태 Stored */
export function isDownloadable(s: SampleSummary): boolean {
  return s.downloadable ?? s.storage_status === 'Stored';
}

/** 화면 풀 이름 (BE pool, 없으면 풀 종류로) */
export const POOL_LABEL: Record<PoolKind, string> = { malware: '악성', exception: '예외', white: '화이트' };
