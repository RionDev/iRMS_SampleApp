// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./EChart', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./EChart')>();
  return { ...actual, EChart: () => <div data-testid="echart" /> };
});
const saveBlob = vi.fn();
vi.mock('../../utils/format', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/format')>();
  return { ...actual, saveBlob: (...args: unknown[]) => saveBlob(...args) };
});
let granted = new Set<string>();
vi.mock('@common/hooks/useAuth', () => ({ useAppAccess: () => undefined }));
vi.mock('@common/hooks/useFeatures', () => ({
  useFeatures: () => ({ can: (k: string) => granted.has(k), loaded: true, features: [] }),
}));
vi.mock('../../components/SampleLayout', () => ({ SampleLayout: ({ children }: { children: unknown }) => <>{children}</> }));
vi.mock('./PageHeader', () => ({ PageHeader: () => null }));

import { ChartCard } from './ChartCard';
import { StatsCsvContext } from './CardCsv';
import { RankCard } from './RankCard';
import { StatsLayout } from './StatsLayout';

const list = (items: { id: number; name: string; count: number }[], others = 0) => ({
  view: 'week' as const,
  range: { from: '2026-12-12', to: '2026-12-18' },
  computed_at: null,
  items,
  others,
});

const trend = {
  kind: 'source' as const,
  computed_date: '2026-12-18',
  window: null,
  rising: [{ id: 1, name: 'VirusTotal', rank: 1, cur_count: 30, prev_count: 10, growth_pct: 200 }],
  new: [{ id: 2, name: '허니팟', rank: 1, cur_count: 15, prev_count: 0, growth_pct: null }],
};

/** saveBlob 으로 넘어간 [CSV 글, 파일 이름] */
async function saved(): Promise<[string, string]> {
  expect(saveBlob).toHaveBeenCalledTimes(1);
  const [blob, name] = saveBlob.mock.calls[0] as [Blob, string];
  // 바이트 그대로 읽는다 — readAsText 는 BOM 을 떼어 버린다
  const bytes = await new Promise<ArrayBuffer>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.readAsArrayBuffer(blob);
  });
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  return [text, name];
}

describe('통계 카드 CSV', () => {
  beforeEach(() => {
    saveBlob.mockReset();
    vi.setSystemTime(new Date(2026, 11, 18, 9, 0, 0));
  });

  it('CSV 권한 문맥이 없으면 버튼이 없다', async () => {
    render(<RankCard title="t" view="week" fetchList={vi.fn().mockResolvedValue(list([{ id: 1, name: 'A', count: 1 }]))} fetchTrend={vi.fn()} />);
    await screen.findByTestId('echart');
    expect(screen.queryByRole('button', { name: /CSV/ })).not.toBeInTheDocument();
  });

  it('로딩 중엔 꺼져 있다가, 누르면 지금 보이는 값 그대로 받는다 (BE 다시 안 부름)', async () => {
    const fetchList = vi.fn().mockResolvedValue(list([{ id: 1, name: 'A', count: 3 }, { id: 2, name: 'B', count: 7 }], 5));
    render(
      <StatsCsvContext.Provider value={{ page: '유입', view: 'week' }}>
        <RankCard title="source 별 유입" view="week" fetchList={fetchList} fetchTrend={vi.fn()} />
      </StatsCsvContext.Provider>,
    );
    const btn = screen.getByRole('button', { name: 'source 별 유입 CSV 받기' });
    expect(btn).toBeDisabled();
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);
    const [text, name] = await saved();
    expect(name).toBe('유입_source별유입_주간_2026-12-18.csv');
    expect(text).toBe('\uFEFF이름,건수\r\nB,7\r\nA,3\r\n기타,5\r\n');
    expect(fetchList).toHaveBeenCalledTimes(1);
  });

  it('급상승 보기: 고른 탭(신규 등장) 표를 받고, 카드 안 선택 값이 파일 이름에 들어간다', async () => {
    render(
      <StatsCsvContext.Provider value={{ page: '진단', view: 'rising' }}>
        <RankCard title="tag 별" view="rising" csvLabel="CVE" fetchList={vi.fn()} fetchTrend={vi.fn().mockResolvedValue(trend)} />
      </StatsCsvContext.Provider>,
    );
    await screen.findByText('VirusTotal');
    fireEvent.click(screen.getByRole('button', { name: /신규 등장/ }));
    await screen.findByText('허니팟');
    fireEvent.click(screen.getByRole('button', { name: 'tag 별 CSV 받기' }));
    const [text, name] = await saved();
    expect(name).toBe('진단_tag별_CVE_급상승_2026-12-18.csv');
    expect(text).toBe('\uFEFF목록,순위,이름,전주,이번 주,증가율\r\n신규 등장,1,허니팟,0,15,신규\r\n');
  });

  it('CSV 버튼은 기존 조작 맨 끝에 붙는다', () => {
    render(
      <StatsCsvContext.Provider value={{ page: '유입', view: 'week' }}>
        <ChartCard title="t" controls={<button type="button">수</button>}>
          본문
        </ChartCard>
      </StatsCsvContext.Provider>,
    );
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(['수', 'CSV']);
  });

  it.each([
    [['stats', 'export_csv'], true],
    [['stats'], false],
  ])('권한 %j → CSV 버튼 %s', (keys, shown) => {
    granted = new Set(keys);
    render(
      <MemoryRouter initialEntries={['/stats/inflow?view=week']}>
        <StatsLayout title="유입">{() => <ChartCard title="일일 유입">본문</ChartCard>}</StatsLayout>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: '일일 유입 CSV 받기' }) !== null).toBe(shown);
  });
});
