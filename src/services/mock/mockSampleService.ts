// sampleService 의 mock 구현 — BE cursor+snapshot_idx 페이지네이션 규약을 그대로 흉내낸다.
// (common/docs/pagination.md 참조. BE 가 뜨면 VITE_USE_MOCK 을 꺼서 우회한다.)

import type { Page } from '@common/types/pagination';
import type {
  FilterMeta,
  FilterOption,
  MultiSearchResult,
  SampleDetail,
  SamplePatterns,
  SampleSearchQuery,
  SampleSummary,
} from '../../types/sample';
import type { TachyonQuery, TachyonSample, TachyonSampleCount, TachyonSampleMeta, TachyonSamplePage } from '../../types/tachyon';
import { detectHashType } from '../../utils/hash';
import { FILTER_META, SAMPLES, SAMPLES_BY_HASH } from './mockDb';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** axios 에러와 동일한 모양으로 HTTP 에러를 흉내낸다 */
function httpError(status: number, detail: string): Error {
  const err = new Error(detail) as Error & {
    isAxiosError: boolean;
    response: { status: number; data: { detail: string } };
  };
  err.isAxiosError = true;
  err.response = { status, data: { detail } };
  return err;
}

function nameOf(options: FilterOption[], id: number | undefined): string | undefined {
  if (id === undefined) return undefined;
  return options.find((o) => o.id === id)?.name;
}

function toSummary(s: SampleDetail): SampleSummary {
  // 상세 전용 필드(중첩 type/진단명/다운로드 여부)만 제거 — labels/ssdeep/타입 세부는 Summary 에 포함
  const { type, diagnoses, downloadable, ...summary } = s;
  void type; void diagnoses; void downloadable;
  return summary;
}

function encodeCursor(idx: number): string {
  return btoa(JSON.stringify({ idx }));
}

function decodeCursor(cursor: string): number {
  try {
    const parsed = JSON.parse(atob(cursor)) as { idx: number };
    return parsed.idx;
  } catch {
    throw httpError(400, 'invalid cursor');
  }
}

function matchesQuery(s: SampleDetail, query: SampleSearchQuery): boolean {
  const q = query.q?.trim();
  // vendor 필터 — 해당 벤더의 진단만 남긴다 (진단명 검색과 같은 행 매칭, BE 와 동일)
  const vendorNames = (query.vendor ?? []).map((id) => nameOf(FILTER_META.vendors, id));
  const diagnoses =
    vendorNames.length > 0 ? s.diagnoses.filter((d) => vendorNames.includes(d.vendor)) : s.diagnoses;
  if (vendorNames.length > 0 && diagnoses.length === 0) return false;
  if (q) {
    const hashType = detectHashType(q);
    if (hashType) {
      const target = q.toLowerCase();
      if (s.sha256 !== target && s.md5 !== target) return false;
    } else {
      const needle = q.toLowerCase();
      const mode = query.match ?? 'prefix';
      const hit = diagnoses.some((d) =>
        mode === 'prefix'
          ? d.diagname.toLowerCase().startsWith(needle)
          : d.diagname.toLowerCase().includes(needle),
      );
      if (!hit) return false;
    }
  }

  // 단일 lookup 필터 — 반복 지정 시 OR (BE in_ 검색과 동일)
  const inNames = (options: FilterOption[], ids: number[] | undefined, actual: string | null) => {
    if (!ids || ids.length === 0) return true;
    const names = ids.map((id) => nameOf(options, id)).filter(Boolean);
    return actual !== null && names.includes(actual);
  };
  if (!inNames(FILTER_META.pools, query.pool, s.pool)) return false;
  if (!inNames(FILTER_META.formats, query.format, s.format)) return false;
  if (!inNames(FILTER_META.categories, query.category, s.category)) return false;
  if (!inNames(FILTER_META.locales, query.locale, s.locale)) return false;
  if (!inNames(FILTER_META.sources, query.source, s.source)) return false;
  if (!inNames(FILTER_META.spectypes, query.spectype, s.type?.spectype ?? null)) return false;
  if (!inNames(FILTER_META.compilers, query.compiler, s.type?.compiler ?? null)) return false;
  if (!inNames(FILTER_META.linkers, query.linker, s.type?.linker ?? null)) return false;
  if (!inNames(FILTER_META.libraries, query.library, s.type?.library ?? null)) return false;
  if (!inNames(FILTER_META.crypters, query.crypter, s.type?.crypter ?? null)) return false;
  if (!inNames(FILTER_META.overlays, query.overlay, s.type?.overlay ?? null)) return false;
  if (!inNames(FILTER_META.resources, query.resource, s.type?.resource ?? null)) return false;

  for (const tagId of query.tag ?? []) {
    const tag = nameOf(FILTER_META.tags, tagId);
    if (tag && !s.tags.includes(tag)) return false;
  }
  for (const labelId of query.label ?? []) {
    const label = nameOf(FILTER_META.labels, labelId);
    if (label && !s.labels.includes(label)) return false;
  }

  if (query.ratio_min !== undefined && (s.detect_ratio ?? -1) < query.ratio_min) return false;
  if (query.ratio_max !== undefined && (s.detect_ratio ?? 101) > query.ratio_max) return false;

  const date = (s.register_date ?? '').substring(0, 10);
  if (query.date_from && date < query.date_from) return false;
  if (query.date_to && date > query.date_to) return false;

  return true;
}

