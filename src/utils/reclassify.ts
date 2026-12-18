import type { FilterMeta } from '../types/sample';
import type { ReclassifyPreviewItem, ReclassifyReason, ReclassifyRef, TypeKey } from '../types/register';
import type { PoolKind } from '../types/sample';
import { TYPE_KEYS, TYPE_LABEL, typeName } from './typeNames';

/** 미리보기 한 번에 보낼 개수 — 파일마다 phtracy 를 돌려 게이트웨이 60초 안에 끝나게 */
export const PREVIEW_CHUNK = 5;
/** 적용 · 고르기 최대 */
export const RECLASSIFY_MAX = 100;

export const REASON_TEXT: Record<ReclassifyReason, string> = {
  not_found: '샘플을 찾지 못했습니다',
  file_missing: '저장소에 파일이 없습니다',
  fetch_failed: '저장소에 연결하지 못했습니다',
  phtracy_failed: '파일 타입 판정(phtracy)이 실패했습니다',
  type_fail: '파일 타입을 판정하지 못했습니다',
};

/** 이유 문구 (BE detail 이 있으면 덧붙인다) */
export function reasonText(item: Pick<ReclassifyPreviewItem, 'reason' | 'detail'>): string {
  if (!item.reason) return '';
  const base = REASON_TEXT[item.reason] ?? item.reason;
  return item.detail ? `${base} (${item.detail})` : base;
}

/** 다시 판정할 수 있는 줄 — 악성 · 예외 풀만 (화이트는 타입 표가 없다) */
export function reclassifyRef(pool: PoolKind, id: number): ReclassifyRef | null {
  return pool === 'malware' || pool === 'exception' ? { pool_kind: pool, id } : null;
}

export function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** 적용할 수 있는 줄 — 이유 없고 새 값이 있고 바뀌는 칸이 있다 */
export function applicable(item: ReclassifyPreviewItem): boolean {
  return !item.reason && !!item.new && item.changed.length > 0;
}

/** 바뀐 칸 (BE changed 순서가 아니라 9칸 순서로) */
export function changedKeys(item: ReclassifyPreviewItem): TypeKey[] {
  const set = new Set(item.changed);
  return TYPE_KEYS.filter((k) => set.has(k));
}

/** 여러 줄 창 한 줄 요약 — "컴파일러 · 크립터" / "MSVC → MSVC 19 · - → UPX" */
export function changeSummary(meta: FilterMeta | null, item: ReclassifyPreviewItem): { fields: string; values: string } {
  const keys = changedKeys(item);
  return {
    fields: keys.map((k) => TYPE_LABEL[k]).join(' · '),
    values: keys
      .map((k) => `${typeName(meta, k, item.current?.[k])} → ${typeName(meta, k, item.new?.[k])}`)
      .join(' · '),
  };
}

export function shortMd5(md5: string | null): string {
  if (!md5) return '-';
  return md5.length > 12 ? `${md5.slice(0, 8)}…${md5.slice(-4)}` : md5;
}
