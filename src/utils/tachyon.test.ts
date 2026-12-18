import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { BUSY, TOO_SLOW, countText, defaultRange, isWhiteRow, shortMd5, tErrorText, tachyonRowKey, toApiParams, toQ } from './tachyon';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const httpError = (status: number, detail?: unknown) =>
  new AxiosError('x', 'ERR', undefined, undefined, { status, data: { detail }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } });

describe('tachyon 검색어 (toQ)', () => {
  it('keeps prefixed input as is', () => {
    expect(toQ(' diagname:Trojan/W64.Agent ')).toBe('diagname:Trojan/W64.Agent');
    expect(toQ(`hash:${A};${B}, 3rdname:generic`)).toBe(`hash:${A};${B}, 3rdname:generic`);
    expect(toQ('3RDNAME:Generic')).toBe('3RDNAME:Generic');
  });
  it('treats input without a prefix as hashes', () => {
    expect(toQ(A)).toBe(`hash:${A}`);
    expect(toQ(`${A}\n${B}, `)).toBe(`hash:${A};${B}`);
  });
  it('empty is no condition', () => {
    expect(toQ('   ')).toBeUndefined();
  });
});

describe('tachyon 조건 · 문구', () => {
  it('default range is yesterday ~ today', () => {
    expect(defaultRange(new Date(2026, 0, 1))).toEqual({ from: '2025-12-31', to: '2026-01-01' });
  });
  it('api params drop empty values', () => {
    expect(toApiParams({ q: 'hash:x', state: 0, date_from: '2026-12-17', date_to: '2026-12-18' })).toEqual({
      q: 'hash:x', state: 0, date_from: '2026-12-17', date_to: '2026-12-18',
    });
    expect(toApiParams({})).toEqual({});
  });
  it('408 too_slow and 429 busy have fixed texts', () => {
    expect(tErrorText(httpError(408, 'too_slow'))).toBe(TOO_SLOW);
    expect(TOO_SLOW).toBe('조건이 넓어 50초 안에 끝나지 않았습니다. 조건을 좁혀 주세요.');
    expect(tErrorText(httpError(504))).toBe(TOO_SLOW);
    expect(tErrorText(httpError(429, 'busy'))).toBe(BUSY);
    expect(BUSY).toBe('지금 검색이 몰려 있습니다. 잠시 뒤 다시 시도해 주세요.');
    expect(tErrorText(httpError(422, 'hash 는 MD5(32자리 16진수)로 넣어 주세요'))).toBe('hash 는 MD5(32자리 16진수)로 넣어 주세요');
  });
  it('count text', () => {
    expect(countText(null)).toBeNull();
    expect(countText('failed')).toBe('?');
    expect(countText({ total: null, total_capped: false, snapshot_idx: 1 })).toBe('?');
    expect(countText({ total: 10000, total_capped: true, snapshot_idx: 1 })).toBe('10,000+');
    expect(countText({ total: 37, total_capped: false, snapshot_idx: 1 })).toBe('37');
  });
  it('short md5 for the table', () => {
    expect(shortMd5(A)).toBe('aaaaaaaaaaaa…');
    expect(shortMd5('abc')).toBe('abc');
  });
});

describe('tachyon 줄 키 · 화이트 줄', () => {
  it('white rows get their own key even with the same id as a tachyon row', () => {
    const t = { pool_kind: 'tachyon', id: 7, patterns: [] };
    const w = { pool_kind: 'white', id: 7, patterns: [] };
    expect(isWhiteRow(w)).toBe(true);
    expect(isWhiteRow(t)).toBe(false);
    expect(isWhiteRow({})).toBe(false); // 예전 응답 = tachyon
    expect(tachyonRowKey(w)).toBe('white:7');
    expect(tachyonRowKey(t)).toBe('7|');
  });
});