export async function getSamples(
  query: SampleSearchQuery,
  cursor?: string,
  snapshotIdx?: number,
  size: number = 50,
): Promise<Page<SampleSummary>> {
  await delay(200);

  // snapshot 상한 고정 → total 이 페이지 이동 중 불변
  const snapshot = snapshotIdx ?? Math.max(...SAMPLES.map((s) => s.id), 0);
  const matched = SAMPLES.filter((s) => s.id <= snapshot && matchesQuery(s, query)).sort(
    (a, b) => b.id - a.id,
  );

  const afterIdx = cursor !== undefined ? decodeCursor(cursor) : Infinity;
  const startIdx = matched.findIndex((s) => s.id < afterIdx);
  const pageItems = startIdx === -1 ? [] : matched.slice(startIdx, startIdx + size);
  const hasMore = startIdx !== -1 && startIdx + size < matched.length;

  return {
    items: pageItems.map(toSummary),
    next_cursor: hasMore ? encodeCursor(pageItems[pageItems.length - 1].id) : null,
    has_more: hasMore,
    total: matched.length,
    snapshot_idx: snapshot,
  };
}

export async function getSampleDetail(hash: string): Promise<SampleDetail> {
  await delay(150);
  if (!detectHashType(hash)) throw httpError(400, 'invalid hash');
  const sample = SAMPLES_BY_HASH.get(hash.toLowerCase());
  if (!sample) throw httpError(404, 'not found');
  return sample;
}

export async function multiSearch(hashes: string[]): Promise<MultiSearchResult> {
  await delay(300);
  const matched: SampleSummary[] = [];
  const unmatched: string[] = [];
  for (const hash of hashes) {
    const sample = SAMPLES_BY_HASH.get(hash.toLowerCase());
    if (sample) matched.push(toSummary(sample));
    else unmatched.push(hash);
  }
  return { matched, unmatched };
}

export async function getDiagnosesMap(hashes: string[]): Promise<Record<string, string>> {
  await delay(150);
  const out: Record<string, string> = {};
  for (const hash of hashes) {
    const sample = SAMPLES_BY_HASH.get(hash.toLowerCase());
    if (!sample || sample.diagnoses.length === 0) continue;
    out[hash] = sample.diagnoses.map((d) => `${d.vendor}=${d.diagname}`).join(';');
  }
  return out;
}

export async function getFilterMeta(): Promise<FilterMeta> {
  await delay(100);
  return FILTER_META;
}

export async function downloadSample(hash: string): Promise<Blob> {
  await delay(400);
  const sample = SAMPLES_BY_HASH.get(hash.toLowerCase());
  if (!sample) throw httpError(404, 'not found');
  if (!sample.downloadable) throw httpError(404, 'not_stored');
  return new Blob([`mock sample binary: ${sample.sha256 ?? sample.md5}\n`], {
    type: 'application/octet-stream',
  });
}

export async function batchDownload(hashes: string[]): Promise<Blob> {
  await delay(600);
  // mock 은 실제 AES ZIP 이 아니라 매니페스트 텍스트를 담는다.
  const lines = ['mock batch download (실제 BE 는 AES ZIP 을 반환)', ...hashes];
  return new Blob([lines.join('\n')], { type: 'application/zip' });
}

/** 근거 패턴 · 예외 키 수 — mock 은 고정 예시 */
export async function getSamplePatterns(md5: string): Promise<SamplePatterns> {
  await delay(150);
  return { md5, hdb: 1, hsb: 0, ihb: 0, mdb: 3, ldb: 1, cluster_id: 50003300, except_ihb: 0, except_mdb: 2, tachyon: { pe: 1, ppe: 1 } };
}

// ──── tachyon 샘플 검색 (BE /tachyon-samples) ────

const T_STATES = ['샘플보관', '패턴연동', '예외샘플(감염형)', '예외샘플', '등록실패', '기간만료패턴'];
const T_LOCALES = [{ id: 3, name: 'CN' }, { id: 1, name: 'KR' }, { id: 7, name: 'US' }];

