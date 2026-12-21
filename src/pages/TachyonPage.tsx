import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { BaseTable, TABLE_ROW_H, TABLE_THEAD_H, type TableColumn } from '@common/components/BaseTable';
import { Button } from '@common/components/Button';
import { ErrorBanner } from '@common/components/ErrorBanner';
import type { GuideConfig } from '@common/components/GuideTour';
import { Icon } from '@common/components/Icon';
import { Pagination } from '@common/components/Pagination';
import { SearchBar } from '@common/components/SearchBar';
import { SearchInput } from '@common/components/SearchInput';
import { SearchSelect } from '@common/components/SearchSelect';
import { Chip, StatusBadge } from '@common/components/StatusBadge';
import { TableBlock } from '@common/components/TableBlock';
import { TableEmptyState } from '@common/components/TableEmptyState';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { LAYOUT, useFixedPageSize } from '@common/hooks/useFixedPageSize';
import { usePagedNav } from '@common/hooks/usePagedNav';
import { useThemeStore } from '@common/stores/themeStore';
import { CopyButton } from '../components/CopyButton';
import { DOWNLOAD_ERROR_LABEL } from '../components/SampleDetailPanel';
import { SampleLayout } from '../components/SampleLayout';
import { PoolTag } from '../components/SampleTable';
import { MONO, StripRow } from '../components/ui';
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
  T_KIND_LABEL,
  LINKED_STATE,
  TOO_SLOW,
  countText,
  defaultRange,
  isWhiteRow,
  stateTone,
  tErrorText,
  tachyonRowKey,
  toQ,
} from '../utils/tachyon';

const DESCRIPTION = 'tachyon 샘플을 상태 · 기간 · 검색어로 찾고 파일을 받습니다. 패턴연동은 한 줄이 패턴 하나입니다.';

/**
 * 표 카드 한 장 — 테두리 · 검색 줄 · 도움말 띠 · 표 머리 · 쪽 넘김. 줄 수는 화면 높이에 맞춘다(쪽 크기 고르기 없음, 정한 B).
 * 50초 초과 · 몰림 띠는 결과가 없을 때만 뜨고, 받기 실패 띠는 표 안에서 넘친 만큼 스크롤된다.
 */
export const TACHYON_OVERHEAD =
  LAYOUT.HEADER_H + LAYOUT.FOOTER_H + LAYOUT.MAIN_PAD_Y + LAYOUT.TABLE_BLOCK_BORDER_Y +
  LAYOUT.SEARCHBAR_H + LAYOUT.FILTER_ROW_H + TABLE_THEAD_H + LAYOUT.PAGINATION_H;

export const TACHYON_GUIDE: GuideConfig = {
  id: 'sample/tachyon@2',
  steps: [
    { target: 'sidebar', title: '메뉴', body: '샘플 검색 아래 Photon(악성 · 예외 · 화이트 샘플 검색)과 Tachyon(tachyon 샘플 검색)을 오갑니다. 권한이 있는 메뉴만 보입니다.' },
    { target: 'tachyon-filters', title: '조건', body: '샘플 상태, Locale, 조회 기간(샘플 등록일, 처음은 어제~오늘)으로 좁힙니다. 상태를 "패턴연동"으로 고르면 NEO 처럼 패턴에서 찾아 한 줄이 패턴 하나이고, 기간 · 정렬은 패턴 등록일입니다(근거 샘플이 없는 패턴은 샘플 칸이 비고 받기가 꺼집니다). "전체 날짜"를 켜면 기간 없이 찾지만 오래 걸릴 수 있습니다.' },
    { target: 'tachyon-query', title: '검색어', body: 'hash: 뒤에 MD5(여러 개는 ; 로), diagname: 뒤에 진단명 일부, 3rdname: 뒤에 타사 진단명 일부를 넣습니다. 접두 없이 넣으면 해시로 봅니다(공백 · 줄바꿈 · , 로 여러 개). 조건을 , 로 이어 함께 쓸 수 있습니다. hash: 검색이면 화이트 샘플도 함께 나옵니다(상태 · Locale · 진단명 조건이 없을 때, 맨 뒤에 "화이트" 표시). 접두 도움말은 검색 줄 바로 아래 띠에 있습니다.' },
    { target: 'tachyon-results', title: '검색 결과', body: '등록일 최신순으로만 보여 줍니다. 한 쪽 줄 수는 화면 높이에 맞춥니다. 조건이 넓어 50초 안에 끝나지 않거나 검색이 몰리면 표 위 노란 띠로 알립니다. 연결 패턴 칸은 이 샘플이 근거인 tachyon 패턴(종류 · 패턴 상태, 마우스를 올리면 진단명까지)입니다.' },
    { target: 'tachyon-pager', title: '건수 · 쪽 넘김', body: '건수는 따로 세어 왼쪽에 보이고, 1만 건을 넘으면 "약 10,000+" 로 보입니다. 쪽은 이전 · 다음으로 넘깁니다.' },
    { target: 'tachyon-download', title: '받기', body: '줄 끝 [받기]로 샘플 파일을 ZIP(비밀번호 infected)으로 받습니다. 저장소에 파일이 없거나 연결하지 못하면 표 위에 이유가 보입니다.' },
  ],
};

