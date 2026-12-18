import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { BaseTable, type TableColumn } from '@common/components/BaseTable';
import { Button } from '@common/components/Button';
import type { GuideConfig } from '@common/components/GuideTour';
import { SearchInput } from '@common/components/SearchInput';
import { SearchSelect } from '@common/components/SearchSelect';
import { TableBlock } from '@common/components/TableBlock';
import { TableEmptyState } from '@common/components/TableEmptyState';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { usePagedNav } from '@common/hooks/usePagedNav';
import { useThemeStore } from '@common/stores/themeStore';
import type { Theme } from '@common/styles/theme';
import { CopyButton } from '../components/CopyButton';
import { DOWNLOAD_ERROR_LABEL } from '../components/SampleDetailPanel';
import { SampleLayout } from '../components/SampleLayout';
import { PoolTag } from '../components/SampleTable';
import { Feature, SAMPLE_APP } from '../features';
import {
  countTachyonSamples,
  downloadSample,
  downloadTachyonSample,
  extractErrorDetail,
  getTachyonMeta,
  listTachyonSamples,
} from '../services/sampleService';
import type { TachyonQuery, TachyonSample, TachyonSampleCount, TachyonSampleMeta } from '../types/tachyon';
import { formatSize, saveBlob } from '../utils/format';
import {
  BUSY,
  DEFAULT_PAGE_SIZE,
  PAGE_SIZES,
  T_KIND_LABEL,
  LINKED_STATE,
  TOO_SLOW,
  countText,
  shortMd5,
  defaultRange,
  isWhiteRow,
  tErrorText,
  tachyonRowKey,
  toQ,
} from '../utils/tachyon';

export const TACHYON_GUIDE: GuideConfig = {
  id: 'sample/tachyon',
  steps: [
    { target: 'sidebar', title: '메뉴', body: '샘플 검색 아래 Photon(악성 · 예외 · 화이트 샘플 검색)과 Tachyon(tachyon 샘플 검색)을 오갑니다. 권한이 있는 메뉴만 보입니다.' },
    { target: 'tachyon-filters', title: '조건', body: '샘플 상태, Locale, 조회 기간(샘플 등록일, 처음은 어제~오늘)으로 좁힙니다. 상태를 "패턴연동"으로 고르면 NEO 처럼 패턴에서 찾아 한 줄이 패턴 하나이고, 기간 · 정렬은 패턴 등록일입니다(근거 샘플이 없는 패턴은 샘플 칸이 비고 받기가 꺼집니다). "전체 날짜"를 켜면 기간 없이 찾지만 오래 걸릴 수 있습니다. 쪽 크기는 한 쪽에 보일 줄 수입니다.' },
    { target: 'tachyon-query', title: '검색어', body: 'hash: 뒤에 MD5(여러 개는 ; 로), diagname: 뒤에 진단명 일부, 3rdname: 뒤에 타사 진단명 일부를 넣습니다. 접두 없이 넣으면 해시로 봅니다(공백 · 줄바꿈 · , 로 여러 개). 조건을 , 로 이어 함께 쓸 수 있습니다. hash: 검색이면 화이트 샘플도 함께 나옵니다(상태 · Locale · 진단명 조건이 없을 때, 맨 뒤에 "화이트" 표시).' },
    { target: 'tachyon-results', title: '검색 결과', body: '등록일 최신순으로만 보여 줍니다. 건수는 따로 세어 1만 건을 넘으면 "약 10,000+" 로 보이고, 이전 · 다음으로 넘깁니다. 조건이 넓어 50초 안에 끝나지 않거나 검색이 몰리면 표 위에 알림이 뜹니다. 연결 패턴 칸은 이 샘플이 근거인 tachyon 패턴(종류 · 진단명 · 패턴 상태)입니다.' },
    { target: 'tachyon-download', title: '받기', body: '샘플 파일을 ZIP(비밀번호 infected)으로 받습니다. 저장소에 파일이 없거나 연결하지 못하면 표 위에 이유가 보입니다.' },
  ],
};