/** 오늘부터 하루에 몇 개씩 거꾸로 — 등록일 최신순 */
const T_SAMPLES: TachyonSample[] = Array.from({ length: 137 }, (_, i) => {
  const d = new Date();
  d.setDate(d.getDate() - Math.floor(i / 20));
  const state = i % 6;
  const loc = T_LOCALES[i % T_LOCALES.length];
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const diag = `Trojan/W64.Agent.${700000 + i}`;
  return {
    id: 495625505 - i,
    md5: (i.toString(16).padStart(4, '0') + '6c05a1b2c3d4e5f60718293a4b5c').slice(0, 32),
    file_size: 4096 * (i + 1),
    state,
    state_name: T_STATES[state],
    locale_idx: loc.id,
    locale_name: loc.name,
    third_idx: 2,
    third_vendor: i % 3 === 0 ? null : 'Kaspersky',
    third_name: i % 3 === 0 ? null : `HEUR:Trojan.Win32.Generic.${i}`,
    binary_type: 0,
    binary_type_name: null,
    register_date: date,
    sample_register_date: date,
    diagname: state === 1 ? diag : null,
    patterns:
      state === 1
        ? [{ kind: i % 2 ? 'ppe' : 'pe', id: 9485000 + i, sub_type: 1, release_state: 1, release_name: '등록(유효)', diagname: diag, register_date: date, exception_desc: null }]
        : [],
  };
});
// 상태 1 검색은 패턴에서 출발 — 근거 샘플이 없는 패턴 줄은 샘플 칸이 null (BE dcde213)
T_SAMPLES.splice(1, 0, {
  id: null, md5: null, file_size: null, state: null, state_name: null, locale_idx: null, locale_name: null,
  third_idx: null, third_vendor: null, third_name: null, binary_type: null, binary_type_name: null,
  register_date: T_SAMPLES[0].register_date, sample_register_date: null, diagname: 'Trojan/W64.Agent.700999',
  patterns: [{ kind: 'pe', id: 9484999, sub_type: 1, release_state: 1, release_name: '패턴등록(유효패턴)', diagname: 'Trojan/W64.Agent.700999', register_date: T_SAMPLES[0].register_date, exception_desc: null }],
});

function tachyonMatches(s: TachyonSample, q: TachyonQuery): boolean {
  // 상태 1 은 패턴 줄(근거 샘플 없는 줄 포함), 그 밖은 샘플 상태
  if (q.state !== undefined && (q.state === 1 ? s.patterns.length === 0 : s.state !== q.state)) return false;
  if (q.locale !== undefined && s.locale_idx !== q.locale) return false;
  if (q.date_from && (s.register_date ?? '') < q.date_from) return false;
  if (q.date_to && (s.register_date ?? '') > q.date_to) return false;
  const text = (q.q ?? '').replace(/\s+/g, '').toLowerCase();
  for (const piece of text.split(',').filter(Boolean)) {
    const [key, val = ''] = piece.split(':', 2);
    if (key === 'hash' && !(s.md5 && val.split(';').includes(s.md5))) return false;
    if (key === 'diagname' && !(s.diagname ?? '').toLowerCase().includes(val)) return false;
    if (key === '3rdname' && !(s.third_name ?? '').toLowerCase().includes(val)) return false;
  }
  return true;
}

export async function listTachyonSamples(
  query: TachyonQuery,
  cursor: string | undefined,
  snapshotIdx: number | undefined,
  size: number,
): Promise<TachyonSamplePage> {
  await delay(300);
  if ((query.q ?? '').toLowerCase().includes('slow')) throw httpError(408, 'too_slow');
  const rows = T_SAMPLES.filter((s) => tachyonMatches(s, query));
  const start = cursor ? decodeCursor(cursor) : 0;
  const items = rows.slice(start, start + size);
  const more = start + size < rows.length;
  return { items, next_cursor: more ? encodeCursor(start + size) : null, has_more: more, total: null, total_capped: false, snapshot_idx: snapshotIdx ?? 495625505 };
}

export async function countTachyonSamples(query: TachyonQuery, snapshotIdx: number | undefined): Promise<TachyonSampleCount> {
  await delay(600);
  return { total: T_SAMPLES.filter((s) => tachyonMatches(s, query)).length, total_capped: false, snapshot_idx: snapshotIdx ?? 495625505 };
}

export async function getTachyonMeta(): Promise<TachyonSampleMeta> {
  await delay(100);
  return { states: T_STATES.map((name, value) => ({ value, name })), locales: T_LOCALES };
}

export async function downloadTachyonSample(sampleId: number): Promise<Blob> {
  await delay(400);
  if (sampleId % 5 === 0) throw httpError(404, 'file_missing');
  return new Blob([`mock tachyon sample: ${sampleId}\n`], { type: 'application/octet-stream' });
}
