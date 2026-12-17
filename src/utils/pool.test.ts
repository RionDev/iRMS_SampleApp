import { describe, expect, it } from 'vitest';
import { isDownloadable, sampleKey, sampleRef } from './pool';
import type { SampleSummary } from '../types/sample';

const s = (extra: Partial<SampleSummary>) => ({ id: 2, md5: 'a'.repeat(32), sha256: null, storage_status: null, ...extra }) as SampleSummary;

describe('pool utils', () => {
  it('keys by pool + id so the same md5 in pools never collides', () => {
    expect(sampleKey(s({ pool_kind: 'white' }))).toBe('white:2');
    expect(sampleKey(s({ pool_kind: 'exception' }))).toBe('exception:2');
    expect(sampleKey(s({}))).toBe('malware:2');
  });
  it('ref uses sha256 when present, else md5', () => {
    expect(sampleRef(s({ pool_kind: 'white' }))).toEqual({ hash: 'a'.repeat(32), pool: 'white', id: 2 });
    expect(sampleRef(s({ sha256: 'b'.repeat(64) })).hash).toBe('b'.repeat(64));
  });
  it('downloadable from BE, falls back to Stored', () => {
    expect(isDownloadable(s({ downloadable: true }))).toBe(true);
    expect(isDownloadable(s({ storage_status: 'Stored' }))).toBe(true);
    expect(isDownloadable(s({ downloadable: false, storage_status: 'Stored' }))).toBe(false);
  });
});
