import { describe, expect, it } from 'vitest';
import type { ReclassifyPreviewItem } from '../types/register';
import { applicable, changeSummary, chunks, reasonText, reclassifyRef } from './reclassify';

const t = { format: 2, category: 1, spectype: 1, compiler: 119, linker: 5, library: 0, crypter: 0, overlay: 0, resource: 0 };
const item = (o: Partial<ReclassifyPreviewItem>): ReclassifyPreviewItem => ({
  pool_kind: 'malware',
  id: 1,
  md5: 'a'.repeat(32),
  pool: 'gray',
  current: t,
  new: t,
  changed: [],
  reason: null,
  detail: '',
  ...o,
});

describe('reclassify utils', () => {
  it('5개씩 나눈다', () => {
    expect(chunks([1, 2, 3, 4, 5, 6, 7], 5)).toEqual([[1, 2, 3, 4, 5], [6, 7]]);
  });
  it('악성 · 예외 풀만 대상', () => {
    expect(reclassifyRef('malware', 3)).toEqual({ pool_kind: 'malware', id: 3 });
    expect(reclassifyRef('exception', 4)).toEqual({ pool_kind: 'exception', id: 4 });
    expect(reclassifyRef('white', 5)).toBeNull();
  });
  it('적용할 수 있는 줄 — 이유 없고 바뀌는 칸이 있다', () => {
    expect(applicable(item({ changed: ['compiler'] }))).toBe(true);
    expect(applicable(item({ changed: [] }))).toBe(false);
    expect(applicable(item({ changed: ['compiler'], reason: 'file_missing', new: null }))).toBe(false);
  });
  it('이유 문구', () => {
    expect(reasonText(item({ reason: 'file_missing' }))).toBe('저장소에 파일이 없습니다');
    expect(reasonText(item({ reason: 'phtracy_failed', detail: 'exit 2' }))).toBe('파일 타입 판정(phtracy)이 실패했습니다 (exit 2)');
  });
  it('바뀌는 칸 요약은 9칸 순서로', () => {
    const meta = { compilers: [{ id: 119, name: 'MSVC' }, { id: 120, name: 'MSVC 19' }], crypters: [{ id: 7, name: 'UPX' }] } as never;
    const s = changeSummary(meta, item({ new: { ...t, compiler: 120, crypter: 7 }, changed: ['crypter', 'compiler'] }));
    expect(s.fields).toBe('컴파일러 · 크립터');
    expect(s.values).toBe('MSVC → MSVC 19 · 0 → UPX');
  });
});
