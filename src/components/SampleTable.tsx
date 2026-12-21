import { useMemo } from 'react';
import { BaseTable, type TableColumn } from '@common/components/BaseTable';
import { Chip } from '@common/components/StatusBadge';
import { useThemeStore } from '@common/stores/themeStore';
import type { SampleSummary } from '../types/sample';
import { detectionColor, formatDate, formatSize } from '../utils/format';
import { POOL_LABEL, poolKind, sampleKey } from '../utils/pool';
import { CopyButton } from './CopyButton';
import { TagBadge } from './TagBadge';
import { MONO, None } from './ui';

export { sampleKey };

/** 풀 꼬리표 — 악성은 BE 풀 이름(Black · Gray), 예외 · 화이트는 풀 종류로. 상태가 아니라 회색 꼬리표 (common Chip) */
export function PoolTag({ sample }: { sample: Pick<SampleSummary, 'pool' | 'pool_kind'> }) {
  const kind = poolKind(sample);
  const label = kind === 'malware' ? sample.pool : (sample.pool ?? POOL_LABEL[kind]);
  if (!label) return <None />;
  return (
    <span data-pool={kind} style={{ display: 'inline-flex', verticalAlign: 'middle' }}>
      <Chip>{label}</Chip>
    </span>
  );
}

/** 체크 고르기 — 쪽을 넘겨도 유지 (CSV · 파일 받기 · 타입 다시 판정 대상) */
export interface SampleSelection {
  /** 선택 키: 풀 + 풀 안 id (sampleKey) — 같은 md5 가 여러 풀이어도 줄마다 따로 */
  selected: Set<string>;
  onToggle: (sample: SampleSummary) => void;
  /** 칸 머리 체크 — 단일 검색은 이 쪽, 해시 여러 개 검색은 찾은 것 전체 */
  onToggleAll: () => void;
  allSelected: boolean;
}

interface SampleTableProps {
  items: SampleSummary[];
  onSelect?: (sample: SampleSummary) => void;
  selection?: SampleSelection;
  /** 로케일 국명 → 알파-2 코드 (meta/filters) — 칸에는 코드, 올리면 나라 이름 */
  localeCodes?: Map<string, string>;
  /** 태그 꼬리표 클릭 → 그 태그로 다시 검색 */
  onTagClick?: (tag: string) => void;
  /** 상세가 열려 있는 줄 (연한 파랑) */
  isSelected?: (sample: SampleSummary) => boolean;
}

/** 표 칸 폭 (목업 PH_COLS) — 태그 칸만 폭을 비워 남는 폭을 가져간다. MD5 는 복사 단추 자리만큼 넓힘 */
const W = {
  select: '40px',
  pool: '64px',
  md5: '276px',
  size: '88px',
  format: '72px',
  category: '84px',
  spectype: '96px',
  detect: '60px',
  ratio: '56px',
  locale: '60px',
  date: '140px',
};

/** 값이 없으면 흐린 "-" (빈 칸이 들쭉날쭉하지 않게) */
function textCell(v: string | null | undefined) {
  return v ? <span title={v}>{v}</span> : <None />;
}

export function SampleTable({ items, onSelect, selection, localeCodes, onTagClick, isSelected }: SampleTableProps) {
  const { theme } = useThemeStore();

  const columns = useMemo<TableColumn<SampleSummary>[]>(() => {
    const cols: TableColumn<SampleSummary>[] = [];
    const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

    if (selection) {
      cols.push({
        key: 'select',
        label: (
          <input
            type="checkbox"
            aria-label="모두 고르기"
            title="모두 고르기 / 풀기"
            checked={selection.allSelected}
            disabled={items.length === 0}
            onChange={selection.onToggleAll}
            style={{ cursor: 'pointer', margin: 0, verticalAlign: 'middle' }}
          />
        ),
        width: W.select,
        align: 'center',
        render: (s) => (
          <input
            type="checkbox"
            aria-label={`${s.md5} 고르기`}
            checked={selection.selected.has(sampleKey(s))}
            onChange={() => selection.onToggle(s)}
            onClick={stop}
            style={{ cursor: 'pointer', margin: 0, verticalAlign: 'middle' }}
          />
        ),
      });
    }

    cols.push(
      { key: 'pool', label: '풀', width: W.pool, render: (s) => <PoolTag sample={s} /> },
      {
        key: 'hash',
        label: 'MD5',
        width: W.md5,
        render: (s) => (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', maxWidth: '100%' }}>
            <span title={s.sha256 ? `SHA256: ${s.sha256}` : undefined} style={{ fontFamily: MONO, fontSize: '12px' }}>
              {s.md5}
            </span>
            <CopyButton text={s.md5} title="MD5 복사" />
          </span>
        ),
      },
      { key: 'size', label: '크기', width: W.size, align: 'right', muted: true, render: (s) => formatSize(s.file_size) },
      { key: 'format', label: '포맷', width: W.format, render: (s) => textCell(s.format) },
      { key: 'category', label: '카테고리', width: W.category, render: (s) => textCell(s.category) },
      { key: 'spectype', label: '세부 타입', width: W.spectype, render: (s) => textCell(s.spectype) },
      {
        key: 'detections',
        label: '진단',
        width: W.detect,
        align: 'right',
        render: (s) => (s.detect_count == null && s.total_count == null ? <None /> : `${s.detect_count ?? '-'}/${s.total_count ?? '-'}`),
      },
      {
        key: 'ratio',
        label: '진단율',
        width: W.ratio,
        align: 'right',
        render: (s) =>
          s.detect_ratio == null ? (
            <None />
          ) : (
            <span style={{ color: detectionColor(theme, s.detect_count, s.total_count), fontWeight: 600 }}>{s.detect_ratio}%</span>
          ),
      },
      {
        key: 'locale',
        label: '로케일',
        width: W.locale,
        render: (s) => {
          if (!s.locale) return <None />;
          const code = localeCodes?.get(s.locale) ?? s.locale;
          const short = /^[A-Za-z?]{2}$/.test(code) ? code.toUpperCase() : null;
          return short ? (
            <span title={s.locale} style={{ fontFamily: MONO, fontSize: '12px', color: short === '??' ? theme.colors.textMuted : undefined }}>
              {short}
            </span>
          ) : (
            <span title={s.locale}>{s.locale}</span>
          );
        },
      },
      {
        key: 'tags',
        label: '태그',
        render: (s) => {
          if (s.tags.length === 0) return <None />;
          const [first] = s.tags;
          const rest = s.tags.length - 1;
          return (
            <span title={s.tags.join(', ')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', maxWidth: '100%', minWidth: 0 }}>
              <TagBadge onClick={onTagClick ? () => onTagClick(first) : undefined} title={onTagClick ? `"${first}" 태그로 검색` : undefined}>
                {first}
              </TagBadge>
              {rest > 0 && <span style={{ flex: 'none', color: theme.colors.textMuted, fontSize: theme.fontSize.sm }}>+{rest}</span>}
            </span>
          );
        },
      },
      { key: 'register_date', label: '등록일', width: W.date, muted: true, render: (s) => formatDate(s.register_date) },
    );

    return cols;
  }, [theme, selection, localeCodes, onTagClick, items.length]);

  return <BaseTable items={items} columns={columns} onRowClick={onSelect} rowKey={sampleKey} isSelected={isSelected} stickyHeader />;
}
