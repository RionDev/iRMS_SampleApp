import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@common/components/Button';
import { Icon } from '@common/components/Icon';
import { Modal } from '@common/components/Modal';
import { SearchInput } from '@common/components/SearchInput';
import { useFeatures } from '@common/hooks/useFeatures';
import { useThemeStore } from '@common/stores/themeStore';
import { Feature, SAMPLE_APP } from '../features';
import { batchDownload, extractErrorDetail, failedTotal, getDiagnosesMap, parseFailedHeader, type BatchFailures } from '../services/sampleService';
import type { SampleSummary } from '../types/sample';
import {
  BATCH_DOWNLOAD_MAX,
  BATCH_DOWNLOAD_MAX_BYTES,
  BATCH_ZIP_PASSWORD,
} from '../types/sample';
import { CSV_COLUMNS, CSV_GROUPS, needsDiagnoses, samplesToCsv } from '../utils/csv';
import { keepNewest } from '../utils/download';
import { formatSize, saveBlob } from '../utils/format';
import { isDownloadable, poolKind, sampleHash, sampleRef } from '../utils/pool';
import { KV, MONO, Note } from './ui';

/** "검색 전체" 내보내기 상한 (100건 페이지 반복 조회) */
export const EXPORT_ALL_MAX = 5000;

/**
 * 결과 줄 단추 — CSV 내보내기 / 파일 받기(AES ZIP).
 * 단추를 누르면 창에서 범위 · 칸 · 파일 이름을 정한 뒤 실행한다.
 * 범위: 선택 항목 / 현재 목록, 검색을 한 경우(all 제공 시) 검색 전체까지.
 */
interface ExportAllSource {
  /** 검색 전체 건수 */
  total: number;
  /** 전체 결과 페이지 반복 조회 (EXPORT_ALL_MAX 상한) */
  fetchAll: () => Promise<SampleSummary[]>;
}

interface ExportActionsProps {
  /** 체크박스로 선택된 항목 (페이지 넘어 유지) */
  selected: SampleSummary[];
  /** 현재 목록 — 단일: 현재 페이지, 멀티: 일치 전체 */
  listItems: SampleSummary[];
  /** 현재 목록 라벨 (예: "현재 페이지", "일치 전체") */
  listLabel: string;
  /** 검색을 수행한 상태에서만 제공 — "검색 전체" 범위 활성화 */
  all?: ExportAllSource;
}

type Scope = 'selected' | 'list' | 'all';

/** 묶음 받기 실패 이유별 개수 — "파일 없음 3 · 연결 실패 0 · 보관 안 됨 1" (+ 그 밖) */
export function failureText(f: BatchFailures): string {
  const parts = [`파일 없음 ${f.file_missing}`, `연결 실패 ${f.fetch_failed}`, `보관 안 됨 ${f.not_stored}`];
  if (f.other) parts.push(`그 밖 ${f.other}`);
  return parts.join(' · ');
}

/** 받을 수 있는 줄 — 예외 · 화이트도 풀과 상관없이 같은 다운로드 권한으로 받는다 (BE downloadable) */
function isStored(s: SampleSummary): boolean {
  return isDownloadable(s);
}

/** 내려받기 그림 (common Icon 에 없어 직접) */
function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ display: 'block' }}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

/** 창 안 칸 묶음 — 이름(칸 위) + 내용 */
function Section({ label, children }: { label: ReactNode; children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: theme.fontSize.sm, color: theme.colors.textSecondary }}>{label}</div>
      {children}
    </div>
  );
}

/** 창 틀 — 본문(세로 간격 16) + 아래 선 · 단추 줄 */
function ExportDialog({ title, width, onClose, footer, children }: { title: string; width: number; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <Modal isOpen onClose={onClose} title={title} maxWidth={width + 48}>
      <div style={{ width: `min(${width}px, 80vw)`, display: 'flex', flexDirection: 'column', gap: '16px', color: theme.colors.text, fontSize: theme.fontSize.base }}>{children}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', borderTop: `1px solid ${theme.colors.border}`, marginTop: '20px', paddingTop: '16px' }}>
        {footer}
      </div>
    </Modal>
  );
}