/** 알림 한 줄 — 경고(시간 초과 · 몰림 · 받기 실패) */
function Note({ children }: { children: ReactNode }) {
  const { theme, isDarkMode } = useThemeStore();
  return (
    <div
      role="alert"
      style={{
        fontSize: theme.fontSize.sm,
        color: isDarkMode ? '#fcd34d' : '#9a3412',
        background: isDarkMode ? '#451a03' : '#fff7ed',
        border: `1px solid ${isDarkMode ? '#78350f' : '#fed7aa'}`,
        borderRadius: theme.radius.sm,
        padding: '8px 12px',
        marginBottom: '10px',
        flexShrink: 0,
      }}
    >
      {children}
    </div>
  );
}

/** 샘플 상태 칩 — 1 패턴연동만 파랑, 나머지 회색 (목업 ②) */
function StateChip({ state, name }: { state: number | null; name: string | null }) {
  const { theme, isDarkMode } = useThemeStore();
  const linked = state === LINKED_STATE;
  if (name === null && state === null) return <span style={{ color: theme.colors.textMuted }}>-</span>;
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '1px 8px',
        borderRadius: theme.radius.sm,
        fontSize: theme.fontSize.sm,
        whiteSpace: 'nowrap',
        background: linked ? (isDarkMode ? '#172554' : '#eff6ff') : theme.colors.surfaceMuted,
        color: linked ? (isDarkMode ? '#93c5fd' : '#1d4ed8') : theme.colors.textMuted,
      }}
    >
      {name ?? `상태 ${state}`}
    </span>
  );
}

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const MAX_PATTERNS = 2;

