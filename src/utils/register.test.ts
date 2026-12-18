import { describe, expect, it } from 'vitest';
import type { RegisterCurrent, RegisterFile } from '../types/register';
import { chipFor, continuesInPattern, patternExtractUrl, resultGroup, whiteUnknown } from './register';
import { typeName, typeSummary } from './typeNames';

const file = (current: Partial<RegisterCurrent> | null, status = 'ok'): RegisterFile => ({
  seq: 1,
  name: 'a.exe',
  size: 10,
  status,
  message: '',
  md5: 'a'.repeat(32),
  sha256: null,
  file_size: 10,
  type: null,
  type_fail: false,
  current: current ? { malware: null, exception: null, white: false, ...current } : null,
  result: null,
});
const black = { id: 1, pool: 'black', stored: true };
const gray = { id: 2, pool: 'gray', stored: true };

describe('chipFor — 목업 ③ 이미 있는 해시 처리 규칙', () => {
  it('Black 요청', () => {
    expect(chipFor('black', file({ malware: black })).label).toBe('이미 Black');
    expect(chipFor('black', file({ malware: gray }))).toMatchObject({ label: 'Gray→Black 승격', counts: true });
    expect(chipFor('black', file({}))).toMatchObject({ label: '새로 등록', counts: true });
  });
  it('Gray 요청 — Black 은 내리지 않는다', () => {
    expect(chipFor('gray', file({ malware: black }))).toMatchObject({ label: '이미 Black', counts: false });
    expect(chipFor('gray', file({ malware: gray })).label).toBe('이미 Gray');
  });
  it('악성 요청인데 화이트 표에 있으면 건너뜀', () => {
    expect(chipFor('black', file({ white: true }))).toMatchObject({ label: '화이트 — 건너뜀', counts: false });
    expect(chipFor('gray', file({ white: true })).tone).toBe('skip');
  });
  it('화이트 요청 — 예외 풀 · 이미 악성이면 그대로', () => {
    expect(chipFor('white', file({ exception: { id: 3 } })).label).toBe('이미 예외 풀');
    expect(chipFor('white', file({ malware: black }))).toMatchObject({ label: '이미 Black — 그대로', counts: false });
    expect(chipFor('white', file({ white: true }))).toMatchObject({ label: '새로 등록', counts: true });
  });
  it('추출 전 · 실패', () => {
    expect(chipFor('black', file(null, 'queued')).label).toBe('판정 중');
    expect(chipFor('black', file(null, 'fail')).label).toBe('추출 실패');
  });
  it('화이트 표를 못 읽으면 악성 요청에 알림', () => {
    expect(whiteUnknown('gray', file({ white: null }))).toBe(true);
    expect(whiteUnknown('white', file({ white: null }))).toBe(false);
  });
});

describe('등록 결과 · 패턴 앱 이어 하기', () => {
  it('결과 묶음', () => {
    expect(resultGroup('new')).toBe('ok');
    expect(resultGroup('promoted')).toBe('ok');
    expect(resultGroup('existing')).toBe('same');
    expect(resultGroup('white')).toBe('skip');
    expect(resultGroup('skipped')).toBe('skip');
    expect(resultGroup('failed')).toBe('fail');
  });
  it('Black + 시그니처 · 화이트 + 키 예외만 패턴 앱으로 이어진다', () => {
    expect(continuesInPattern('black', true, 'simple')).toBe(true);
    expect(continuesInPattern('black', false, 'except')).toBe(false);
    expect(continuesInPattern('white', false, 'except')).toBe(true);
    expect(continuesInPattern('white', true, 'simple')).toBe(false);
    expect(continuesInPattern('gray', true, 'except')).toBe(false);
    expect(patternExtractUrl('3f9c')).toBe('/pattern/tools/extract?job=3f9c');
  });
});

describe('typeName · typeSummary', () => {
  const meta = {
    formats: [{ id: 2, name: 'PE32' }],
    categories: [{ id: 1, name: 'EXE' }],
    spectypes: [{ id: 0, name: 'None' }],
    compilers: [{ id: 119, name: 'MSVC' }],
  } as never;
  it('사전 이름, 없으면 숫자', () => {
    expect(typeName(meta, 'format', 2)).toBe('PE32');
    expect(typeName(meta, 'linker', 5)).toBe('5');
    expect(typeName(null, 'format', null)).toBe('-');
  });
  it('요약은 포맷 · 카테고리 · 세부 타입 · 컴파일러 중 값 있는 것', () => {
    const t = { format: 2, category: 1, spectype: 0, compiler: 119, linker: 5, library: 0, crypter: 0, overlay: 0, resource: 0 };
    expect(typeSummary(meta, t)).toBe('PE32 · EXE · MSVC');
    expect(typeSummary(null, null)).toBe('-');
  });
});
