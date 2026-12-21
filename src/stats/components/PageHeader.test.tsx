// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/statsService', () => ({
  getSummary: vi.fn(),
  getMeta: vi.fn(),
  getTrend: vi.fn(),
}));

import * as svc from '../services/statsService';
import { PageHeader } from './PageHeader';

const summary = (view: string, registered: number) => ({
  view,
  range:
    view === 'total'
      ? null
      : view === 'today'
        ? { from: '2026-09-27', to: '2026-09-27' }
        : { from: '2026-09-20', to: '2026-09-26' },
  computed_at: null,
  total_samples: registered,
  registered,
  black_ratio: 0.5,
  undetected: 1,
  all_detected: 2,
  none_detected: 3,
});

describe('PageHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.setSystemTime(new Date('2026-09-27T12:00:00'));
    vi.mocked(svc.getSummary).mockImplementation(async (v) => summary(v, v === 'total' ? 9999 : 120) as never);
    vi.mocked(svc.getMeta).mockResolvedValue({
      hourly_last_ok: '2026-09-27T10:05:00',
      daily_last_ok: null,
      last_failed: { job: 'daily', finished_at: '2026-09-27T05:20:00', message: 'x' },
      lookups_loaded_at: null,
    });
    vi.mocked(svc.getTrend).mockResolvedValue({
      kind: 'source',
      computed_date: '2026-09-27',
      window: { cur: { from: '2026-09-20', to: '2026-09-26' }, prev: { from: '2026-09-13', to: '2026-09-19' } },
      rising: [],
      new: [],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('주간: 날짜만(매시 집계 시각 없음), 전체 샘플은 total 값, 실패 문구', async () => {
    render(<PageHeader view="week" onViewChange={() => undefined} />);
    expect(await screen.findByText('2026-09-20 ~ 09-26')).toBeInTheDocument();
    expect(await screen.findByText('9,999')).toBeInTheDocument();
    expect(await screen.findByText('120')).toBeInTheDocument();
    expect(await screen.findByText(/최근 집계 실패: daily 2026-09-27 05:20/)).toBeInTheDocument();
    expect(screen.queryByText(/매시 집계 2026/)).toBeNull();
    expect(svc.getTrend).not.toHaveBeenCalled();
  });

  it('주간: 오른쪽에 일일 집계 시각', async () => {
    vi.mocked(svc.getMeta).mockResolvedValue({
      hourly_last_ok: '2026-09-27T10:05:00',
      daily_last_ok: '2026-09-27T05:20:00',
      last_failed: null,
      lookups_loaded_at: null,
    });
    render(<PageHeader view="week" onViewChange={() => undefined} />);
    expect(await screen.findByText('일일 집계 2026-09-27 05:20 · 오늘 보기는 매시 집계')).toBeInTheDocument();
  });

  it('전체: 전체 샘플은 기간(전체) 값으로 채우고 total 을 따로 부르지 않는다', async () => {
    render(<PageHeader view="total" onViewChange={() => undefined} />);
    expect(await screen.findByText('전체 기간')).toBeInTheDocument();
    // 전체 샘플 · 기간 등록 두 칸 모두 9,999
    await waitFor(() => expect(screen.getAllByText('9,999')).toHaveLength(2));
    expect(svc.getSummary).toHaveBeenCalledTimes(1);
  });

  it('기간 칩을 누르면 onViewChange', async () => {
    const onViewChange = vi.fn();
    render(<PageHeader view="week" onViewChange={onViewChange} />);
    expect(screen.getByRole('button', { name: '주간' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '월간' }));
    expect(onViewChange).toHaveBeenCalledWith('month');
  });

  it('급상승: week 로 KPI 를 부르고 창 문구를 보여 준다', async () => {
    render(<PageHeader view="rising" onViewChange={() => undefined} />);
    expect(await screen.findByText('전주 09-13~09-19 · 이번 주 09-20~09-26')).toBeInTheDocument();
    await waitFor(() => expect(svc.getSummary).toHaveBeenCalledWith('week'));
    expect(svc.getTrend).toHaveBeenCalledWith('source', { limit: 1 });
  });

  it('meta 실패 시 집계 줄만 숨긴다', async () => {
    vi.mocked(svc.getMeta).mockRejectedValue(new Error('x'));
    render(<PageHeader view="week" onViewChange={() => undefined} />);
    expect(await screen.findByText('120')).toBeInTheDocument();
    expect(screen.queryByText(/집계/)).toBeNull();
  });

  it('hourly 실패가 hourly_last_ok 보다 오래됐으면 실패 문구를 숨긴다', async () => {
    vi.mocked(svc.getMeta).mockResolvedValue({
      hourly_last_ok: '2026-09-27T10:05:00',
      daily_last_ok: '2026-09-27T05:00:00',
      last_failed: { job: 'hourly', finished_at: '2026-09-27T09:00:00', message: 'x' },
      lookups_loaded_at: null,
    });
    render(<PageHeader view="today" onViewChange={() => undefined} />);
    expect(await screen.findByText('2026-09-27 00:00 ~ 10:05')).toBeInTheDocument();
    expect(screen.queryByText(/최근 집계 실패/)).toBeNull();
  });

  it('오늘: 마지막 매시 집계가 오늘이 아니면 날짜와 매시 집계 시각을 따로 보여 준다', async () => {
    vi.mocked(svc.getMeta).mockResolvedValue({
      hourly_last_ok: '2026-09-26T23:50:00',
      daily_last_ok: null,
      last_failed: null,
      lookups_loaded_at: null,
    });
    render(<PageHeader view="today" onViewChange={() => undefined} />);
    expect(await screen.findByText('오늘 (2026-09-27)')).toBeInTheDocument();
    expect(await screen.findByText('매시 집계 2026-09-26 23:50')).toBeInTheDocument();
  });
});