function columns(
  theme: Theme,
  first: TachyonSample | undefined,
  linked: boolean,
  download: { busy: string | null; onClick: (s: TachyonSample) => void } | null,
): TableColumn<TachyonSample>[] {
  const muted = (v: ReactNode = '-') => <span style={{ color: theme.colors.textMuted }}>{v}</span>;
  // 화이트 줄은 md5 · 크기만 있다 — 빈 칸은 "—"
  const blank = () => muted('—');
  // 1440px 화면에서 모든 칸이 보이게 — 긴 글자는 한 줄 말줄임 + title (전체)
  const clip = (width: string): CSSProperties => ({ display: 'inline-block', maxWidth: width, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'bottom' });
  const ellipsis = (text: string, width: string, color?: string) => (
    <span title={text} style={{ ...clip(width), color }}>
      {text}
    </span>
  );
  const cols: TableColumn<TachyonSample>[] = [
    {
      key: 'id',
      label: 'id',
      cellStyle: { width: '72px' },
      render: (s) => (s.id === null ? muted() : <span style={{ fontFamily: MONO, fontSize: theme.fontSize.xs }}>{s.id}</span>),
    },
    {
      key: 'md5',
      label: 'MD5',
      cellStyle: { textAlign: 'left', width: '140px' },
      render: (s) =>
        s.md5 ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {/* 앞 12자리 + … (마우스 올리면 전체, 복사는 전체) */}
            <span title={s.md5} style={{ fontFamily: MONO, fontSize: theme.fontSize.sm, whiteSpace: 'nowrap' }}>
              {shortMd5(s.md5)}
            </span>
            <CopyButton text={s.md5} />
          </span>
        ) : (
          muted('근거 샘플 없음')
        ),
    },
    {
      key: 'diagname',
      label: '진단명',
      cellStyle: { textAlign: 'left' },
      render: (s) => (s.diagname ? ellipsis(s.diagname, '150px', theme.colors.danger) : isWhiteRow(s) ? blank() : muted()),
    },
    {
      key: 'third_name',
      label: '타사 진단명',
      cellStyle: { textAlign: 'left' },
      render: (s) =>
        s.third_name ? (
          <span title={s.third_vendor ? `${s.third_name} (${s.third_vendor})` : s.third_name} style={clip('150px')}>
            {s.third_name}
            {s.third_vendor && <span style={{ marginLeft: '4px', color: theme.colors.textMuted, fontSize: theme.fontSize.xs }}>({s.third_vendor})</span>}
          </span>
        ) : isWhiteRow(s) ? (
          blank()
        ) : (
          muted()
        ),
    },
    {
      key: 'state',
      label: '상태',
      cellStyle: { width: '80px' },
      // 화이트 줄은 상태 대신 Photon 목록과 같은 풀 꼬리표
      render: (s) => (isWhiteRow(s) ? <PoolTag sample={{ pool: null, pool_kind: 'white' }} /> : <StateChip state={s.state} name={s.state_name} />),
    },
    {
      key: 'locale',
      label: 'Locale',
      cellStyle: { width: '48px' },
      render: (s) => s.locale_name ?? (isWhiteRow(s) ? blank() : muted(s.locale_idx ?? '-')),
    },
    {
      key: 'register_date',
      label: linked ? '패턴 등록일' : '등록일',
      cellStyle: { width: '84px' },
      render: (s) => {
        const sampleDate = s.sample_register_date && s.sample_register_date !== s.register_date ? `샘플 등록일 ${s.sample_register_date}` : undefined;
        return <span title={sampleDate}>{s.register_date ?? (isWhiteRow(s) ? blank() : muted())}</span>;
      },
    },
    {
      key: 'file_size',
      label: '크기',
      cellStyle: { width: '64px' },
      render: (s) => (s.file_size === null ? muted() : <span title={`${s.file_size.toLocaleString()} bytes`}>{formatSize(s.file_size)}</span>),
    },
    {
      key: 'patterns',
      label: '연결 패턴',
      cellStyle: { textAlign: 'left' },
      render: (s) => {
        if (s.patterns.length === 0) return isWhiteRow(s) ? blank() : muted('없음');
        const line = (p: TachyonSample['patterns'][number]) =>
          `${T_KIND_LABEL[p.kind] ?? p.kind} · ${p.diagname ?? '-'} · ${p.release_name}${p.exception_desc ? ` (예외 사유: ${p.exception_desc})` : ''}`;
        const visible = s.patterns.slice(0, MAX_PATTERNS);
        const rest = s.patterns.length - visible.length;
        return (
          <span title={s.patterns.map(line).join('\n')} style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px', fontSize: theme.fontSize.sm }}>
            {visible.map((p) => (
              <span key={`${p.kind}-${p.id}`} style={clip('170px')}>
                <b>{T_KIND_LABEL[p.kind] ?? p.kind}</b> {p.diagname ?? '-'} <span style={{ color: theme.colors.textMuted }}>· {p.release_name}</span>
              </span>
            ))}
            {rest > 0 && <span style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.xs }}>+{rest}</span>}
          </span>
        );
      },
    },
  ];
  if (download) {
    cols.push({
      key: 'download',
      label: '',
      cellStyle: { width: '56px' },
      render: (s) => (
        <span data-guide={s === first ? 'tachyon-download' : undefined}>
          <Button
            type="button"
            variant="secondary"
            disabled={download.busy !== null || s.id === null}
            title={s.id === null ? '근거 샘플이 없는 패턴이라 받을 파일이 없습니다' : undefined}
            onClick={(e) => {
              e.stopPropagation();
              download.onClick(s);
            }}
            style={{ padding: '4px 10px', fontSize: theme.fontSize.sm }}
          >
            {s.id !== null && download.busy === tachyonRowKey(s) ? '받는 중…' : '받기'}
          </Button>
        </span>
      ),
    });
  }
  return cols;
}

/** 쪽 넘김 — 건수가 어림값이라 쪽 번호 대신 이전 · 다음만 (목업 ②) */
function Pager({ page, hasPrev, hasNext, onPrev, onNext, loading }: {
  page: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  loading: boolean;
}) {
  const { theme } = useThemeStore();
  if (!hasPrev && !hasNext) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', height: '48px', flexShrink: 0, fontSize: theme.fontSize.base }}>
      <Button type="button" variant="secondary" disabled={!hasPrev || loading} onClick={onPrev}>
        이전
      </Button>
      <span>{page.toLocaleString()} 쪽</span>
      <Button type="button" variant="secondary" disabled={!hasNext || loading} onClick={onNext}>
        다음
      </Button>
    </div>
  );
}