/** 표 위 노란 알림 띠 — 50초 초과 · 몰림 · 받기 실패 */
function Band({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div
      role="alert"
      style={{
        flex: 'none',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        minHeight: '40px',
        padding: '6px 16px',
        boxSizing: 'border-box',
        background: c.warningSoft,
        color: c.warningSoftText,
        fontSize: theme.fontSize.sm,
        borderBottom: `1px solid ${c.border}`,
      }}
    >
      <Icon name="alert" size={14} />
      <span>{children}</span>
    </div>
  );
}

function columns(
  muted: (v?: ReactNode) => ReactNode,
  fontSm: string,
  first: TachyonSample | undefined,
  linked: boolean,
  download: { busy: string | null; onClick: (s: TachyonSample) => void } | null,
): TableColumn<TachyonSample>[] {
  // 화이트 줄은 md5 · 크기만 있다 — 빈 칸은 "—"
  const blank = () => muted('—');
  const cut: CSSProperties = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const cols: TableColumn<TachyonSample>[] = [
    {
      key: 'id',
      label: 'id',
      width: '100px',
      align: 'right',
      render: (s) => (s.id === null ? muted() : <span style={{ fontVariantNumeric: 'tabular-nums' }}>{s.id}</span>),
    },
    {
      key: 'md5',
      label: 'MD5',
      width: '280px',
      render: (s) =>
        s.md5 ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            {/* 32자 전체 — 자르지 않는다(끌어 골라 복사 · 복사 단추) */}
            <span title={s.md5} style={{ fontFamily: MONO, fontSize: fontSm, userSelect: 'all' }}>
              {s.md5}
            </span>
            <CopyButton text={s.md5} title="MD5 복사" />
          </span>
        ) : (
          muted('근거 샘플 없음')
        ),
    },
    {
      key: 'diagname',
      label: '진단명',
      render: (s) => (s.diagname ? <span title={s.diagname} style={cut}>{s.diagname}</span> : isWhiteRow(s) ? blank() : muted()),
    },
    {
      key: 'third_name',
      label: '타사 진단명',
      render: (s) =>
        s.third_name ? (
          <span title={s.third_vendor ? `${s.third_vendor} · ${s.third_name}` : s.third_name} style={cut}>
            {s.third_vendor && <span style={{ marginRight: '6px' }}>{muted(s.third_vendor)}</span>}
            {s.third_name}
          </span>
        ) : isWhiteRow(s) ? (
          blank()
        ) : s.third_vendor ? (
          muted(`${s.third_vendor} · -`)
        ) : (
          muted()
        ),
    },
    {
      key: 'state',
      label: '상태',
      width: '124px',
      // 화이트 줄은 상태 대신 Photon 목록과 같은 풀 꼬리표
      render: (s) =>
        isWhiteRow(s) ? (
          <PoolTag sample={{ pool: null, pool_kind: 'white' }} />
        ) : s.state === null && s.state_name === null ? (
          muted()
        ) : (
          <StatusBadge tone={stateTone(s.state, s.state_name)}>{s.state_name ?? `상태 ${s.state}`}</StatusBadge>
        ),
    },
    {
      key: 'locale',
      label: 'Locale',
      width: '60px',
      render: (s) => s.locale_name ?? (isWhiteRow(s) ? blank() : muted(s.locale_idx ?? '-')),
    },
    {
      key: 'register_date',
      label: linked ? '패턴 등록일' : '등록일',
      width: linked ? '96px' : '92px',
      muted: true,
      render: (s) => {
        const sampleDate = s.sample_register_date && s.sample_register_date !== s.register_date ? `샘플 등록일 ${s.sample_register_date}` : undefined;
        return <span title={sampleDate}>{s.register_date ?? (isWhiteRow(s) ? blank() : muted())}</span>;
      },
    },
    {
      key: 'file_size',
      label: '크기',
      width: '80px',
      align: 'right',
      muted: true,
      render: (s) =>
        s.file_size === null ? muted() : <span title={`${s.file_size.toLocaleString()} bytes`} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatSize(s.file_size)}</span>,
    },
    {
      key: 'patterns',
      label: '연결 패턴',
      width: '172px',
      render: (s) => {
        if (s.patterns.length === 0) return isWhiteRow(s) ? blank() : muted('없음');
        const line = (p: TachyonSample['patterns'][number]) =>
          `${T_KIND_LABEL[p.kind] ?? p.kind} · ${p.diagname ?? '-'} · ${p.release_name}${p.exception_desc ? ` (예외 사유: ${p.exception_desc})` : ''}`;
        const p = s.patterns[0];
        const rest = s.patterns.length - 1;
        // 한 줄 높이를 지킨다 — 첫 패턴(종류 꼬리표 · 상태) + "+n", 전체는 마우스를 올려서
        return (
          <span title={s.patterns.map(line).join('\n')} style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <Chip>{T_KIND_LABEL[p.kind] ?? p.kind}</Chip>
            <span style={{ ...cut, fontSize: fontSm, minWidth: 0 }}>{p.release_name}</span>
            {rest > 0 && <span style={{ flex: 'none' }}>{muted(`+${rest}`)}</span>}
          </span>
        );
      },
    },
  ];
  if (download) {
    cols.push({
      key: 'download',
      label: '',
      width: '64px',
      align: 'right',
      render: (s) => (
        <span data-guide={s === first ? 'tachyon-download' : undefined}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={download.busy !== null || s.id === null}
            title={s.id === null ? '근거 샘플이 없는 패턴이라 받을 파일이 없습니다' : '파일 받기 (ZIP, 비밀번호 infected)'}
            onClick={(e) => {
              e.stopPropagation();
              download.onClick(s);
            }}
          >
            {s.id !== null && download.busy === tachyonRowKey(s) ? '받는 중…' : '받기'}
          </Button>
        </span>
      ),
    });
  }
  return cols;
}

