import type { ReactNode } from 'react';
import { useThemeStore } from '@common/stores/themeStore';
import { formatCount } from '../utils/format';

export interface RankRow {
  key: string | number;
  label: string;
  /** 올렸을 때 보일 긴 이름 (예: 로케일 나라 이름) */
  title?: string;
  value: number;
}

interface RankBarsProps {
  rows: RankRow[];
  /** 목록 밖 합 — 막대 없이 아래 "기타 n건" */
  others?: number;
  /** 이름 칸 폭 */
  labelWidth?: number;
  /** 숫자 칸 폭 */
  valueWidth?: number;
  /** 줄을 누르면 (예: 포맷 고르기) */
  onSelect?: (key: string | number) => void;
  selectedKey?: string | number | null;
}

/** 상위 n 개만 보이고 나머지는 기타에 더한다 — API 응답(그리고 CSV)은 그대로, 화면 줄 수만 맞춘다 */
export function foldRows(rows: RankRow[], others: number, show?: number): { rows: RankRow[]; others: number } {
  if (show == null || rows.length <= show) return { rows, others };
  return { rows: rows.slice(0, show), others: others + rows.slice(show).reduce((s, r) => s + r.value, 0) };
}

/** 순위 막대 (목업 rank) — 이름 · 얇은 막대(primary 한 색) · 숫자(오른쪽 정렬), 아래 기타 n건 */
export function RankBars({ rows, others = 0, labelWidth = 140, valueWidth = 64, onSelect, selectedKey }: RankBarsProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const columns = `${labelWidth}px minmax(0, 1fr) ${valueWidth}px`;

  const line = (r: RankRow): ReactNode => {
    const selected = selectedKey != null && r.key === selectedKey;
    const inner = (
      <>
        <span
          title={r.title ?? r.label}
          style={{
            color: selected ? c.primarySoftText : c.textSecondary,
            fontWeight: selected ? 600 : 400,
            textAlign: 'right',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {r.label}
        </span>
        <span aria-hidden style={{ height: '10px', background: c.borderSubtle, borderRadius: '2px', overflow: 'hidden' }}>
          <span style={{ display: 'block', height: '100%', width: `${Math.max(0.5, (r.value / max) * 100)}%`, background: c.primary, borderRadius: '2px' }} />
        </span>
        <span style={{ color: c.text, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{formatCount(r.value)}</span>
      </>
    );
    const rowStyle = {
      display: 'grid',
      gridTemplateColumns: columns,
      alignItems: 'center',
      gap: '10px',
      height: '20px',
      fontSize: theme.fontSize.sm,
    } as const;
    if (!onSelect) {
      return (
        <div key={r.key} style={rowStyle}>
          {inner}
        </div>
      );
    }
    return (
      <button
        key={r.key}
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(r.key)}
        style={{
          ...rowStyle,
          width: '100%',
          padding: '0 4px',
          margin: '0 -4px',
          boxSizing: 'content-box',
          border: 0,
          borderRadius: theme.radius.sm,
          background: selected ? c.primarySoft : 'transparent',
          fontFamily: theme.fontFamily,
          cursor: 'pointer',
        }}
      >
        {inner}
      </button>
    );
  };

  return (
    <div style={{ padding: '10px 16px 12px', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
      {rows.map(line)}
      {others > 0 && (
        <div style={{ fontSize: theme.fontSize.sm, color: c.textMuted, textAlign: 'right', marginTop: '2px' }}>기타 {formatCount(others)}건</div>
      )}
    </div>
  );
}
