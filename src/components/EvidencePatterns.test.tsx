// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({ getSamplePatterns: vi.fn() }));
vi.mock('../services/sampleService', () => svc);
const nav = vi.hoisted(() => ({ goTo: vi.fn() }));
vi.mock('../utils/goTo', () => nav);

import { EvidencePatterns, patternUrl } from './EvidencePatterns';

const MD5 = 'd4e35a0dfcad3fc54a11d885df349f9a';
const zero = { md5: MD5, hdb: 0, hsb: 0, ihb: 0, mdb: 0, ldb: 0, cluster_id: null, except_ihb: 0, except_mdb: 0 };

describe('EvidencePatterns (이 파일(MD5)이 근거인 패턴 · 예외 키)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('patterns and exception keys of the MD5, each count moves this tab to that kind tab', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...zero, hdb: 1, mdb: 3, ldb: 1, cluster_id: 50003300, except_mdb: 2 });
    render(<EvidencePatterns md5={MD5} />);
    expect(screen.getByText('이 파일(MD5)이 근거인 패턴 · 예외 키')).toBeInTheDocument();
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /^MDB\s*3/ }));
    expect(nav.goTo).toHaveBeenCalledWith(`/pattern/?kind=mdb&sample=${MD5}`);
    fireEvent.click(screen.getByRole('button', { name: /MDB 예외 키\s*2/ }));
    expect(nav.goTo).toHaveBeenLastCalledWith(`/pattern/?kind=mdb&sample=${MD5}`);
    expect(screen.queryByRole('button', { name: /HSB/ })).toBeNull(); // 0 개는 안 보임
    expect(screen.queryByRole('button', { name: /IHB/ })).toBeNull();
    expect(screen.getByText('(속한 클러스터 50003300)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '전체 탭에서 보기' }));
    expect(nav.goTo).toHaveBeenLastCalledWith(`/pattern/?sample=${MD5}`);
    expect(svc.getSamplePatterns).toHaveBeenCalledWith(MD5);
  });

  it('zero says no evidence patterns or keys', async () => {
    svc.getSamplePatterns.mockResolvedValue(zero);
    render(<EvidencePatterns md5={MD5} />);
    expect(await screen.findByText('이 파일이 근거인 패턴 · 예외 키 없음')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '전체 탭에서 보기' })).toBeNull();
  });

  it('url helper', () => {
    expect(patternUrl(MD5, 'ihb')).toBe(`/pattern/?kind=ihb&sample=${MD5}`);
  });
});
