// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DOWNLOAD_ERROR_LABEL } from '../components/SampleDetailPanel';
import { failureText } from '../components/ExportActions';
import { failedTotal, parseFailedHeader } from './sampleService';

describe('받기 실패 구분 (목업 tachyon v3 ⑤)', () => {
  it('단건 — 파일 없음 · 연결 실패 문구를 나눈다', () => {
    expect(DOWNLOAD_ERROR_LABEL.file_missing).toBe('저장소에 파일이 없어요. 저장 서버에서 지워졌거나 옮겨졌어요.');
    expect(DOWNLOAD_ERROR_LABEL.fetch_failed).toBe('저장소에 연결하지 못했어요. 잠시 뒤 다시 받아 주세요.');
    expect(DOWNLOAD_ERROR_LABEL.not_stored).toBeTruthy();
  });

  it('묶음 — X-Download-Failed 헤더를 이유별 개수로', () => {
    const f = parseFailedHeader('file_missing=3,fetch_failed=0,not_stored=1,not_found=2');
    expect(f).toEqual({ file_missing: 3, fetch_failed: 0, not_stored: 1, other: 2 });
    expect(failedTotal(f)).toBe(6);
    expect(failureText(f)).toBe('파일 없음 3 · 연결 실패 0 · 보관 안 됨 1 · 그 밖 2');
    expect(failureText(parseFailedHeader('file_missing=3,fetch_failed=0,not_stored=1'))).toBe('파일 없음 3 · 연결 실패 0 · 보관 안 됨 1');
    expect(failedTotal(parseFailedHeader(undefined))).toBe(0);
  });
});