/** 결과 — 검색마다 다시 마운트한다(옛 응답 · 오류가 남지 않게). 목록을 먼저 그리고 건수는 따로 */
function Results({ query, size }: { query: TachyonQuery; size: number }) {
  const linked = query.state === LINKED_STATE;
  const { theme } = useThemeStore();
  const { can } = useFeatures(SAMPLE_APP);
  const canDownload = can(Feature.DOWNLOAD);
  const [error, setError] = useState<string | null>(null);
  // null = 세는 중, 'failed' = 건수 요청 실패(429 등)
  const [count, setCount] = useState<TachyonSampleCount | 'failed' | null>(null);
  const counting = useRef(false);

  const fetcher = useCallback(
    (cursor: string | undefined, snapshotIdx: number | undefined, pageSize: number) =>
      listTachyonSamples(query, cursor, snapshotIdx, pageSize).then(
        (p) => {
          setError(null);
          if (!cursor && !counting.current) {
            counting.current = true;
            if (!p.has_more) {
              // 첫 쪽에 다 들어왔다 — 세지 않는다
              setCount({ total: p.items.length, total_capped: false, snapshot_idx: p.snapshot_idx });
            } else {
              countTachyonSamples(query, p.snapshot_idx).then(setCount, () => setCount('failed'));
            }
          }
          // usePagedNav 는 total 숫자만 받는다 — 쪽 넘김은 has_more 로
          return { ...p, total: 0 };
        },
        (e: unknown) => {
          setError(tErrorText(e));
          throw e;
        },
      ),
    [query],
  );
  const nav = usePagedNav<TachyonSample>({ fetcher, size });

  const [busy, setBusy] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const download = async (s: TachyonSample) => {
    if (busy !== null || s.id === null) return;
    setBusy(tachyonRowKey(s));
    setDownloadNote(null);
    try {
      // 화이트 줄은 Photon 화이트 줄과 같은 샘플 받기(pool=white + 풀 안 id)
      const blob =
        isWhiteRow(s) && s.md5 ? await downloadSample({ hash: s.md5, pool: 'white', id: s.id }) : await downloadTachyonSample(s.id);
      saveBlob(blob, `${s.md5 ?? s.id}.zip`);
    } catch (e) {
      const detail = await extractErrorDetail(e);
      const reason =
        (detail && DOWNLOAD_ERROR_LABEL[detail]) ??
        (detail === 'not_found' ? '샘플을 찾지 못했습니다.' : '다운로드에 실패했습니다.');
      setDownloadNote(`${s.md5 ?? s.id} — ${reason}`);
    } finally {
      setBusy(null);
    }
  };

  const slow = error === TOO_SLOW || error === BUSY;
  const shown = countText(count);
  const capped = count !== null && count !== 'failed' && count.total_capped;
  let head: ReactNode;
  if (error) head = <span style={{ color: theme.colors.textMuted }}>—</span>;
  else if (shown === null) head = <span style={{ color: theme.colors.textMuted }}>세는 중…</span>;
  else if (shown === '?') head = <span style={{ color: theme.colors.textMuted }} title="건수를 세다 50초를 넘었거나 검색이 몰렸습니다">건수를 세지 못했습니다</span>;
  else
    head = (
      <>
        {capped ? '약 ' : ''}
        <span style={{ color: theme.colors.primary }}>{shown}</span> 건
      </>
    );

  return (
    <TableBlock guide="tachyon-results">
      {slow && <Note>{error}</Note>}
      {downloadNote && <Note>{downloadNote}</Note>}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', height: '40px', marginBottom: '8px', flexShrink: 0 }}>
        <span style={{ fontSize: theme.fontSize.base, fontWeight: 700, color: theme.colors.text, whiteSpace: 'nowrap' }}>검색 결과 {head}</span>
        <span style={{ fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>{linked ? '패턴 등록일 최신순' : '등록일 최신순'}</span>
        {canDownload && (
          <span style={{ marginLeft: 'auto', fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>받은 파일은 암호 ZIP (비밀번호 infected)</span>
        )}
      </div>
      <div className="tachyon-sample-table" style={{ overflowX: 'auto' }}>
        <style>{`.tachyon-sample-table th, .tachyon-sample-table td { padding-left: 6px !important; padding-right: 6px !important; }`}</style>
        <BaseTable
          items={nav.items}
          columns={columns(theme, nav.items[0], linked, canDownload ? { busy, onClick: download } : null)}
          rowKey={tachyonRowKey}
        />
      </div>
      {nav.loading && nav.items.length === 0 && <TableEmptyState>검색 중...</TableEmptyState>}
      {!nav.loading && error && !slow && (
        <TableEmptyState>
          <span role="alert" style={{ color: theme.colors.danger }}>
            {error}
          </span>
        </TableEmptyState>
      )}
      {!nav.loading && (slow || (!error && nav.items.length === 0)) && <TableEmptyState>결과 없음</TableEmptyState>}
      <div style={{ marginTop: 'auto' }}>
        <Pager page={nav.page} hasPrev={nav.hasPrev} hasNext={nav.hasNext} onPrev={nav.prev} onNext={nav.next} loading={nav.loading} />
      </div>
    </TableBlock>
  );
}

interface FormState {
  state: string;
  locale: string;
  from: string;
  to: string;
  allDates: boolean;
  text: string;
  size: number;
}

function initialForm(): FormState {
  const { from, to } = defaultRange();
  return { state: '', locale: '', from, to, allDates: false, text: '', size: DEFAULT_PAGE_SIZE };
}

function toQuery(f: FormState): TachyonQuery {
  return {
    q: toQ(f.text),
    state: f.state === '' ? undefined : Number(f.state),
    locale: f.locale === '' ? undefined : Number(f.locale),
    date_from: f.allDates ? undefined : f.from || undefined,
    date_to: f.allDates ? undefined : f.to || undefined,
  };
}

/** 검색 칸 (목업 ②) — 샘플 상태 · Locale · 조회 기간(+ 전체 날짜) · 검색어 · 쪽 크기 · 검색 · 초기화 */
function SearchForm({ meta, onSearch }: { meta: TachyonSampleMeta | null; onSearch: (f: FormState) => void }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [f, setF] = useState<FormState>(initialForm);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((cur) => ({ ...cur, [k]: v }));
  const [hint, setHint] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.allDates && f.from && f.to && f.from > f.to) {
      setHint('조회 기간 시작이 끝보다 늦습니다.');
      return;
    }
    setHint(null);
    onSearch(f);
  };
  const reset = () => {
    const next = initialForm();
    setF(next);
    setHint(null);
    onSearch(next);
  };

  const label = { display: 'flex', flexDirection: 'column' as const, gap: '4px', fontSize: theme.fontSize.sm, color: c.textMuted };
  const compact = { minWidth: 0 };
  const locales = meta?.locales ?? [];
  const mono = { fontFamily: MONO, color: c.text };
  return (
    <form
      onSubmit={submit}
      style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radius.md, boxShadow: theme.shadow.card, padding: '14px 20px', marginBottom: '12px', flexShrink: 0 }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
        <div data-guide="tachyon-filters" style={{ display: 'flex', alignItems: 'flex-end', gap: '12px' }}>
          <label style={label}>
            샘플 상태
            <SearchSelect aria-label="샘플 상태" value={f.state} onChange={(e) => set('state', e.target.value)} style={{ ...compact, width: '140px' }}>
              <option value="">전체</option>
              {(meta?.states ?? []).map((o) => (
                <option key={o.value} value={String(o.value)}>
                  {o.name}
                </option>
              ))}
            </SearchSelect>
          </label>
          {locales.length > 0 && (
            <label style={label}>
              Locale
              <SearchSelect aria-label="Locale" value={f.locale} onChange={(e) => set('locale', e.target.value)} style={{ ...compact, width: '120px' }}>
                <option value="">전체</option>
                {locales.map((o) => (
                  <option key={o.id} value={String(o.id)}>
                    {o.name}
                  </option>
                ))}
              </SearchSelect>
            </label>
          )}
          <div style={label}>
            {f.state === String(LINKED_STATE) ? '패턴 등록일' : '조회 기간'}
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <SearchInput type="date" aria-label="조회 기간 시작" value={f.allDates ? '' : f.from} disabled={f.allDates} onChange={(e) => set('from', e.target.value)} style={{ ...compact, width: '140px' }} />
              <span>~</span>
              <SearchInput type="date" aria-label="조회 기간 끝" value={f.allDates ? '' : f.to} disabled={f.allDates} onChange={(e) => set('to', e.target.value)} style={{ ...compact, width: '140px' }} />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', color: c.text }}>
                <input type="checkbox" checked={f.allDates} onChange={(e) => set('allDates', e.target.checked)} />
                전체 날짜
              </label>
            </span>
          </div>
        </div>
        <label data-guide="tachyon-query" style={{ ...label, flex: 1, minWidth: '260px' }}>
          검색어
          <SearchInput
            aria-label="검색어"
            placeholder="hash:<MD5>;<MD5> · diagname:<진단명> · 3rdname:<타사 진단명>"
            value={f.text}
            onChange={(e) => set('text', e.target.value)}
            spellCheck={false}
            style={{ width: '100%' }}
          />
        </label>
        <label style={label}>
          쪽 크기
          <SearchSelect aria-label="쪽 크기" value={String(f.size)} onChange={(e) => set('size', Number(e.target.value))} style={{ ...compact, width: '80px' }}>
            {PAGE_SIZES.map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </SearchSelect>
        </label>
        <Button type="submit">검색</Button>
        <Button type="button" variant="secondary" onClick={reset}>
          초기화
        </Button>
      </div>
      <div style={{ marginTop: '8px', fontSize: theme.fontSize.sm, color: c.textMuted }}>
        검색어 접두: <span style={mono}>hash:</span> MD5(여러 개는 ;) · <span style={mono}>diagname:</span> 진단명 일부 · <span style={mono}>3rdname:</span> 타사 진단명 일부 — 접두 없이 쓰면 해시로 봅니다. 정렬은 등록일 최신순 고정(패턴연동은 패턴 등록일).
        {hint && (
          <span role="alert" style={{ marginLeft: '8px', color: c.danger }}>
            {hint}
          </span>
        )}
      </div>
    </form>
  );
}

function TachyonContent() {
  const [meta, setMeta] = useState<TachyonSampleMeta | null>(null);
  useEffect(() => {
    let active = true;
    getTachyonMeta().then(
      (m) => active && setMeta(m),
      () => undefined, // 선택지를 못 받으면 상태는 "전체"만, Locale 은 숨김 — 검색은 된다
    );
    return () => {
      active = false;
    };
  }, []);

  // 적용된 조건 + 검색 번호 — 같은 조건으로 다시 눌러도 새로 찾는다
  const [applied, setApplied] = useState(() => {
    const f = initialForm();
    return { query: toQuery(f), size: f.size, seq: 0 };
  });
  const search = (f: FormState) => setApplied((cur) => ({ query: toQuery(f), size: f.size, seq: cur.seq + 1 }));

  return (
    <>
      <SearchForm meta={meta} onSearch={search} />
      <Results key={applied.seq} query={applied.query} size={applied.size} />
    </>
  );
}

/** Tachyon 샘플 검색 `/tachyon` (목업 sample-round2 ②) — isarc-db.malware_sample, 레거시 NEO Sample 화면 Malware 탭 조건 */
export function TachyonPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  return (
    <SampleLayout title="Tachyon" guide={TACHYON_GUIDE}>
      {!loaded ? (
        <AppCenterMessage>권한 확인 중...</AppCenterMessage>
      ) : can(Feature.SEARCH) ? (
        <TachyonContent />
      ) : (
        <AppCenterMessage>샘플 검색 권한이 없습니다. 관리자에게 문의하세요.</AppCenterMessage>
      )}
    </SampleLayout>
  );
}