/** 파일 이름 칸 + 확장자 */
function FileNameInput({ value, ext, onChange }: { value: string; ext: string; onChange: (v: string) => void }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <SearchInput aria-label="파일명" value={value} onChange={(e) => onChange(e.target.value)} style={{ flex: 1 }} />
      <span style={{ fontSize: theme.fontSize.base, color: theme.colors.textMuted }}>{ext}</span>
    </div>
  );
}

/** 범위 고르기 — 세 칸(이름 · 개수), 고른 칸은 체크 + 연한 파랑, 못 고르는 칸은 흐리게 */
function ScopeSegments({
  scope,
  onChange,
  selectedCount,
  listCount,
  listLabel,
  all,
}: {
  scope: Scope;
  onChange: (scope: Scope) => void;
  selectedCount: number;
  listCount: number;
  listLabel: string;
  all?: ExportAllSource;
}) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const allOverMax = (all?.total ?? 0) > EXPORT_ALL_MAX;

  const segments: { value: Scope; label: string; count: number | null; disabled: boolean; title?: string }[] = [
    { value: 'selected', label: '선택 항목', count: selectedCount, disabled: selectedCount === 0, title: selectedCount === 0 ? '표에서 체크한 샘플이 없습니다' : undefined },
    { value: 'list', label: listLabel, count: listCount, disabled: listCount === 0 },
    {
      value: 'all',
      label: '검색 전체',
      count: all ? all.total : null,
      disabled: !all || all.total === 0 || allOverMax,
      title: !all
        ? '검색어나 필터를 넣으면 고를 수 있습니다'
        : allOverMax
          ? `검색 전체는 최대 ${EXPORT_ALL_MAX.toLocaleString()}건까지 가능합니다 — 검색을 좁혀 주세요`
          : undefined,
    },
  ];

  return (
    <div role="radiogroup" aria-label="대상 범위" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', border: `1px solid ${c.border}`, borderRadius: theme.radius.md, overflow: 'hidden' }}>
      {segments.map((seg, i) => {
        const active = scope === seg.value;
        const fg = seg.disabled ? c.textMuted : active ? c.primarySoftText : c.textSecondary;
        return (
          <button
            key={seg.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={seg.disabled}
            title={seg.title}
            onClick={() => onChange(seg.value)}
            style={{
              padding: '8px 12px',
              border: 'none',
              borderLeft: i > 0 ? `1px solid ${c.border}` : 'none',
              background: active ? c.primarySoft : 'transparent',
              cursor: seg.disabled ? 'not-allowed' : 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '2px',
              fontFamily: theme.fontFamily,
              color: fg,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: theme.fontSize.sm, fontWeight: active ? 600 : 400 }}>
              {active && <Icon name="check" size={13} stroke={2.5} />}
              {seg.label}
            </span>
            <b style={{ fontSize: theme.fontSize.lg, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: seg.disabled ? c.textMuted : active ? c.primarySoftText : c.text }}>
              {seg.count === null ? '-' : seg.count.toLocaleString()}
            </b>
          </button>
        );
      })}
    </div>
  );
}

export function ExportActions({ selected, listItems, listLabel, all }: ExportActionsProps) {
  const { can } = useFeatures(SAMPLE_APP);
  const [csvOpen, setCsvOpen] = useState(false);
  const [zipOpen, setZipOpen] = useState(false);

  const canCsv = can(Feature.EXPORT_CSV);
  const canZip = can(Feature.DOWNLOAD);
  if (!canCsv && !canZip) return null;

  const hasAny = selected.length > 0 || listItems.length > 0 || (all?.total ?? 0) > 0;
  const defaultScope: Scope = selected.length > 0 ? 'selected' : listItems.length > 0 ? 'list' : 'all';
  const modalProps = { selected, listItems, listLabel, all, defaultScope };

  return (
    <span data-guide="sample-export" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
      {/* 기능 권한이 없는 단추는 숨긴다 (admin 앱 → 앱 상세 → 기능 권한) */}
      {canCsv && (
        <Button type="button" variant="secondary" size="sm" onClick={() => setCsvOpen(true)} disabled={!hasAny} title={hasAny ? undefined : '내보낼 결과가 없습니다'}>
          <DownloadIcon />
          CSV 내보내기
        </Button>
      )}
      {canZip && (
        <Button type="button" variant="secondary" size="sm" onClick={() => setZipOpen(true)} disabled={!hasAny} title={hasAny ? '샘플 파일(AES ZIP) 받기' : '내보낼 결과가 없습니다'}>
          <DownloadIcon />
          파일 받기
        </Button>
      )}

      {csvOpen && <CsvModal {...modalProps} onClose={() => setCsvOpen(false)} />}
      {zipOpen && <ZipModal {...modalProps} onClose={() => setZipOpen(false)} />}
    </span>
  );
}

