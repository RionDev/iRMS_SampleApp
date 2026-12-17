import { useMemo } from 'react';
import { BaseTable, type TableColumn } from '@common/components/BaseTable';
import { useThemeStore } from '@common/stores/themeStore';
import type { SampleSummary } from '../types/sample';
import { detectionColor, flagEmoji, formatDate, formatSize } from '../utils/format';
import { POOL_LABEL, poolKind, sampleKey } from '../utils/pool';
import { CopyButton } from './CopyButton';
import { TagBadge } from './TagBadge';

export { sampleKey };

/** 풀 꼬리표 색 (목업 ① — Black · Gray · 예외 · 화이트). [배경, 글자, 테두리] 라이트/다크 */
const POOL_TONES: Record<string, { light: [string, string, string]; dark: [string, string, string] }> = {
  black: { light: ['#18181b', '#ffffff', '#18181b'], dark: ['#27272a', '#f4f4f5', '#52525b'] },
  gray: { light: ['#e5e7eb', '#374151', '#d1d5db'], dark: ['#374151', '#e5e7eb', '#4b5563'] },
  exception: { light: ['#fff7ed', '#c2410c', '#fdba74'], dark: ['#431407', '#fdba74', '#9a3412'] },
  white: { light: ['#ffffff', '#334155', '#cbd5e1'], dark: ['#0f172a', '#e2e8f0', '#475569'] },
};

/** 풀 꼬리표 — 악성은 BE 풀 이름(Black · Gray), 예외 · 화이트는 풀 종류로 */
export function PoolTag({ sample }: { sample: Pick<SampleSummary, 'pool' | 'pool_kind'> }) {
  const { theme, isDarkMode } = useThemeStore();
  const kind = poolKind(sample);
  const label = kind === 'malware' ? sample.pool : (sample.pool ?? POOL_LABEL[kind]);
  if (!label) return <span style={{ color: theme.colors.textMuted }}>-</span>;
  const tone = POOL_TONES[kind === 'malware' ? label.toLowerCase() : kind];
  const [bg, fg, bd] = tone ? (isDarkMode ? tone.dark : tone.light) : [theme.colors.surfaceMuted, theme.colors.text, theme.colors.border];
  return (
    <span
      data-pool={kind}
      style={{
        display: 'inline-block',
        minWidth: '38px',
        padding: '1px 7px',
        borderRadius: theme.radius.sm,
        fontSize: theme.fontSize.xs,
        fontWeight: 700,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        background: bg,
        color: fg,
        border: `1px solid ${bd}`,
      }}
    >
      {label}
    </span>
  );
}

/** 체크박스 선택 지원 (멀티 검색 배치 다운로드용) */
export interface SampleSelection {
  /** 선택 키: 풀 + 풀 안 id (sampleKey) — 같은 md5 가 여러 풀이어도 줄마다 따로 */
  selected: Set<string>;
  onToggle: (sample: SampleSummary) => void;
  onToggleAll: () => void;
  allSelected: boolean;
}

interface SampleTableProps {
  items: SampleSummary[];
  onSelect?: (sample: SampleSummary) => void;
  selection?: SampleSelection;
  /** 로케일 국명 → 알파-2 코드 (meta/filters 기반) — 국기 표시에 사용 */
  localeCodes?: Map<string, string>;
  /** 태그 뱃지 클릭 → 해당 태그로 검색 */
  onTagClick?: (tag: string) => void;
}

const MAX_VISIBLE_TAGS = 2;