/** 결과 — 알림 띠 · 표 · 빈/오류 안내 · 쪽 넘김. 검색마다 다시 마운트한다(옛 응답 · 오류가 남지 않게). 목록을 먼저 그리고 건수는 따로 */
function Results({ query }: { query: TachyonQuery }) {
  const linked = query.state === LINKED_STATE;
  const { theme } = useThemeStore();
  const c = theme.colors;
  const { can } = useFeatures(SAMPLE_APP);
  const canDownload = can(Feature.DOWNLOAD);
  const size = useFixedPageSize({ overhead: TACHYON_OVERHEAD, rowHeight: TABLE_ROW_H });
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
  const b = (v: ReactNode) => <b style={{ color: c.text, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{v}</b>;
  let summary: ReactNode;
  if (error) summary = <>총 {b('0')}건</>;
  else if (shown === null) summary = <span style={{ color: c.textMuted }}>건수 세는 중…</span>;
  else if (shown === '?')
    summary = (
      <span style={{ color: c.textMuted }} title="건수를 세다 50초를 넘었거나 검색이 몰렸습니다">
        건수를 세지 못했습니다
      </span>
    );
  else summary = <>{capped ? '약' : '총'} {b(shown)}건</>;

  const muted = (v: ReactNode = '-') => <span style={{ color: c.textMuted }}>{v}</span>;
  const listEmpty = !nav.loading && !error && nav.items.length === 0;
  const loadingEmpty = nav.loading && nav.items.length === 0;
  const empty = listEmpty || loadingEmpty || !!error;

  return (
    <>
      {slow && <Band>{error}</Band>}
      {downloadNote && <Band>{downloadNote}</Band>}
      {error && !slow && <ErrorBanner onRetry={nav.reset}>{error}</ErrorBanner>}
      <style>{`.tachyon-sample-table th, .tachyon-sample-table td { padding-left: 10px !important; padding-right: 10px !important; }`}</style>
      <div
        className="tachyon-sample-table"
        data-guide="tachyon-results"
        aria-busy={nav.loading || undefined}
        style={{ flex: empty ? '0 0 auto' : 1, minHeight: 0, overflow: 'auto' }}
      >
        <BaseTable
          items={nav.items}
          columns={columns(muted, theme.fontSize.sm, nav.items[0], linked, canDownload ? { busy, onClick: download } : null)}
          rowKey={tachyonRowKey}
          stickyHeader
        />
      </div>
      {loadingEmpty && <TableEmptyState>검색 중…</TableEmptyState>}
      {listEmpty && (
        <TableEmptyState>
          <b style={{ color: c.text, fontWeight: 600 }}>조건에 맞는 tachyon 샘플이 없습니다.</b>
          <span style={{ color: c.textMuted }}>기간을 넓히거나 전체 날짜를 켜 보세요. 진단명은 일부만 넣어도 찾습니다.</span>
        </TableEmptyState>
      )}
      {!nav.loading && slow && (
        <TableEmptyState>
          <b style={{ color: c.text, fontWeight: 600 }}>결과 없음</b>
          <span style={{ color: c.textMuted }}>상태 · 기간 · 검색어로 범위를 좁혀 다시 검색하세요.</span>
        </TableEmptyState>
      )}
      {error && !slow && <div style={{ flex: 1 }} />}
      <div data-guide="tachyon-pager" style={{ marginTop: 'auto' }}>
        <Pagination
          page={nav.page}
          totalPages={0}
          total={0}
          hasPrev={nav.hasPrev}
          hasNext={nav.hasNext}
          onPrev={nav.prev}
          onNext={nav.next}
          loading={nav.loading}
          summary={summary}
        />
      </div>
    </>
  );
}

interface FormState {
  state: string;
  locale: string;
  from: string;
  to: string;
  allDates: boolean;
  text: string;
}

function initialForm(): FormState {
  const { from, to } = defaultRange();
  return { state: '', locale: '', from, to, allDates: false, text: '' };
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

/** 검색 줄(라벨 없는 한 줄: 상태 · Locale · 기간 · 전체 날짜 · 검색어 · 검색 · 초기화) + 도움말 띠(검색어 접두 · 정렬 · ZIP) */
function SearchForm({ meta, linked, canDownload, onSearch }: {
  meta: TachyonSampleMeta | null;
  /** 적용된 조건이 패턴연동인가 — 띠의 정렬 안내 */
  linked: boolean;
  canDownload: boolean;
  onSearch: (f: FormState) => void;
}) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [f, setF] = useState<FormState>(initialForm);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((cur) => ({ ...cur, [k]: v }));
  const [hint, setHint] = useState<string | null>(null);

  const submit = () => {
    if (!f.allDates && f.from && f.to && f.from > f.to) {
      setHint('기간 시작이 끝보다 늦습니다');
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

  const locales = meta?.locales ?? [];
  const period = f.state === String(LINKED_STATE) ? '패턴 등록일' : '조회 기간';
  const fixed: CSSProperties = { minWidth: 0, flex: 'none' };
  const code: CSSProperties = { fontFamily: MONO, color: c.text, fontSize: theme.fontSize.sm };
  return (
    <>
      <SearchBar inCard onSearch={submit} onReset={reset}>
        <span data-guide="tachyon-filters" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flex: 'none' }}>
          <SearchSelect aria-label="샘플 상태" value={f.state} onChange={(e) => set('state', e.target.value)} style={{ ...fixed, width: '150px' }}>
            <option value="">상태: 전체</option>
            {(meta?.states ?? []).map((o) => (
              <option key={o.value} value={String(o.value)}>
                {o.name}
              </option>
            ))}
          </SearchSelect>
          {locales.length > 0 && (
            <SearchSelect aria-label="Locale" value={f.locale} onChange={(e) => set('locale', e.target.value)} style={{ ...fixed, width: '124px' }}>
              <option value="">Locale: 전체</option>
              {locales.map((o) => (
                <option key={o.id} value={String(o.id)}>
                  {o.name}
                </option>
              ))}
            </SearchSelect>
          )}
          <SearchInput
            type="date"
            aria-label={`${period} 시작`}
            title={`${period} 시작`}
            value={f.allDates ? '' : f.from}
            disabled={f.allDates}
            onChange={(e) => set('from', e.target.value)}
            style={{ ...fixed, width: '136px' }}
          />
          <span style={{ color: c.textMuted }}>~</span>
          <SearchInput
            type="date"
            aria-label={`${period} 끝`}
            title={`${period} 끝`}
            value={f.allDates ? '' : f.to}
            disabled={f.allDates}
            onChange={(e) => set('to', e.target.value)}
            style={{ ...fixed, width: '136px' }}
          />
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', color: c.text, fontSize: theme.fontSize.base, cursor: 'pointer' }}>
            <input type="checkbox" checked={f.allDates} onChange={(e) => set('allDates', e.target.checked)} />
            전체 날짜
          </label>
        </span>
        {/* 검색 칸이 남는 폭을 모두 가져간다 — 넓게 잡고 줄어들게 (SearchBar 의 조건 묶음은 내용 폭만큼만 자란다) */}
        <span data-guide="tachyon-query" style={{ display: 'flex', flex: '1 1 auto', width: '100vw', minWidth: '200px' }}>
          <SearchInput
            aria-label="검색어"
            placeholder="hash:<MD5>;<MD5> · diagname:<진단명> · 3rdname:<타사 진단명>"
            value={f.text}
            onChange={(e) => set('text', e.target.value)}
            spellCheck={false}
            style={{ width: '100%', minWidth: 0 }}
          />
        </span>
        {hint && (
          <span role="alert" style={{ color: c.dangerSoftText, fontSize: theme.fontSize.sm, whiteSpace: 'nowrap', flex: 'none' }}>
            {hint}
          </span>
        )}
      </SearchBar>
      <StripRow guide="tachyon-help">
        <span style={{ whiteSpace: 'nowrap' }}>검색어 접두</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
          <span style={code}>hash:</span> MD5(여러 개는 ;)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
          <span style={code}>diagname:</span> 진단명 일부
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
          <span style={code}>3rdname:</span> 타사 진단명 일부
        </span>
        <span style={{ whiteSpace: 'nowrap' }}>— 접두가 없으면 해시</span>
        <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
          {linked ? '패턴 등록일 최신순' : '등록일 최신순'}
          {canDownload && ' · 받은 파일은 암호 ZIP(비밀번호 infected)'}
        </span>
      </StripRow>
    </>
  );
}

function TachyonContent() {
  const { can } = useFeatures(SAMPLE_APP);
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
  const [applied, setApplied] = useState(() => ({ query: toQuery(initialForm()), seq: 0 }));
  const search = (f: FormState) => setApplied((cur) => ({ query: toQuery(f), seq: cur.seq + 1 }));

  return (
    <TableBlock>
      <SearchForm meta={meta} linked={applied.query.state === LINKED_STATE} canDownload={can(Feature.DOWNLOAD)} onSearch={search} />
      <Results key={applied.seq} query={applied.query} />
    </TableBlock>
  );
}

/** Tachyon 샘플 검색 `/tachyon` (목업 sample-round2 ②) — isarc-db.malware_sample, 레거시 NEO Sample 화면 Malware 탭 조건. 검색 줄 · 도움말 띠 · 표 · 쪽 넘김을 표 카드 한 장에 */
export function TachyonPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  return (
    <SampleLayout title="Tachyon" description={DESCRIPTION} guide={TACHYON_GUIDE}>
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
