// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({
  listTachyonSamples: vi.fn(),
  countTachyonSamples: vi.fn(),
  getTachyonMeta: vi.fn(),
  downloadTachyonSample: vi.fn(),
  downloadSample: vi.fn(),
  extractErrorDetail: vi.fn(),
}));
vi.mock('../services/sampleService', () => svc);
const perms = vi.hoisted(() => ({ keys: new Set<string>() }));
vi.mock('@common/hooks/useAuth', () => ({ useAppAccess: () => undefined }));
vi.mock('@common/hooks/useFeatures', () => ({
  useFeatures: () => ({ can: (k: string) => perms.keys.has(k), loaded: true, features: [] }),
}));
vi.mock('../components/SampleLayout', () => ({
  SampleLayout: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));
vi.mock('../components/SampleDetailPanel', () => ({
  DOWNLOAD_ERROR_LABEL: { file_missing: '저장소에 파일이 없어요. 저장 서버에서 지워졌거나 옮겨졌어요.' },
}));
const saver = vi.hoisted(() => ({ saveBlob: vi.fn() }));
vi.mock('../utils/format', async (orig) => ({ ...(await orig<typeof import('../utils/format')>()), saveBlob: saver.saveBlob }));

import { defaultRange } from '../utils/tachyon';
import { TACHYON_OVERHEAD, TachyonPage } from './TachyonPage';

// 쪽 크기 고르기 없이 화면 높이에 맞춘다 (정한 B) — jsdom 창 높이로 계산한 줄 수
const SIZE = () => Math.max(5, Math.floor((window.innerHeight - TACHYON_OVERHEAD) / 40));

const MD5 = '6c05a1b2c3d4e5f60718293a4b5c6d7e';
const row = (id: number, extra = {}) => ({
  id, md5: MD5, file_size: 766976, state: 1, state_name: '패턴연동', locale_idx: 7, locale_name: 'US', third_idx: 2,
  third_vendor: 'Kaspersky', third_name: 'HEUR:Trojan.Win32.Generic', binary_type: 0, binary_type_name: null,
  register_date: '2026-12-17', sample_register_date: '2026-12-17', diagname: 'Trojan/W64.Agent.766976',
  patterns: [{ kind: 'pe', id: 9485000, sub_type: 1, release_state: 1, release_name: '등록(유효)', diagname: 'Trojan/W64.Agent.766976', register_date: '2026-12-17', exception_desc: null }],
  ...extra,
});
const page = (items: unknown[], extra = {}) => ({ items, next_cursor: null, has_more: false, total: null, total_capped: false, snapshot_idx: 495793253, ...extra });
const httpError = (status: number, detail: string) =>
  new AxiosError('x', 'ERR', undefined, undefined, { status, data: { detail }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } });

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/tachyon']}>
      <TachyonPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  perms.keys = new Set(['search', 'download']);
  svc.getTachyonMeta.mockResolvedValue({ states: [{ value: 0, name: '샘플보관' }, { value: 1, name: '패턴연동' }], locales: [{ id: 3, name: 'CN' }, { id: 7, name: 'US' }] });
  svc.listTachyonSamples.mockResolvedValue(page([row(495625505)], { has_more: true, next_cursor: 'c1' }));
  svc.countTachyonSamples.mockResolvedValue({ total: 10000, total_capped: true, snapshot_idx: 495793253 });
  svc.downloadTachyonSample.mockResolvedValue(new Blob(['zip']));
  svc.downloadSample.mockResolvedValue(new Blob(['zip']));
});