export function SampleTable({
  items,
  onSelect,
  selection,
  localeCodes,
  onTagClick,
}: SampleTableProps) {
  const { theme } = useThemeStore();

  const columns = useMemo<TableColumn<SampleSummary>[]>(() => {
    const cols: TableColumn<SampleSummary>[] = [];

    if (selection) {
      cols.push({
        key: 'select',
        label: '',
        cellStyle: { width: '36px', padding: '0 8px' },
        render: (s) => (
          <input
            type="checkbox"
            checked={selection.selected.has(sampleKey(s))}
            onChange={() => selection.onToggle(s)}
            onClick={(e) => e.stopPropagation()}
            style={{ cursor: 'pointer' }}
          />
        ),
      });
    }

    cols.push(
      {
        key: 'pool',
        label: '풀',
        cellStyle: { width: '56px' },
        render: (s) => <PoolTag sample={s} />,
      },
      {
        key: 'hash',
        label: 'MD5',
        cellStyle: { textAlign: 'left', width: '280px' },
        render: (s) => (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span
              title={s.sha256 ? `SHA256: ${s.sha256}` : undefined}
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: theme.fontSize.sm,
                whiteSpace: 'nowrap',
              }}
            >
              {s.md5}
            </span>
            <CopyButton text={s.md5} />
          </span>
        ),
      },
      { key: 'size', label: '크기', render: (s) => formatSize(s.file_size) },
      { key: 'format', label: '포맷' },
      { key: 'category', label: '카테고리' },
      {
        key: 'spectype',
        label: '세부 타입',
        cellStyle: { textAlign: 'left' },
        render: (s) =>
          s.spectype ?? <span style={{ color: theme.colors.textMuted }}>-</span>,
      },
      {
        key: 'detections',
        label: '진단',
        render: (s) => (
          <span style={{ color: detectionColor(theme, s.detect_count, s.total_count), fontWeight: 700 }}>
            {s.detect_count ?? '-'}/{s.total_count ?? '-'}
          </span>
        ),
      },
      {
        key: 'ratio',
        label: '진단율',
        render: (s) => (
          <span style={{ color: detectionColor(theme, s.detect_count, s.total_count), fontWeight: 600 }}>
            {s.detect_ratio === null ? '-' : `${s.detect_ratio}%`}
          </span>
        ),
      },
      {
        key: 'locale',
        label: '로케일',
        cellStyle: { width: '56px' },
        render: (s) => {
          if (!s.locale) return <span style={{ color: theme.colors.textMuted }}>-</span>;
          const code = localeCodes?.get(s.locale) ?? s.locale;
          const flag = flagEmoji(code);
          if (flag) {
            return (
              <span title={`${s.locale} (${code.toUpperCase()})`} style={{ fontSize: '18px' }}>
                {flag}
              </span>
            );
          }
          // 코드가 없거나 '??'(Unknown) — 툴팁으로 국명 유지
          return (
            <span title={s.locale} style={{ color: theme.colors.textMuted }}>
              {/^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : '-'}
            </span>
          );
        },
      },
      {
        key: 'tags',
        label: '태그',
        render: (s) => {
          if (s.tags.length === 0) {
            return <span style={{ color: theme.colors.textMuted }}>-</span>;
          }
          const visible = s.tags.slice(0, MAX_VISIBLE_TAGS);
          const rest = s.tags.length - visible.length;
          return (
            <span
              title={s.tags.join(', ')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              {visible.map((tag) => (
                <TagBadge
                  key={tag}
                  onClick={onTagClick ? () => onTagClick(tag) : undefined}
                  title={onTagClick ? `"${tag}" 태그로 검색` : undefined}
                >
                  {tag}
                </TagBadge>
              ))}
              {rest > 0 && (
                <span style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.xs }}>
                  +{rest}
                </span>
              )}
            </span>
          );
        },
      },
      { key: 'register_date', label: '등록일', render: (s) => formatDate(s.register_date) },
    );

    return cols;
  }, [theme, selection, localeCodes, onTagClick]);

  return (
    <>
      {selection && items.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '0 8px 8px',
            fontSize: theme.fontSize.sm,
            color: theme.colors.textMuted,
          }}
        >
          <input
            type="checkbox"
            checked={selection.allSelected}
            onChange={selection.onToggleAll}
            style={{ cursor: 'pointer' }}
          />
          전체 선택/해제
        </div>
      )}
      <BaseTable
        items={items}
        columns={columns}
        onRowClick={onSelect}
        rowKey={sampleKey}
      />
    </>
  );
}
