// sample-service API 레이어 — 계약: iRMS_BE/docs/plan/vt-sample-service.md
// UI 단독 개발 시에는 VITE_USE_MOCK=1 로 mock 구현을 사용할 수 있다.

import apiClient from '@common/services/apiClient';
import type { Page } from '@common/types/pagination';
import type {
  FilterMeta,
  MultiSearchResult,
  SampleDetail,
  SamplePatterns,
  SampleRef,
  SampleSearchQuery,
  SampleSummary,
} from '../types/sample';
import type { TachyonQuery, TachyonSampleCount, TachyonSampleMeta, TachyonSamplePage } from '../types/tachyon';
import { toApiParams as tachyonParams } from '../utils/tachyon';
import * as mock from './mock/mockSampleService';

const USE_MOCK = import.meta.env.VITE_USE_MOCK === '1';

/** 다운로드는 SFTP 페치+ZIP 생성 후 스트림 — 게이트웨이 300s 에 맞춰 늘린다 */
const DOWNLOAD_TIMEOUT_MS = 300_000;

export async function getSamples(
  query: SampleSearchQuery,
  cursor?: string,
  snapshotIdx?: number,
  size: number = 50,
): Promise<Page<SampleSummary>> {
  if (USE_MOCK) return mock.getSamples(query, cursor, snapshotIdx, size);
  const res = await apiClient.get<Page<SampleSummary>>('/api/sample/samples', {
    params: {
      cursor,
      snapshot_idx: snapshotIdx,
      size,
      q: query.q || undefined,
      match: query.match,
      pool: query.pool,
      locale: query.locale,
      source: query.source,
      format: query.format,
      category: query.category,
      spectype: query.spectype,
      compiler: query.compiler,
      linker: query.linker,
      library: query.library,
      crypter: query.crypter,
      overlay: query.overlay,
      resource: query.resource,
      vendor: query.vendor,
      tag: query.tag,
      label: query.label,
      ratio_min: query.ratio_min,
      ratio_max: query.ratio_max,
      date_from: query.date_from,
      date_to: query.date_to,
    },
    // 배열 파라미터를 ?tag=1&tag=2 형태로 직렬화
    paramsSerializer: { indexes: null },
  });
  return res.data;
}

/** 풀 고르기 쿼리 — malware 는 기본이라 pool 을 빼도 되지만 id 와 같이 늘 보낸다 (BE 가 그 행인지 확인) */
function poolParams(ref: SampleRef) {
  return { pool: ref.pool, id: ref.id };
}

/** 64hex→sha256 / 32hex→md5 자동 판별 (그 외 BE 가 400). 풀 + 풀 안 id 로 정확히 그 줄 */
export async function getSampleDetail(ref: SampleRef): Promise<SampleDetail> {
  if (USE_MOCK) return mock.getSampleDetail(ref.hash);
  const res = await apiClient.get<SampleDetail>(`/api/sample/samples/${ref.hash}`, { params: poolParams(ref) });
  return res.data;
}

/** 이 파일(MD5)이 근거인 패턴 수 · 예외 키 수 (풀 상관없이 MD5 전체) — 상세 본문이 뜬 뒤 따로 부른다 (예외 키는 0.5초쯤) */
export async function getSamplePatterns(md5: string): Promise<SamplePatterns> {
  if (USE_MOCK) return mock.getSamplePatterns(md5);
  const res = await apiClient.get<SamplePatterns>(`/api/sample/samples/${md5}/patterns`);
  return res.data;
}

/** 해시 최대 500개 → matched/unmatched 분리 */
export async function multiSearch(hashes: string[]): Promise<MultiSearchResult> {
  if (USE_MOCK) return mock.multiSearch(hashes);
  const res = await apiClient.post<MultiSearchResult>('/api/sample/samples/multi-search', {
    hashes,
  });
  return res.data;
}

/** 진단명 벌크 조회 (CSV 내보내기 전용) — 해시 → "벤더=진단명;..." (진단명 없으면 생략) */
export async function getDiagnosesMap(hashes: string[]): Promise<Record<string, string>> {
  if (USE_MOCK) return mock.getDiagnosesMap(hashes);
  const res = await apiClient.post<{ diagnoses: Record<string, string> }>(
    '/api/sample/samples/diagnoses',
    { hashes },
  );
  return res.data.diagnoses;
}

/** 필터 옵션 사전 일괄 조회 (id+name 쌍) — 화면 진입 시 1회 */
export async function getFilterMeta(): Promise<FilterMeta> {
  if (USE_MOCK) return mock.getFilterMeta();
  const res = await apiClient.get<FilterMeta>('/api/sample/meta/filters');
  return res.data;
}

/** 단건 파일 다운로드 (풀별 경로 규칙은 BE) — 404 {"detail": "not_stored"(보관 안 됨) | "file_missing"(저장 서버에 파일 없음) | "fetch_failed"(저장소 접속 · 전송 실패)} */
export async function downloadSample(ref: SampleRef): Promise<Blob> {
  if (USE_MOCK) return mock.downloadSample(ref.hash);
  const res = await apiClient.get<Blob>(`/api/sample/samples/${ref.hash}/download`, {
    params: poolParams(ref),
    responseType: 'blob',
    timeout: DOWNLOAD_TIMEOUT_MS,
  });
  return res.data;
}

