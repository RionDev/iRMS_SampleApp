import type { FilterMeta, FilterOption } from '../types/sample';
import type { TypeIds, TypeKey } from '../types/register';

/** 파일 타입 9칸 순서 · 이름 — 상세 패널과 같은 이름(spectype = "세부 타입") */
export const TYPE_KEYS: TypeKey[] = [
  'format',
  'category',
  'spectype',
  'compiler',
  'linker',
  'library',
  'crypter',
  'overlay',
  'resource',
];

export const TYPE_LABEL: Record<TypeKey, string> = {
  format: '포맷',
  category: '카테고리',
  spectype: '세부 타입',
  compiler: '컴파일러',
  linker: '링커',
  library: '라이브러리',
  crypter: '크립터',
  overlay: '오버레이',
  resource: '리소스',
};

const META_FIELD: Record<TypeKey, keyof FilterMeta> = {
  format: 'formats',
  category: 'categories',
  spectype: 'spectypes',
  compiler: 'compilers',
  linker: 'linkers',
  library: 'libraries',
  crypter: 'crypters',
  overlay: 'overlays',
  resource: 'resources',
};

/** 타입 id → 이름. 사전에 없거나 사전을 못 받았으면 숫자 그대로 */
export function typeName(meta: FilterMeta | null, key: TypeKey, id: number | null | undefined): string {
  if (id == null) return '-';
  const list: FilterOption[] | undefined = meta?.[META_FIELD[key]];
  const hit = list?.find((o) => o.id === id);
  return hit ? hit.label || hit.name : String(id);
}

/** 이름이 "없음" 류(0 · none · -)인 칸인가 — 요약 문구에서 뺀다 */
function isBlank(meta: FilterMeta | null, key: TypeKey, id: number): boolean {
  if (id === 0 && !meta) return true;
  const n = typeName(meta, key, id).trim().toLowerCase();
  return n === '' || n === '-' || n === 'none' || n === 'unknown' || (id === 0 && n === '0');
}

/** 미리보기 표 "파일 타입" 칸 — 포맷 · 카테고리 · 세부 타입 · 컴파일러 중 값 있는 것 */
export function typeSummary(meta: FilterMeta | null, t: TypeIds | null): string {
  if (!t) return '-';
  const keys: TypeKey[] = ['format', 'category', 'spectype', 'compiler'];
  const parts = keys.filter((k) => !isBlank(meta, k, t[k])).map((k) => typeName(meta, k, t[k]));
  return parts.length ? parts.join(' · ') : '-';
}
