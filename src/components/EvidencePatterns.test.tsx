// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({ getSamplePatterns: vi.fn() }));
vi.mock('../services/sampleService', () => svc);
const nav = vi.hoisted(() => ({ goTo: vi.fn() }));
vi.mock('../utils/goTo', () => nav);

import { EvidencePatterns, patternUrl } from './EvidencePatterns';

const MD5 = 'd4e35a0dfcad3fc54a11d885df349f9a';
const base = { md5: MD5, hdb: null, hsb: null, ihb: null, mdb: null, ldb: null, cluster_id: null, except_ihb: null, except_mdb: null };

describe('EvidencePatterns', () => {
  beforeEach(() => vi.clearAllMocks());

  it('malware: kind links with counts move this tab to the pattern kind tab, button to 전체', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...base, pool_kind: 'malware', id: 80000001, hdb: 1, hsb: 0, ihb: 0, mdb: 3, ldb: 1, cluster_id: 50003300 });
    const target = { hash: MD5, pool: 'malware' as const, id: 80000001 };
    render(<EvidencePatterns target={target} />);
    expect(screen.getByText('이 샘플이 근거인 패턴')).toBeInTheDocument();
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /MDB\s*3/ }));
    expect(nav.goTo).toHaveBeenCalledWith(`/pattern/?kind=mdb&sample=${MD5}`);
    expect(screen.queryByRole('button', { name: /HSB/ })).toBeNull(); // 0 개는 안 보임
    expect(screen.getByText('(속한 클러스터 50003300)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '전체 탭에서 보기' }));
    expect(nav.goTo).toHaveBeenLastCalledWith(`/pattern/?sample=${MD5}`);
    expect(svc.getSamplePatterns).toHaveBeenCalledWith(target);
  });

  it('white: except key links go to the IHB · MDB tabs', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...base, pool_kind: 'white', id: 2, except_ihb: 0, except_mdb: 2 });
    render(<EvidencePatterns target={{ hash: MD5, pool: 'white', id: 2 }} />);
    expect(screen.getByText('이 샘플이 근거인 예외 키')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /MDB 예외 키\s*2/ }));
    expect(nav.goTo).toHaveBeenCalledWith(`/pattern/?kind=mdb&sample=${MD5}`);
  });

  it('zero says no evidence patterns', async () => {
    svc.getSamplePatterns.mockResolvedValue({ ...base, pool_kind: 'malware', id: 1, hdb: 0, hsb: 0, ihb: 0, mdb: 0, ldb: 0 });
    render(<EvidencePatterns target={{ hash: MD5, pool: 'malware', id: 1 }} />);
    expect(await screen.findByText('이 샘플이 근거인 패턴 없음')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '전체 탭에서 보기' })).toBeNull();
  });

  it('url helper', () => {
    expect(patternUrl(MD5, 'ihb')).toBe(`/pattern/?kind=ihb&sample=${MD5}`);
  });
});
