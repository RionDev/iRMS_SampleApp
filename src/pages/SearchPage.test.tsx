// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({
  getFilterMeta: vi.fn(),
  getSamples: vi.fn(),
  multiSearch: vi.fn(),
}));
vi.mock('../services/sampleService', () => svc);
vi.mock('@common/hooks/useAuth', () => ({ useAppAccess: () => undefined }));
vi.mock('@common/hooks/useFeatures', () => ({
  useFeatures: () => ({ can: () => true, loaded: true, features: [] }),
}));
vi.mock('../components/SampleLayout', () => ({
  SampleLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../components/SampleDetailPanel', () => ({
  SampleDetailPanel: ({ target }: { target: { hash: string; pool: string; id: number } }) => (
    <div data-testid="detail">{`${target.pool}:${target.id}:${target.hash}`}</div>
  ),
}));

import { SearchPage } from './SearchPage';

const MD5 = 'd4e35a0dfcad3fc54a11d885df349f9a';
const SHA = '1890edb9ac96f29cc129b9d8a082325f0d6a0f897290ad4234f84f11f8bef4b4';
const sample = (md5: string, sha256: string | null, pool_kind = 'malware', id = 1) => ({ id, md5, sha256, pool_kind, tags: [], labels: [] });
const page = (items: unknown[]) => ({ items, next_cursor: null, has_more: false, total: items.length, snapshot_idx: 1 });

function Where() {
  return <span data-testid="search">{useLocation().search}</span>;
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SearchPage />
      <Where />
    </MemoryRouter>,
  );
}

describe('SearchPage ?hash= (패턴 앱 "샘플 앱에서 보기")', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getFilterMeta.mockReturnValue(new Promise(() => undefined));
    svc.getSamples.mockImplementation((q: { q?: string }) =>
      Promise.resolve(q.q ? page([sample(MD5, SHA)]) : page([sample('a'.repeat(32), null), sample('b'.repeat(32), null)])),
    );
  });

  it('searches the hash, opens the detail when exactly one, and clears the address', async () => {
    renderAt(`/?hash=${MD5.toUpperCase()}`);
    expect(await screen.findByTestId('detail')).toHaveTextContent(SHA);
    expect(svc.getSamples).toHaveBeenCalledWith(expect.objectContaining({ q: MD5 }), undefined, undefined, expect.any(Number));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent(/^$/));
  });

  it('does not open the detail when nothing is found', async () => {
    svc.getSamples.mockResolvedValue(page([]));
    renderAt(`/?hash=${MD5}`);
    await waitFor(() => expect(svc.getSamples).toHaveBeenCalledWith(expect.objectContaining({ q: MD5 }), undefined, undefined, expect.any(Number)));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('detail')).toBeNull();
  });

  it('ignores a malformed hash', async () => {
    renderAt('/?hash=nothex');
    await waitFor(() => expect(svc.getSamples).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent(/^$/));
    expect(svc.getSamples.mock.calls.every((c) => !c[0].q)).toBe(true);
    expect(screen.queryByTestId('detail')).toBeNull();
  });
});

describe('SearchPage 풀 (악성 · 예외 · 화이트)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getFilterMeta.mockReturnValue(new Promise(() => undefined));
  });

  it('?hash= with the same md5 in several pools opens the malware row', async () => {
    svc.getSamples.mockResolvedValue(page([
      { ...sample(MD5, SHA, 'malware', 80000001), pool: 'Black' },
      { ...sample(MD5, SHA, 'exception', 24), pool: '예외' },
      { ...sample(MD5, null, 'white', 2), pool: '화이트' },
      { ...sample(MD5, null, 'white', 3), pool: '화이트' },
    ]));
    renderAt(`/?hash=${MD5}`);
    expect(await screen.findByTestId('detail')).toHaveTextContent(`malware:80000001:${SHA}`);
  });

  it('shows a pool tag per row and opens exactly the clicked white row', async () => {
    svc.getSamples.mockResolvedValue(page([
      { ...sample(MD5, null, 'white', 2), pool: '화이트' },
      { ...sample(MD5, null, 'white', 3), pool: '화이트' },
      { ...sample(MD5, SHA, 'exception', 24), pool: '예외' },
    ]));
    renderAt('/');
    const tags = await screen.findAllByText('화이트');
    expect(tags).toHaveLength(2);
    expect(screen.getByText('예외')).toBeInTheDocument();
    screen.getAllByRole('row')[2].click();
    expect(await screen.findByTestId('detail')).toHaveTextContent(`white:3:${MD5}`);
  });
});

describe('SearchPage 결과 줄 · 칸 머리 체크 · 못 찾은 해시 상자', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getFilterMeta.mockReturnValue(new Promise(() => undefined));
  });

  it('칸 머리 체크로 이 쪽 전체를 고르고, 결과 줄에 고른 수 · 풀기가 보인다', async () => {
    svc.getSamples.mockResolvedValue(page([sample('a'.repeat(32), null, 'malware', 1), sample('b'.repeat(32), null, 'malware', 2)]));
    renderAt('/');
    await screen.findByText('a'.repeat(32));
    expect(screen.getByText('검색어 없음 · 최근 등록순')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: '모두 고르기' }));
    expect(screen.getByText(/고른/)).toHaveTextContent('고른 2건');
    expect(screen.getByRole('button', { name: /타입 다시 판정 \(2\)/ })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: '풀기' }));
    expect(screen.queryByText(/고른 \d+건/)).toBeNull();
  });

  it('해시를 여러 개 넣으면 찾음 · 못 찾음을 결과 줄에, 못 찾은 해시를 표 아래 상자에 보인다', async () => {
    svc.getSamples.mockResolvedValue(page([]));
    const miss = 'c'.repeat(32);
    svc.multiSearch.mockResolvedValue({ matched: [{ ...sample(MD5, SHA), pool: 'Black' }], unmatched: [miss] });
    renderAt('/');
    fireEvent.change(screen.getByRole('textbox', { name: '검색어' }), { target: { value: `${MD5} ${miss}` } });
    fireEvent.submit(screen.getByRole('search'));
    expect(await screen.findByText('못 찾은 해시', { exact: false })).toHaveTextContent('못 찾은 해시 1개');
    expect(svc.multiSearch).toHaveBeenCalledWith([MD5, miss]);
    expect(screen.getByText(miss)).toBeInTheDocument();
    expect(screen.getByText(/^찾음/)).toHaveTextContent('찾음 1 · 못 찾음 1');
    fireEvent.click(screen.getByRole('button', { name: '접기' }));
    expect(screen.queryByText(miss)).toBeNull();
  });
});
