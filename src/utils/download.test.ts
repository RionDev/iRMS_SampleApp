import { describe, expect, it } from 'vitest';
import type { SampleSummary } from '../types/sample';
import { keepNewest } from './download';

function sample(id: number, register_date: string): SampleSummary {
  return {
    id,
    sha256: null,
    md5: id.toString(16).padStart(32, '0'),
    ssdeep: null,
    file_size: 1,
    pool: null,
    format: null,
    category: null,
    spectype: null,
    compiler: null,
    linker: null,
    library: null,
    crypter: null,
    overlay: null,
    resource: null,
    detect_count: null,
    total_count: null,
    detect_ratio: null,
    locale: null,
    source: null,
    tags: [],
    labels: [],
    register_date,
    storage_status: 'Stored',
  };
}

describe('keepNewest', () => {
  it('한도 이하면 그대로 (순서 유지)', () => {
    const items = [sample(1, '2026-01-02 00:00:00'), sample(2, '2026-01-01 00:00:00')];
    expect(keepNewest(items, 2)).toBe(items);
  });

  it('한도를 넘으면 등록일 오래된 것부터 버린다', () => {
    const items = [
      sample(1, '2026-03-01 00:00:00'),
      sample(2, '2026-01-01 00:00:00'),
      sample(3, '2026-05-01 00:00:00'),
      sample(4, '2026-02-01 00:00:00'),
    ];
    expect(keepNewest(items, 2).map((s) => s.id)).toEqual([3, 1]);
  });

  it('등록일이 같으면 id 가 작은(먼저 들어온) 쪽을 버린다', () => {
    const items = [
      sample(5, '2026-01-01 00:00:00'),
      sample(9, '2026-01-01 00:00:00'),
      sample(7, '2026-01-01 00:00:00'),
    ];
    expect(keepNewest(items, 2).map((s) => s.id)).toEqual([9, 7]);
  });

  it('250개 → 최신 200개', () => {
    const items = Array.from({ length: 250 }, (_, i) =>
      sample(i + 1, `2026-01-01 00:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`),
    );
    const kept = keepNewest(items, 200);
    expect(kept).toHaveLength(200);
    expect(Math.min(...kept.map((s) => s.id))).toBe(51);
  });
});
