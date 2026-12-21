import { Chips } from '@common/components/Chips';
import { Chip } from '@common/components/StatusBadge';
import { useThemeStore } from '@common/stores/themeStore';
import { Note } from '../../components/ui';
import { useStat } from '../hooks/useStat';
import { getMeta, getSummary, getTrend } from '../services/statsService';
import type { View } from '../types/stats';
import { formatCount, formatRange, formatRatio, formatWindow } from '../utils/format';
import { isActiveFailure } from '../utils/meta';
import { VIEWS, toApiView } from '../utils/view';
import { KpiCard, KpiRow } from './KpiCard';

interface PageHeaderProps {
  view: View;
  onViewChange: (v: View) => void;
}

/** "2026-12-21T05:20:11" → "2026-12-21 05:20" */
function jobTime(iso: string | null | undefined): string {
  return iso ? iso.replace('T', ' ').slice(0, 16) : '';
}

/**
 * 세 화면 공통 위쪽 — 기간 카드 한 줄(왼쪽 "기간" + 칩 · 기간 글, 오른쪽 집계 시각) · 집계 실패 띠 · 숫자 칸 6개.
 * SampleLayout 본문(세로 flex, 16px 간격)에 바로 놓인다.
 */
export function PageHeader({ view, onViewChange }: PageHeaderProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const apiView = toApiView(view);
  const rising = view === 'rising';
  const isTotal = apiView === 'total';

  const period = useStat(() => getSummary(apiView), [apiView]);
  // 전체 보기면 기간 값이 곧 전체 누적이라 따로 부르지 않는다 (같은 호출 두 번 → 하나가 늦으면 "—" 로 남던 문제)
  const total = useStat(() => (isTotal ? Promise.resolve(null) : getSummary('total')), [isTotal]);
  const meta = useStat(getMeta, []);
  const trendWindow = useStat(() => (rising ? getTrend('source', { limit: 1 }) : Promise.resolve(null)), [rising]);

  const periodText = rising
    ? trendWindow.data
      ? formatWindow(trendWindow.data.window)
      : ''
    : period.data
      ? formatRange(view, period.data.range, meta.data?.hourly_last_ok)
      : '';
  const p = period.data;
  const m = meta.data;
  // 오늘 보기는 매시 집계 시각, 나머지는 일일 집계 시각
  const jobText = m
    ? view === 'today'
      ? m.hourly_last_ok
        ? `매시 집계 ${jobTime(m.hourly_last_ok)}`
        : ''
      : m.daily_last_ok
        ? `일일 집계 ${jobTime(m.daily_last_ok)} · 오늘 보기는 매시 집계`
        : ''
    : '';
  const failed = m?.last_failed && isActiveFailure(m) ? m.last_failed : null;
  const totalSamples = isTotal ? p?.total_samples : total.data?.total_samples;
  const totalLoading = isTotal ? period.loading : total.loading;

  return (
    <>
      <div
        style={{
          flex: 'none',
          minHeight: '48px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px 10px',
          padding: '8px 16px',
          boxSizing: 'border-box',
          background: c.surface,
          border: `1px solid ${c.border}`,
          borderRadius: theme.radius.lg,
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted }}>기간</span>
        <span data-guide="stats-view" style={{ display: 'inline-flex' }}>
          <Chips options={VIEWS} value={view} onChange={onViewChange} ariaLabel="기간" />
        </span>
        <span style={{ marginLeft: '6px', fontSize: theme.fontSize.base, fontWeight: 600, color: c.text, fontVariantNumeric: 'tabular-nums' }}>{periodText}</span>
        {rising && <Chip title="급상승이 없는 숫자 · 차트는 주간 값을 보입니다">숫자 칸 · 추이는 주간 기준</Chip>}
        <span style={{ flex: 1 }} />
        {jobText && <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted }}>{jobText}</span>}
      </div>
      {failed && (
        <Note tone="warning" style={{ flex: 'none' }}>
          최근 집계 실패: {failed.job} {jobTime(failed.finished_at)} — 마지막으로 성공한 집계 값을 보여 줍니다.
        </Note>
      )}
      <KpiRow columns={6}>
        <KpiCard label="전체 샘플" value={formatCount(totalSamples)} loading={totalLoading} />
        <KpiCard label="기간 등록" value={formatCount(p?.registered)} loading={period.loading} />
        <KpiCard label="Black 비율" value={formatRatio(p?.black_ratio)} loading={period.loading} />
        <KpiCard label="미진단" value={formatCount(p?.undetected)} loading={period.loading} />
        <KpiCard label="전 벤더 일치" value={formatCount(p?.all_detected)} loading={period.loading} />
        <KpiCard label="전 벤더 미탐" value={formatCount(p?.none_detected)} loading={period.loading} />
      </KpiRow>
    </>
  );
}
