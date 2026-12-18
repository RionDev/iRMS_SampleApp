// 샘플 등록 · 타입 다시 판정 API — pattern-service 에 있다(phtracy · 업로드 · 저장소가 그쪽). 권한은 샘플 앱 register · reclassify.
import apiClient from '@common/services/apiClient';
import type { FilterMeta } from '../types/sample';
import type {
  ReclassifyApplyItem,
  ReclassifyApplyResult,
  ReclassifyPreviewItem,
  ReclassifyRef,
  RegisterApplyResult,
  RegisterJob,
  RegisterPool,
} from '../types/register';
import { getFilterMeta } from './sampleService';

const BASE = '/api/pattern';

/** phtracy 판정은 파일마다 몇 초 — 게이트웨이 60초에 맞춰 기다린다 (미리보기는 5개씩 나눠 보낸다) */
const RECLASSIFY_TIMEOUT_MS = 65_000;

export interface UploadProgress {
  loaded: number;
  total: number;
}

/** 파일 올리기 → 등록 작업 만들기 (multipart `files` 여러 개 + `root`). 201 응답은 GET 과 같은 모양 */
export async function createRegisterJob(
  files: File[],
  root: boolean,
  onProgress?: (p: UploadProgress) => void,
): Promise<RegisterJob> {
  const form = new FormData();
  for (const f of files) form.append('files', f, f.name);
  form.append('root', root ? 'true' : 'false');
  const total = files.reduce((s, f) => s + f.size, 0);
  const res = await apiClient.post<RegisterJob>(`${BASE}/jobs/sample-register`, form, {
    timeout: 0, // 큰 파일은 기본 한도를 넘는다
    onUploadProgress: (e) => onProgress?.({ loaded: e.loaded, total: e.total ?? total }),
  });
  return res.data;
}

export async function getRegisterJob(jobId: string): Promise<RegisterJob> {
  return (await apiClient.get<RegisterJob>(`${BASE}/jobs/${jobId}/sample-register`)).data;
}

/** 등록 — 409 작업 진행 중 · 422 입력 형식 (errorMessage) */
export async function applyRegister(jobId: string, pool: RegisterPool, seqs: number[]): Promise<RegisterApplyResult> {
  const res = await apiClient.post<RegisterApplyResult>(
    `${BASE}/jobs/${jobId}/sample-register/apply`,
    { pool, files: seqs },
    { timeout: 0 },
  );
  return res.data;
}

/** 타입 다시 판정 미리보기 (BE 최대 20개, 화면은 5개씩 나눠 부른다) — 아무것도 바꾸지 않는다 */
export async function previewReclassify(items: ReclassifyRef[]): Promise<ReclassifyPreviewItem[]> {
  const res = await apiClient.post<{ items: ReclassifyPreviewItem[] }>(
    `${BASE}/sample-reclassify/preview`,
    { items: items.map(({ pool_kind, id }) => ({ pool_kind, id })) },
    { timeout: RECLASSIFY_TIMEOUT_MS },
  );
  return res.data.items;
}

/** 타입 다시 판정 적용 (최대 100개) */
export async function applyReclassify(items: ReclassifyApplyItem[]): Promise<ReclassifyApplyResult[]> {
  const res = await apiClient.post<{ items: ReclassifyApplyResult[] }>(
    `${BASE}/sample-reclassify/apply`,
    { items: items.map(({ pool_kind, id, type }) => ({ pool_kind, id, type })) },
    { timeout: RECLASSIFY_TIMEOUT_MS },
  );
  return res.data.items;
}

let metaPromise: Promise<FilterMeta> | null = null;

/** 타입 id → 이름 사전 (검색 필터 사전과 같은 것) — 한 번만 받고, 실패하면 다음에 다시 받는다 */
export function loadTypeMeta(): Promise<FilterMeta> {
  if (!metaPromise) {
    metaPromise = getFilterMeta().catch((e) => {
      metaPromise = null;
      throw e;
    });
  }
  return metaPromise;
}