describe('Tachyon 샘플 검색', () => {
  it('searches yesterday ~ today first, shows rows and the capped count separately', async () => {
    renderPage();
    const { from, to } = defaultRange();
    await waitFor(() =>
      expect(svc.listTachyonSamples).toHaveBeenCalledWith({ q: undefined, state: undefined, locale: undefined, date_from: from, date_to: to }, undefined, undefined, SIZE()),
    );
    // MD5 는 32자 전체 (자르지 않음) + 복사
    expect(await screen.findByTitle(MD5)).toHaveTextContent(MD5);
    expect(screen.getByTitle('MD5 복사')).toBeInTheDocument();
    expect(screen.getAllByText('Trojan/W64.Agent.766976').length).toBeGreaterThan(0);
    expect(screen.getByText('Kaspersky')).toBeInTheDocument();
    // 상태 배지 · 패턴 종류 꼬리표
    expect(within(screen.getByRole('table')).getByText('패턴연동')).toBeInTheDocument();
    expect(screen.getByText('PE')).toBeInTheDocument();
    expect(await screen.findByText('10,000+')).toBeInTheDocument();
    expect(screen.getByText(/약/)).toBeInTheDocument();
    expect(svc.countTachyonSamples).toHaveBeenCalledWith(expect.objectContaining({ date_from: from }), 495793253);
    expect(screen.getByText(/^등록일 최신순/)).toBeInTheDocument();
    expect(screen.queryByLabelText('쪽 크기')).toBeNull();
    // 이전 · 다음 — 커서로 넘긴다
    fireEvent.click(screen.getByRole('button', { name: '다음 쪽' }));
    await waitFor(() => expect(svc.listTachyonSamples).toHaveBeenLastCalledWith(expect.anything(), 'c1', 495793253, SIZE()));
    expect(svc.countTachyonSamples).toHaveBeenCalledTimes(1);
  });

  it('sends conditions: state, locale, all dates, prefix-less hash (page size fits the screen)', async () => {
    renderPage();
    await screen.findByTitle(MD5);
    await screen.findByRole('option', { name: 'CN' });
    fireEvent.change(screen.getByLabelText('샘플 상태'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Locale'), { target: { value: '3' } });
    fireEvent.click(screen.getByLabelText('전체 날짜'));
    fireEvent.change(screen.getByLabelText('검색어'), { target: { value: MD5 } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    await waitFor(() =>
      expect(svc.listTachyonSamples).toHaveBeenLastCalledWith({ q: `hash:${MD5}`, state: 0, locale: 3, date_from: undefined, date_to: undefined }, undefined, undefined, SIZE()),
    );
  });

  it('hides Locale when the list is empty, does not count when the first page has everything', async () => {
    svc.getTachyonMeta.mockResolvedValue({ states: [], locales: [] });
    svc.listTachyonSamples.mockResolvedValue(page([row(1), row(2, { md5: 'f'.repeat(32) })]));
    renderPage();
    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(screen.queryByLabelText('Locale')).toBeNull();
    expect(svc.countTachyonSamples).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '다음 쪽' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '이전 쪽' })).toBeDisabled();
  });

  it('408 too_slow shows the 50 seconds banner above the table', async () => {
    svc.listTachyonSamples.mockRejectedValue(httpError(408, 'too_slow'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('조건이 넓어 50초 안에 끝나지 않았습니다. 조건을 좁혀 주세요.');
    expect(screen.getByText('결과 없음')).toBeInTheDocument();
  });

  it('empty result shows a one-line hint instead of four letters', async () => {
    svc.listTachyonSamples.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('조건에 맞는 tachyon 샘플이 없습니다.')).toBeInTheDocument();
    expect(screen.getByText('기간을 넓히거나 전체 날짜를 켜 보세요. 진단명은 일부만 넣어도 찾습니다.')).toBeInTheDocument();
  });

  it('429 busy shows the busy banner', async () => {
    svc.listTachyonSamples.mockRejectedValue(httpError(429, 'busy'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('지금 검색이 몰려 있습니다. 잠시 뒤 다시 시도해 주세요.');
  });

  it('count timeout says it could not count', async () => {
    svc.countTachyonSamples.mockResolvedValue({ total: null, total_capped: false, snapshot_idx: 1 });
    renderPage();
    expect(await screen.findByText('건수를 세지 못했습니다')).toBeInTheDocument();
  });

  it('downloads <md5>.zip, failure shows the reason', async () => {
    renderPage();
    const tr = (await screen.findByTitle(MD5)).closest('tr')!;
    fireEvent.click(within(tr).getByRole('button', { name: '받기' }));
    await waitFor(() => expect(saver.saveBlob).toHaveBeenCalledWith(expect.any(Blob), `${MD5}.zip`));
    expect(svc.downloadTachyonSample).toHaveBeenCalledWith(495625505);

    svc.downloadTachyonSample.mockRejectedValue(httpError(404, 'file_missing'));
    svc.extractErrorDetail.mockResolvedValue('file_missing');
    fireEvent.click(within(tr).getByRole('button', { name: '받기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('저장소에 파일이 없어요');
  });

  it('no download button without the download feature, no search without the search feature', async () => {
    perms.keys = new Set(['search']);
    const { unmount } = renderPage();
    await screen.findByTitle(MD5);
    expect(screen.queryByRole('button', { name: '받기' })).toBeNull();
    unmount();
    perms.keys = new Set();
    svc.listTachyonSamples.mockClear();
    renderPage();
    expect(screen.getByText('샘플 검색 권한이 없습니다. 관리자에게 문의하세요.')).toBeInTheDocument();
    expect(svc.listTachyonSamples).not.toHaveBeenCalled();
  });

  it('hash search: white rows after tachyon rows get the 화이트 chip, blank cells, and download via the sample download (pool=white)', async () => {
    const WMD5 = 'ab'.repeat(16);
    const white = {
      pool_kind: 'white', id: 77, md5: WMD5, file_size: 654, state: null, state_name: null, locale_idx: null, locale_name: null,
      third_idx: null, third_vendor: null, third_name: null, binary_type: null, binary_type_name: null, register_date: null,
      sample_register_date: null, diagname: null, patterns: [],
    };
    // 같은 id 의 tachyon 줄과 화이트 줄 — 키 · 받는 중 표시가 섞이지 않아야 한다
    svc.listTachyonSamples.mockResolvedValue(page([row(77, { pool_kind: 'tachyon' }), white]));
    renderPage();
    const tr = (await screen.findByTitle(WMD5)).closest('tr')!;
    expect(within(tr).getByText('화이트').closest('[data-pool]')).toHaveAttribute('data-pool', 'white');
    expect(within(tr).getAllByText('—').length).toBeGreaterThanOrEqual(5);
    expect(within(tr).queryByText('없음')).toBeNull();
    expect(screen.getAllByText('화이트')).toHaveLength(1);
    fireEvent.click(within(tr).getByRole('button', { name: '받기' }));
    await waitFor(() => expect(saver.saveBlob).toHaveBeenCalledWith(expect.any(Blob), `${WMD5}.zip`));
    expect(svc.downloadSample).toHaveBeenCalledWith({ hash: WMD5, pool: 'white', id: 77 });
    expect(svc.downloadTachyonSample).not.toHaveBeenCalled();
  });

  it('state 1 (pattern linked): pattern rows, a row without an evidence sample survives nulls and cannot be downloaded', async () => {
    const pat = { kind: 'pe', id: 9484999, sub_type: 1, release_state: 1, release_name: '패턴등록(유효패턴)', diagname: 'Trojan/W64.Agent.1', register_date: '2026-12-18', exception_desc: null };
    const empty = {
      id: null, md5: null, file_size: null, state: null, state_name: null, locale_idx: null, locale_name: null, third_idx: null,
      third_vendor: null, third_name: null, binary_type: null, binary_type_name: null, register_date: '2026-12-18', sample_register_date: null,
      diagname: 'Trojan/W64.Agent.1', patterns: [pat],
    };
    renderPage();
    await screen.findByTitle(MD5);
    await screen.findByRole('option', { name: '패턴연동' });
    // 같은 샘플이 패턴마다 한 줄 — 줄 키가 겹치지 않아야 한다
    svc.listTachyonSamples.mockResolvedValue(page([
      empty,
      row(495625505, { register_date: '2026-12-18', patterns: [{ ...pat, id: 1 }] }),
      row(495625505, { register_date: '2026-12-18', patterns: [{ ...pat, id: 2 }] }),
    ]));
    fireEvent.change(screen.getByLabelText('샘플 상태'), { target: { value: '1' } });
    expect(screen.getByLabelText('패턴 등록일 시작')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    expect(await screen.findByText('근거 샘플 없음')).toBeInTheDocument();
    expect(screen.getByText(/^패턴 등록일 최신순/)).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: '패턴 등록일' })).toBeInTheDocument();
    expect(screen.getAllByTitle(MD5)).toHaveLength(2);
    const emptyRow = screen.getByText('근거 샘플 없음').closest('tr')!;
    expect(within(emptyRow).getByRole('button', { name: '받기' })).toBeDisabled();
    expect(svc.listTachyonSamples).toHaveBeenLastCalledWith(expect.objectContaining({ state: 1 }), undefined, undefined, SIZE());
  });
});
