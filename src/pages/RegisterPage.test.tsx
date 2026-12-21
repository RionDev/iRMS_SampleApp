// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({
  createRegisterJob: vi.fn(),
  getRegisterJob: vi.fn(),
  applyRegister: vi.fn(),
  loadTypeMeta: vi.fn(),
}));
vi.mock('../services/registerService', () => svc);
const perm = vi.hoisted(() => ({ pattern: true }));
vi.mock('@common/hooks/useFeatures', () => ({
  useFeatures: (app: string) => ({ can: () => (app === '/pattern' ? perm.pattern : true), loaded: true }),
}));
vi.mock('@common/hooks/useAuth', () => ({ useAppAccess: () => undefined }));
vi.mock('../components/SampleLayout', () => ({ SampleLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import { RegisterPage } from './RegisterPage';

const T = { format: 2, category: 1, spectype: 0, compiler: 119, linker: 5, library: 0, crypter: 0, overlay: 0, resource: 0 };
const f = (seq: number, current: object) => ({
  seq,
  name: `f${seq}.exe`,
  size: 1024,
  status: 'ok',
  message: '',
  md5: String(seq).repeat(32).slice(0, 32),
  sha256: null,
  file_size: 1024,
  type: T,
  type_fail: false,
  current: { malware: null, exception: null, white: false, ...current },
  result: null,
});
const job = (root: boolean) => ({
  job_id: 'job1',
  created_at: '2026-12-18T00:00:00',
  root,
  progress: { done: 2, total: 2 },
  files: [f(1, {}), f(2, { malware: { id: 9, pool: 'gray', stored: true } })],
});

function upload() {
  const input = screen.getByLabelText('올릴 파일');
  fireEvent.change(input, { target: { files: [new File(['a'], 'f1.exe'), new File(['b'], 'f2.exe')] } });
}

describe('RegisterPage (샘플 등록)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    perm.pattern = true;
    svc.loadTypeMeta.mockResolvedValue({ formats: [{ id: 2, name: 'PE32' }], categories: [{ id: 1, name: 'EXE' }], compilers: [{ id: 119, name: 'MSVC' }] });
  });

  it('Black + 시그니처 — root=true 로 올리고, 칩 · 등록 수 · 결과 · 패턴 앱 링크', async () => {
    svc.createRegisterJob.mockResolvedValue(job(true));
    svc.getRegisterJob.mockResolvedValue(job(true));
    svc.applyRegister.mockResolvedValue({
      job_id: 'job1',
      pool: 'black',
      items: [
        { seq: 1, name: 'f1.exe', md5: 'x', pool: 'black', kind: 'new', sample_id: 1, detail: 'black/2026/..', at: '' },
        { seq: 2, name: 'f2.exe', md5: 'y', pool: 'black', kind: 'failed', sample_id: null, detail: 'sftp 끊김', at: '' },
      ],
    });
    render(<RegisterPage />);
    // 처음 — 오른쪽은 빈 안내, 주 단추는 올려서 미리보기
    expect(screen.getByText('파일을 올리면 여기서 미리 봅니다.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /시그니처도 추출해서 등록/ })).toBeNull();
    upload();
    fireEvent.click(screen.getByRole('radio', { name: /Black/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /시그니처도 추출해서 등록/ }));
    fireEvent.click(screen.getByRole('button', { name: '올려서 미리보기' }));
    await waitFor(() => expect(svc.createRegisterJob).toHaveBeenCalled());
    expect(svc.createRegisterJob.mock.calls[0][0]).toHaveLength(2);
    expect(svc.createRegisterJob.mock.calls[0][1]).toBe(true);
    expect(await screen.findByText('새로 등록')).toBeInTheDocument();
    expect(screen.getByText('Gray→Black 승격')).toBeInTheDocument();
    expect(await screen.findAllByText('PE32 · EXE · MSVC')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '등록 (2)' }));
    await waitFor(() => expect(svc.applyRegister).toHaveBeenCalledWith('job1', 'black', [1, 2]));
    expect(await screen.findByRole('heading', { name: '4. 결과' })).toBeInTheDocument();
    expect(screen.getByText('성공 1 · 실패 1')).toBeInTheDocument();
    // 결과가 미리보기 자리를 바꾼다
    expect(screen.queryByRole('heading', { name: '3. 미리보기' })).toBeNull();
    expect(screen.getByText('sftp 끊김')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /패턴 앱에서 이어서 하기/ })).toHaveAttribute('href', '/pattern/tools/extract?job=job1');
  });

  it('Gray — root=false, 이미 Gray 는 등록 수에서 빠지고 링크 없음, 409 문구', async () => {
    svc.createRegisterJob.mockResolvedValue(job(false));
    const err = Object.assign(new Error('409'), { isAxiosError: true, response: { status: 409, data: { detail: '추출이나 예외 · 등록이 진행 중인 작업입니다' } } });
    svc.applyRegister.mockRejectedValue(err);
    render(<RegisterPage />);
    upload();
    fireEvent.click(screen.getByRole('button', { name: '올려서 미리보기' }));
    expect(await screen.findByText('이미 Gray')).toBeInTheDocument();
    expect(svc.createRegisterJob.mock.calls[0][1]).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '등록 (1)' }));
    expect(await screen.findByText(/진행 중인 작업입니다/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('화이트 + 키 예외인데 패턴 앱 권한이 없으면 링크 없음', async () => {
    perm.pattern = false;
    svc.createRegisterJob.mockResolvedValue(job(true));
    svc.applyRegister.mockResolvedValue({ job_id: 'job1', pool: 'white', items: [{ seq: 1, name: 'f1.exe', md5: 'x', pool: 'white', kind: 'new', sample_id: 3, detail: '', at: '' }] });
    render(<RegisterPage />);
    upload();
    fireEvent.click(screen.getByRole('radio', { name: /화이트/ }));
    fireEvent.click(screen.getByRole('radio', { name: /^키 추출해서 예외/ }));
    fireEvent.click(screen.getByRole('button', { name: '올려서 미리보기' }));
    expect(await screen.findByText('이미 Gray — 그대로')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '등록 (1)' }));
    expect(await screen.findByRole('heading', { name: '4. 결과' })).toBeInTheDocument();
    expect(screen.getByText('성공 1')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
