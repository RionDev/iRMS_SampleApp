// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/statsService', () => ({
  getFormat: vi.fn(),
  getFormatCategory: vi.fn(),
  getFormatSpectype: vi.fn(),
  getTrend: vi.fn(),
}));

import * as svc from '../services/statsService';
import { FormatDrillCard } from './FormatDrillCard';

const dist = (items: { id: number; name: string; count: number }[]) => ({ view: 'week' as const, range: null, computed_at: null, items, others: 0 });
const HINT = '포맷을 왼쪽에서 누르거나 오른쪽 위에서 고르면 그 포맷의 file_category · file_spectype 이 열립니다.';

describe('FormatDrillCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(svc.getFormat).mockResolvedValue(dist([{ id: 1, name: 'PE32', count: 9 }, { id: 7, name: 'ELF', count: 2 }]));
    vi.mocked(svc.getFormatCategory).mockResolvedValue(dist([{ id: 3, name: 'Packer', count: 4 }]));
    vi.mocked(svc.getFormatSpectype).mockResolvedValue(dist([{ id: 4, name: 'UPX', count: 4 }]));
    vi.mocked(svc.getTrend).mockResolvedValue({
      kind: 'format',
      computed_date: '2026-09-27',
      window: { cur: { from: '2026-09-20', to: '2026-09-26' }, prev: { from: '2026-09-13', to: '2026-09-19' } },
      rising: [{ id: 2, name: 'PE64', rank: 1, cur_count: 13, prev_count: 5, growth_pct: 160 }],
      new: [],
    });
  });

  it('고르기 전 오른쪽은 급상승 표 + 안내, 포맷 줄을 누르면 그 포맷의 category·spectype, 전체 포맷으로 되돌림', async () => {
    render(<FormatDrillCard view="week" />);
    expect(await screen.findByText(HINT)).toBeInTheDocument();
    expect(await screen.findByText('PE64')).toBeInTheDocument();
    expect(screen.getByText('+160%')).toBeInTheDocument();
    expect(svc.getTrend).toHaveBeenCalledWith('format', { limit: 20 });

    fireEvent.click(await screen.findByRole('button', { name: /PE32/ }));
    await waitFor(() => expect(svc.getFormatCategory).toHaveBeenCalledWith(1, 'week'));
    expect(svc.getFormatSpectype).toHaveBeenCalledWith(1, 'week', 10);
    expect(await screen.findByText('PE32 — file_category')).toBeInTheDocument();
    expect(screen.getByText('PE32 — file_spectype')).toBeInTheDocument();
    expect(await screen.findByText('Packer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PE32/ })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(screen.getByRole('combobox', { name: '포맷' }), { target: { value: '' } });
    expect(await screen.findByText(HINT)).toBeInTheDocument();
  });

  it('급상승 모드: 선택 상자로 고르면 category·spectype 급상승', async () => {
    render(<FormatDrillCard view="rising" />);
    const select = await screen.findByRole('combobox', { name: '포맷' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'ELF' })).toBeInTheDocument());
    fireEvent.change(select, { target: { value: '7' } });
    await waitFor(() => expect(svc.getTrend).toHaveBeenCalledWith('category', { format: 7, limit: 20 }));
    expect(svc.getTrend).toHaveBeenCalledWith('spectype', { format: 7, limit: 20 });
    expect(svc.getTrend).toHaveBeenCalledWith('format', { limit: 20 });
  });
});
