// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({ getSamplePatterns: vi.fn() }));
vi.mock('../services/sampleService', () => svc);
const nav = vi.hoisted(() => ({ goTo: vi.fn() }));
vi.mock('../utils/goTo', () => nav);

import { EvidencePatterns, patternUrl, tachyonLinks, tachyonUrl } from './EvidencePatterns';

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

  it('tachyon counts per kind open the pattern app Tachyon tab with this md5', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...zero, hdb: 1, tachyon: { ppe: 1, pe: 2 } });
    render(<EvidencePatterns md5={MD5} />);
    const pe = await screen.findByRole('button', { name: /T·PE\s*2/ });
    // 패턴 앱 탭 순서 — PE 다음 PPE
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons.indexOf(pe.textContent)).toBeLessThan(buttons.findIndex((t) => t?.startsWith('T·PPE')));
    fireEvent.click(pe);
    expect(nav.goTo).toHaveBeenCalledWith(`/pattern/tachyon?kind=pe&md5=${MD5}`);
    fireEvent.click(screen.getByRole('button', { name: /T·PPE\s*1/ }));
    expect(nav.goTo).toHaveBeenLastCalledWith(`/pattern/tachyon?kind=ppe&md5=${MD5}`);
  });

  it('only tachyon patterns still shows the counts, without the Photon all-tab button', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...zero, tachyon: { script: 3 } });
    render(<EvidencePatterns md5={MD5} />);
    expect(await screen.findByRole('button', { name: /T·Script\s*3/ })).toBeInTheDocument();
    expect(screen.queryByText('이 파일이 근거인 패턴 · 예외 키 없음')).toBeNull();
    expect(screen.queryByRole('button', { name: '전체 탭에서 보기' })).toBeNull();
  });

  it('tachyon null says the tachyon lookup failed', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...zero, mdb: 1, tachyon: null });
    render(<EvidencePatterns md5={MD5} />);
    expect(await screen.findByText('tachyon 조회 실패')).toBeInTheDocument();
    svc.getSamplePatterns.mockResolvedValue({ ...zero, tachyon: null });
    render(<EvidencePatterns md5={'e'.repeat(32)} />);
    expect(await screen.findByText('(tachyon 조회 실패)')).toBeInTheDocument();
  });

  it('tachyon helpers', () => {
    expect(tachyonUrl(MD5, 'p2e')).toBe(`/pattern/tachyon?kind=p2e&md5=${MD5}`);
    expect(tachyonLinks({})).toEqual([]);
    expect(tachyonLinks(undefined)).toEqual([]);
    expect(tachyonLinks({ binary: 1, unknown: 4, pe: 0 })).toEqual([{ kind: 'binary', label: 'T·Binary', count: 1 }]);
  });
});