/** 묶음 받기에서 못 받은 것 — 이유별 개수 (BE 응답 헤더 X-Download-Failed `file_missing=3,fetch_failed=0,not_stored=1`) */
export interface BatchFailures {
  file_missing: number;
  fetch_failed: number;
  not_stored: number;
  /** 그 밖(not_found · invalid_hash) */
  other: number;
}

export function parseFailedHeader(value: unknown): BatchFailures {
  const out: BatchFailures = { file_missing: 0, fetch_failed: 0, not_stored: 0, other: 0 };
  if (typeof value !== 'string') return out;
  for (const part of value.split(',')) {
    const [k, v] = part.split('=');
    const n = Number(v);
    if (!k || !Number.isFinite(n)) continue;
    const key = k.trim();
    if (key === 'file_missing' || key === 'fetch_failed' || key === 'not_stored') out[key] += n;
    else out.other += n;
  }
  return out;
}

export function failedTotal(f: BatchFailures): number {
  return f.file_missing + f.fetch_failed + f.not_stored + f.other;
}

/** 배치 다운로드 (최대 200개) — 줄마다 풀을 골라(items) AES ZIP 스트림. 받은 것만 ZIP 에, 못 받은 것은 이유별 개수 */
export async function batchDownload(refs: SampleRef[]): Promise<{ blob: Blob; failed: BatchFailures }> {
  if (USE_MOCK) return { blob: await mock.batchDownload(refs.map((r) => r.hash)), failed: parseFailedHeader(undefined) };
  const res = await apiClient.post<Blob>(
    '/api/sample/samples/batch-download',
    { items: refs },
    { responseType: 'blob', timeout: DOWNLOAD_TIMEOUT_MS },
  );
  return { blob: res.data, failed: parseFailedHeader(res.headers?.['x-download-failed']) };
}

/** tachyon 목록 · 건수 — 서버가 50초에서 끊는다(408 too_slow). 게이트웨이 60초보다 조금 길게 기다린다 */
const TACHYON_TIMEOUT_MS = 65_000;

/** tachyon 샘플 검색 (등록일 최신순 고정, cursor 쪽 넘김) — total 은 늘 null 이라 0 으로 바꿔 usePagedNav 에 준다. 건수는 countTachyonSamples */
export async function listTachyonSamples(
  query: TachyonQuery,
  cursor?: string,
  snapshotIdx?: number,
  size: number = 50,
): Promise<TachyonSamplePage> {
  if (USE_MOCK) return mock.listTachyonSamples(query, cursor, snapshotIdx, size);
  const res = await apiClient.get<TachyonSamplePage>('/api/sample/tachyon-samples', {
    params: { ...tachyonParams(query), cursor, snapshot_idx: snapshotIdx, size },
    timeout: TACHYON_TIMEOUT_MS,
  });
  return res.data;
}

/** tachyon 샘플 건수 (상한 10000 → total_capped, 시간 초과면 total null) — 목록 첫 쪽의 snapshot_idx 로 */
export async function countTachyonSamples(query: TachyonQuery, snapshotIdx?: number): Promise<TachyonSampleCount> {
  if (USE_MOCK) return mock.countTachyonSamples(query, snapshotIdx);
  const res = await apiClient.get<TachyonSampleCount>('/api/sample/tachyon-samples/count', {
    params: { ...tachyonParams(query), snapshot_idx: snapshotIdx },
    timeout: TACHYON_TIMEOUT_MS,
  });
  return res.data;
}

/** tachyon 샘플 검색 선택지 — 샘플 상태 · Locale(빈 목록일 수 있음) */
export async function getTachyonMeta(): Promise<TachyonSampleMeta> {
  if (USE_MOCK) return mock.getTachyonMeta();
  const res = await apiClient.get<TachyonSampleMeta>('/api/sample/tachyon-samples/meta');
  return res.data;
}

/** tachyon 샘플 파일 ZIP (`<md5>.zip`, 같은 비밀번호) — 실패는 404 {"detail": "file_missing" | "fetch_failed" | "not_stored" | "not_found"} (extractErrorDetail) */
export async function downloadTachyonSample(sampleId: number): Promise<Blob> {
  if (USE_MOCK) return mock.downloadTachyonSample(sampleId);
  const res = await apiClient.get<Blob>(`/api/sample/tachyon/${sampleId}/download`, {
    responseType: 'blob',
    timeout: DOWNLOAD_TIMEOUT_MS,
  });
  return res.data;
}

/**
 * blob 응답 에러에서 detail 메시지를 추출한다 (다운로드 실패 처리용).
 * axios 가 responseType: 'blob' 이면 에러 body 도 Blob 으로 온다.
 */
export async function extractErrorDetail(error: unknown): Promise<string | null> {
  const response = (error as { response?: { data?: unknown } })?.response;
  if (!response?.data) return null;
  try {
    if (response.data instanceof Blob) {
      const text = await response.data.text();
      return (JSON.parse(text) as { detail?: string }).detail ?? null;
    }
    return (response.data as { detail?: string }).detail ?? null;
  } catch {
    return null;
  }
}
