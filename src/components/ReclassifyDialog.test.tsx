// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({
  previewReclassify: vi.fn(),
  applyReclassify: vi.fn(),
  loadTypeMeta: vi.fn(),
}));
vi.mock('../services/registerService', () => svc);
vi.mock('@common/hooks/useFeatures', () => ({ useFeatures: () => ({ can: () => true, loaded: true }) }));

import { ReclassifyAction, ReclassifyDialog } from './ReclassifyDialog';

const t = { format: 2, category: 1, spectype: 1, compiler: 119, linker: 5, library: 0, crypter: 0, overlay: 0, resource: 0 };
const meta = { compilers: [{ id: 119, name: 'MSVC' }, { id: 120, name: 'MSVC 19' }], formats: [{ id: 2, name: 'PE32' }] };
const row = (id: number, o: object = {}) => ({
  pool_kind: 'malware',
  id,
  md5: String(id).padStart(32, '0'),
  pool: 'gray',
  current: t,
  new: t,
  changed: [],
  reason: null,
  detail: '',
  ...o,
});

describe('ReclassifyDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.loadTypeMeta.mockResolvedValue(meta);
  });

  it('한 줄 — 9칸 지금 | 새 값, 바뀐 칸 강조, 적용 뒤 onApplied', async () => {
    svc.previewReclassify.mockResolvedValue([row(1, { new: { ...t, compiler: 120 }, changed: ['compiler'] })]);
    svc.applyReclassify.mockResolvedValue([{ pool_kind: 'malware', id: 1, ok: true, detail: '' }]);
    const onApplied = vi.fn();
    const onClose = vi.fn();
    render(<ReclassifyDialog refs={[{ pool_kind: 'malware', id: 1 }]} title="타입 다시 판정" onClose={onClose} onApplied={onApplied} />);
    expect(await screen.findByText('MSVC 19')).toBeInTheDocument();
    expect(screen.getByText('세부 타입')).toBeInTheDocument();
    expect(screen.getByText('MSVC 19').closest('tr')).toHaveAttribute('data-changed', 'true');
    expect(screen.getByText(/바뀌는 칸 1개/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus(); // 첫 포커스는 취소
    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(svc.applyReclassify).toHaveBeenCalledWith([{ pool_kind: 'malware', id: 1, type: { ...t, compiler: 120 } }]);
    expect(onClose).toHaveBeenCalled();
  });

  it('이유가 있으면 문구 · 적용 버튼 끔', async () => {
    svc.previewReclassify.mockResolvedValue([row(1, { reason: 'file_missing', new: null })]);
    render(<ReclassifyDialog refs={[{ pool_kind: 'exception', id: 1 }]} title="x" onClose={vi.fn()} />);
    expect(await screen.findByText(/저장소에 파일이 없습니다/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled();
  });

  it('여러 줄 — 5개씩 차례로 미리보기, 바뀌는 줄만 체크해 적용', async () => {
    const refs = Array.from({ length: 7 }, (_, i) => ({ pool_kind: 'malware' as const, id: i + 1 }));
    svc.previewReclassify.mockImplementation(async (part: { id: number }[]) =>
      part.map((r) => (r.id === 2 ? row(2, { new: { ...t, compiler: 120 }, changed: ['compiler'] }) : row(r.id))),
    );
    svc.applyReclassify.mockResolvedValue([{ pool_kind: 'malware', id: 2, ok: true, detail: '' }]);
    render(<ReclassifyDialog refs={refs} title="x" onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('button', { name: '적용 (1)' })).toBeEnabled());
    expect(svc.previewReclassify).toHaveBeenCalledTimes(2);
    expect(svc.previewReclassify.mock.calls[0][0]).toHaveLength(5);
    expect(svc.previewReclassify.mock.calls[1][0]).toHaveLength(2);
    // 지금 → 새 값 (새 값은 굵게)
    expect(screen.getByText('MSVC 19').closest('td')).toHaveTextContent('MSVC → MSVC 19');
    expect(screen.getAllByText('바뀌는 칸 없음')).toHaveLength(6);
    // 머리 체크 — 바뀌는 줄 모두 끄고 다시 켬
    fireEvent.click(screen.getByRole('checkbox', { name: '바뀌는 줄 모두 적용' }));
    expect(screen.getByRole('button', { name: '적용 (0)' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: '바뀌는 줄 모두 적용' }));
    fireEvent.click(screen.getByRole('button', { name: '적용 (1)' }));
    await waitFor(() => expect(svc.applyReclassify).toHaveBeenCalledTimes(1));
    expect(svc.applyReclassify.mock.calls[0][0]).toEqual([{ pool_kind: 'malware', id: 2, type: { ...t, compiler: 120 } }]);
  });
});

describe('ReclassifyAction', () => {
  it('고른 줄 중 악성 · 예외만 센다, 화이트만이면 꺼짐', () => {
    const s = (id: number, pool_kind: string) => ({ id, pool_kind }) as never;
    const { rerender } = render(<ReclassifyAction selected={[s(1, 'malware'), s(2, 'white'), s(3, 'exception')]} />);
    expect(screen.getByRole('button', { name: '타입 다시 판정 (2)' })).toBeEnabled();
    rerender(<ReclassifyAction selected={[s(2, 'white')]} />);
    expect(screen.getByRole('button', { name: '타입 다시 판정' })).toBeDisabled();
  });
});