interface ExportModalProps {
  selected: SampleSummary[];
  listItems: SampleSummary[];
  listLabel: string;
  all?: ExportAllSource;
  defaultScope: Scope;
  onClose: () => void;
}

/** 체크 + 글자 한 칸 */
function CheckLabel({ checked, onChange, children, title }: { checked: boolean; onChange: () => void; children: ReactNode; title?: string }) {
  const { theme } = useThemeStore();
  return (
    <label title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: theme.fontSize.sm, color: checked ? theme.colors.text : theme.colors.textMuted, whiteSpace: 'nowrap' }}>
      <input type="checkbox" checked={checked} onChange={onChange} style={{ margin: 0, cursor: 'pointer' }} />
      {children}
    </label>
  );
}

function CsvModal({ selected, listItems, listLabel, all, defaultScope, onClose }: ExportModalProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [scope, setScope] = useState<Scope>(defaultScope);
  const [keys, setKeys] = useState<Set<string>>(new Set(CSV_COLUMNS.map((col) => col.key)));
  const [filename, setFilename] = useState('samples');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const targetCount =
    scope === 'selected' ? selected.length : scope === 'list' ? listItems.length : (all?.total ?? 0);
  const allChecked = keys.size === CSV_COLUMNS.length;
  const canExport =
    keys.size > 0 &&
    targetCount > 0 &&
    (scope !== 'all' || (all !== undefined && all.total <= EXPORT_ALL_MAX));

  const toggleKey = (key: string) => {
    setKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleExport = async () => {
    if (!canExport || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const items =
        scope === 'selected' ? selected : scope === 'list' ? listItems : await all!.fetchAll();
      const keyList = Array.from(keys);
      // 진단명 컬럼이 있으면 대상 해시로 벌크 조회 (목록엔 없는 데이터)
      let diagnosesMap: Record<string, string> | undefined;
      if (needsDiagnoses(keyList)) {
        // 벤더 진단명은 악성 샘플에만 있다 (예외 · 화이트는 빈칸)
        const hashes = items.filter((s) => poolKind(s) === 'malware').map(sampleHash);
        diagnosesMap = hashes.length > 0 ? await getDiagnosesMap(hashes) : {};
      }
      const name = `${filename.trim() || 'samples'}.csv`;
      saveBlob(
        new Blob([samplesToCsv(items, keyList, diagnosesMap)], {
          type: 'text/csv;charset=utf-8',
        }),
        name,
      );
      onClose();
    } catch {
      setNotice('데이터 조회에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      setBusy(false);
    }
  };

  const linkStyle = {
    border: 'none',
    background: 'none',
    padding: 0,
    cursor: 'pointer',
    fontFamily: theme.fontFamily,
    fontSize: theme.fontSize.sm,
    color: c.primarySoftText,
  } as const;

  return (
    <ExportDialog
      title="CSV 내보내기"
      width={600}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} autoFocus>
            취소
          </Button>
          <Button onClick={handleExport} disabled={!canExport} busy={busy} busyLabel="내보내는 중...">
            {`내보내기 (${targetCount.toLocaleString()}건)`}
          </Button>
        </>
      }
    >
      <Section label="대상 범위">
        <ScopeSegments scope={scope} onChange={setScope} selectedCount={selected.length} listCount={listItems.length} listLabel={listLabel} all={all} />
      </Section>

      <Section
        label={
          <>
            컬럼
            <span style={{ color: c.textMuted, fontVariantNumeric: 'tabular-nums' }}>
              {keys.size} / {CSV_COLUMNS.length}
            </span>
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => setKeys(allChecked ? new Set() : new Set(CSV_COLUMNS.map((col) => col.key)))} style={linkStyle}>
              {allChecked ? '전체 해제' : '전체 선택'}
            </button>
          </>
        }
      >
        <div style={{ display: 'grid', gridTemplateColumns: '76px minmax(0, 1fr)', gap: '8px', alignItems: 'start' }}>
          {CSV_GROUPS.map((group) => {
            const cols = CSV_COLUMNS.filter((col) => col.group === group);
            const groupKeys = cols.map((col) => col.key);
            const allOn = groupKeys.every((k) => keys.has(k));
            return (
              <div key={group} style={{ display: 'contents' }}>
                <button
                  type="button"
                  onClick={() =>
                    setKeys((prev) => {
                      const next = new Set(prev);
                      groupKeys.forEach((k) => (allOn ? next.delete(k) : next.add(k)));
                      return next;
                    })
                  }
                  title={allOn ? `${group} 전체 해제` : `${group} 전체 선택`}
                  style={{ ...linkStyle, color: c.textMuted, textAlign: 'left', paddingTop: '1px' }}
                >
                  {group}
                </button>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
                  {cols.map((col) => (
                    <CheckLabel key={col.key} checked={keys.has(col.key)} onChange={() => toggleKey(col.key)}>
                      {col.label}
                    </CheckLabel>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section label="파일명">
        <FileNameInput value={filename} ext=".csv" onChange={setFilename} />
      </Section>

      {notice && <Note tone="danger">{notice}</Note>}
    </ExportDialog>
  );
}

function ZipModal({ selected, listItems, listLabel, all, defaultScope, onClose }: ExportModalProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [scope, setScope] = useState<Scope>(defaultScope);
  const [filename, setFilename] = useState('samples');
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // "검색 전체" 선택 시 즉시 전체 조회 — 파일 보관 수를 다른 범위처럼 M/N 으로 보여준다
  // (deps 는 scope 만 — 상태 갱신이 cleanup 을 유발해 결과가 버려지지 않도록)
  const [allItems, setAllItems] = useState<SampleSummary[] | null>(null);
  const [allLoading, setAllLoading] = useState(false);
  useEffect(() => {
    if (scope !== 'all' || !all || allItems !== null) return;
    let active = true;
    setAllLoading(true);
    all
      .fetchAll()
      .then((items) => {
        if (active) setAllItems(items);
      })
      .catch(() => {
        if (active) setNotice('검색 전체 조회에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      })
      .finally(() => {
        if (active) setAllLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  // 실제 파일이 보관(Stored)된 샘플만 다운로드 대상 — 아니면 파일 없는 ZIP 만 내려온다
  const target = scope === 'selected' ? selected : scope === 'list' ? listItems : allItems;
  const storedAll = useMemo(() => (target ? target.filter(isStored) : null), [target]);
  // 선택 항목은 한도를 넘으면 등록일 오래된 것부터 버리고 최신 BATCH_DOWNLOAD_MAX 개만 받는다
  const stored = useMemo(
    () =>
      storedAll && scope === 'selected' ? keepNewest(storedAll, BATCH_DOWNLOAD_MAX) : storedAll,
    [storedAll, scope],
  );
  const droppedCount = storedAll && stored ? storedAll.length - stored.length : 0;
  const storedBytes = useMemo(
    () => (stored ? stored.reduce((sum, s) => sum + s.file_size, 0) : 0),
    [stored],
  );
  const overMax = stored !== null && stored.length > BATCH_DOWNLOAD_MAX;
  const overSize = storedBytes > BATCH_DOWNLOAD_MAX_BYTES;
  // 보관 0건은 단추를 막지 않고 누르면 창 안에 알린다
  const canDownload = stored !== null && !overMax && !overSize;

  const handleDownload = async () => {
    if (!canDownload || downloading || stored === null) return;
    if (stored.length === 0) {
      setNotice('파일이 보관된 샘플이 없어 다운로드할 항목이 없습니다.');
      return;
    }
    setDownloading(true);
    setNotice(null);
    try {
      const { blob, failed } = await batchDownload(stored.map(sampleRef));
      saveBlob(blob, `${filename.trim() || 'samples'}.zip`);
      if (failedTotal(failed) === 0) {
        onClose();
        return;
      }
      // 받은 것만 ZIP 에 — 못 받은 것은 이유를 나눠 알린다 (목업 tachyon v3 ⑤)
      setNotice(`받은 것만 ZIP 으로 받았어요. 못 받은 것: ${failureText(failed)}`);
      setDownloading(false);
    } catch (err) {
      const detail = await extractErrorDetail(err);
      const failed = parseFailedHeader((err as { response?: { headers?: Record<string, unknown> } })?.response?.headers?.['x-download-failed']);
      setNotice(
        detail === 'size_limit_exceeded'
          ? `총 용량 한도(${formatSize(BATCH_DOWNLOAD_MAX_BYTES)})를 초과했습니다 — 범위를 좁혀 주세요.`
          : detail === 'no_files' && failedTotal(failed) > 0
            ? `받을 수 있는 파일이 없어요: ${failureText(failed)}`
            : (detail ?? '배치 다운로드에 실패했습니다.'),
      );
      setDownloading(false);
    }
  };

  const muted = (t: string) => <span style={{ color: c.textMuted }}>{t}</span>;

  return (
    <ExportDialog
      title="샘플 파일 다운로드"
      width={520}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} autoFocus>
            취소
          </Button>
          <Button onClick={handleDownload} disabled={!canDownload || allLoading} busy={downloading} busyLabel="다운로드 중...">
            {allLoading ? '조회 중...' : stored !== null ? `다운로드 (${stored.length.toLocaleString()}건)` : '다운로드'}
          </Button>
        </>
      }
    >
      <Section label="대상 범위">
        <ScopeSegments
          scope={scope}
          onChange={(s) => {
            setScope(s);
            setNotice(null);
          }}
          selectedCount={selected.length}
          listCount={listItems.length}
          listLabel={listLabel}
          all={all}
        />
      </Section>

      <Section label="다운로드 정보">
        <KV
          labelWidth={96}
          style={{ margin: 0, gap: '8px 12px', fontSize: theme.fontSize.base }}
          rows={[
            [
              '파일 보관',
              stored !== null ? (
                <span>
                  <b style={{ fontWeight: 600, color: stored.length === 0 || overMax ? c.dangerSoftText : c.text }}>{(storedAll?.length ?? 0).toLocaleString()}</b>
                  {` / ${(target?.length ?? 0).toLocaleString()}건`}
                </span>
              ) : (
                muted(allLoading ? '검색 전체 조회 중...' : '-')
              ),
            ],
            ['예상 용량', stored !== null ? <span style={{ color: overSize ? c.dangerSoftText : undefined }}>{formatSize(storedBytes)}</span> : muted('-')],
            ['한도', `1회 최대 ${BATCH_DOWNLOAD_MAX}개 · 총 ${formatSize(BATCH_DOWNLOAD_MAX_BYTES)}`],
            ['ZIP 비밀번호', <span style={{ fontFamily: MONO }}>{BATCH_ZIP_PASSWORD}</span>],
          ]}
        />
      </Section>

      {droppedCount > 0 && (
        <Note tone="warning">
          한도 {BATCH_DOWNLOAD_MAX}개를 넘어 최신 {stored?.length.toLocaleString()}건만 받습니다 — 등록일이 오래된 {droppedCount.toLocaleString()}건 제외
        </Note>
      )}
      {(overMax || overSize) && (
        <Note tone="danger">
          {overMax ? '보관 샘플 개수가 한도를 초과합니다 — 범위를 좁혀 주세요.' : '예상 용량이 한도를 초과합니다 — 범위를 좁혀 주세요.'}
        </Note>
      )}

      <Section label="파일명">
        <FileNameInput value={filename} ext=".zip" onChange={setFilename} />
      </Section>

      {notice && <Note tone="danger">{notice}</Note>}
    </ExportDialog>
  );
}
