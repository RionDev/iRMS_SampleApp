import type { GuideConfig } from '@common/components/GuideTour';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { TABLE_ROW_H, TABLE_THEAD_H } from '@common/components/BaseTable';
import { Button } from '@common/components/Button';
import { Drawer } from '@common/components/Drawer';
import { ErrorBanner } from '@common/components/ErrorBanner';
import { Pagination } from '@common/components/Pagination';
import { Chip } from '@common/components/StatusBadge';
import { TableBlock } from '@common/components/TableBlock';
import { TableEmptyState } from '@common/components/TableEmptyState';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { LAYOUT, useFixedPageSize } from '@common/hooks/useFixedPageSize';
import { usePagedNav } from '@common/hooks/usePagedNav';
import { useThemeStore } from '@common/stores/themeStore';
import { CopyButton } from '../components/CopyButton';
import { SampleLayout } from '../components/SampleLayout';
import { EXPORT_ALL_MAX, ExportActions } from '../components/ExportActions';
import { ReclassifyAction } from '../components/ReclassifyDialog';
import { SampleDetailPanel } from '../components/SampleDetailPanel';
import {
  SAMPLE_SEARCHBAR_EXPANDED_H,
  SAMPLE_SEARCHBAR_H,
  SampleSearchBar,
} from '../components/SampleSearchBar';
import { SampleTable, type SampleSelection } from '../components/SampleTable';
import { MONO, StripRow } from '../components/ui';
import { useLoadError } from '../hooks/useLoadError';
import { isDownloadable, poolKind, sampleKey, sampleRef } from '../utils/pool';
import { getFilterMeta, getSamples, multiSearch } from '../services/sampleService';
import { detectHashType } from '../utils/hash';
import type {
  FilterMeta,
  MultiSearchResult,
  SampleRef,
  SampleSearchQuery,
  SampleSummary,
  SearchRequest,
} from '../types/sample';
import { Feature, SAMPLE_APP } from '../features';
import { firstMenuPath, navItems } from '../navigation';
import { parseView } from '../stats/utils/view';
import { modifierToken } from '../utils/searchQuery';

const SEARCH_DESC = '악성(Black · Gray) · 예외 · 화이트 샘플을 해시 · 진단명 · 필터로 찾고, 고른 샘플을 CSV · 파일로 받습니다.';

/**
 * 표 줄 말고 세로로 고정된 높이의 합 — 머리 띠 · 바닥글 · 본문 여백 · 카드 테두리 · 검색 줄(56) · 결과 줄(40) · 표 머리 · 쪽 넘김.
 * 필터 판을 펼친 채로 결과가 새로 그려지면 펼친 높이만큼 더한다(SAMPLE_SEARCHBAR_EXPANDED_H).
 */
const OVERHEAD =
  LAYOUT.HEADER_H +
  LAYOUT.FOOTER_H +
  LAYOUT.MAIN_PAD_Y +
  LAYOUT.TABLE_BLOCK_BORDER_Y +
  SAMPLE_SEARCHBAR_H +
  LAYOUT.FILTER_ROW_H +
  TABLE_THEAD_H +
  LAYOUT.PAGINATION_H;

/** 못 찾은 해시 상자 — 위아래 여백 12 · 테두리 2 · 머리 36 · 목록(위아래 8 + 줄 22, 최대 4줄 뒤로는 상자 안 스크롤) */
const MISS_MARGIN_Y = 24;
const MISS_HEAD_H = 36;
const MISS_LINE_H = 22;
const MISS_MAX_LINES = 4;
function missBoxHeight(count: number, open: boolean): number {
  if (count === 0) return 0;
  const head = MISS_MARGIN_Y + 2 + MISS_HEAD_H;
  return open ? head + 16 + Math.min(count, MISS_MAX_LINES) * MISS_LINE_H : head;
}

const SEARCH_GUIDE: GuideConfig = {
  id: 'sample/search@4',
  steps: [
    { target: 'sidebar', title: '메뉴', body: '샘플 검색(Photon · Tachyon), 샘플 등록, 통계(유입 · 파일 타입 · 진단), 데몬 정책, 수집 제외(해시 · 라벨)를 오갑니다. 지금 화면은 Photon 샘플 검색입니다. 권한이 있는 메뉴만 보입니다. 왼쪽 위 버튼으로 메뉴를 접을 수 있습니다.' },
    { target: 'sample-query', title: '검색창', body: '해시나 진단명을 넣고 Enter 나 검색을 누릅니다. 해시로 찾으면 악성(Black · Gray) 샘플과 함께 예외 · 화이트 샘플도 찾습니다(화이트는 MD5 로만). 해시를 여러 개(줄바꿈·공백 구분, 최대 500개) 붙여 넣으면 한꺼번에 찾고, 못 찾은 해시는 표 아래 상자에 모아 보여 줍니다. 진단명 검색과 필터는 악성 샘플만 봅니다. 검색창 오른쪽 글은 지금 넣은 글자로 어떤 검색이 되는지 알려 줍니다.' },
    { target: 'sample-filter', title: '필터', body: '누르면 검색 줄 아래에 포맷 · 분류 · 벤더 · 태그 · 로케일 등 15가지와 진단율 · 등록일 칸이 펼쳐집니다. 고르면 검색창에 label:trojan 같은 글자로 들어가므로 직접 써도 됩니다. 다시 누르거나 Esc 로 접습니다.' },
    { target: 'sample-help', title: '필터 문법', body: '쓸 수 있는 필터와 값 목록입니다. 값을 누르면 검색창에 바로 들어갑니다.' },
    { target: 'sample-results', title: '검색 결과', body: '검색 줄 아래 결과 줄 왼쪽에 지금 검색 방식(진단명 부분일치 · 해시 · 필터)이 보입니다. 표 맨 앞 풀 칸이 Black · Gray · 예외 · 화이트를 알려 줍니다. 같은 MD5 가 여러 풀에 있으면 풀마다 한 줄입니다(예외 · 화이트는 진단 · 태그가 없어 -). 로케일은 두 글자 코드(올리면 나라 이름), 태그는 하나와 +n 으로 보이고(올리면 전체) 태그를 누르면 그 태그로 다시 검색합니다. 줄을 누르면 오른쪽 서랍에 상세가 열리고, "이 파일(MD5)이 근거인 패턴 · 예외 키"의 개수를 누르면 패턴 앱 그 탭으로 넘어갑니다(패턴 앱 권한이 있을 때, 뒤로 가기로 돌아옴). 체크로 고른 샘플은 쪽을 넘겨도 유지되고, 칸 머리 체크는 이 쪽 전체(해시 여러 개 검색은 찾은 것 전체)를 고르거나 풉니다.' },
    { target: 'sample-export', title: '내보내기', body: '결과 줄 오른쪽 CSV 내보내기 · 파일 받기로 고른 샘플, 현재 페이지, 검색 전체를 CSV 로 받거나 샘플 파일을 ZIP(비밀번호 infected)으로 받습니다. 예외 · 화이트 샘플도 같이 담깁니다. 검색 전체는 검색어나 필터를 넣었을 때만 고를 수 있습니다. 고른 샘플 파일이 200개를 넘으면 등록일이 최신인 200개만 받습니다.' },
    { target: 'sample-reclassify-many', title: '타입 다시 판정', body: '고른 줄(악성 · 예외 풀, 최대 100개)의 파일 타입을 저장된 파일로 다시 판정합니다. 창에서 지금 값과 새 값을 비교하고, 바뀌는 줄만 체크되어 있어 적용을 눌러야 바뀝니다. 한 샘플은 상세 "파일 타입 상세" 옆 버튼으로도 합니다.' },
  ],
};

export function SearchPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded: featuresLoaded } = useFeatures(SAMPLE_APP);
  const canSearch = can(Feature.SEARCH);

  if (!featuresLoaded) {
    return (
      <SampleLayout title="Photon" description={SEARCH_DESC}>
        <AppCenterMessage>권한 확인 중...</AppCenterMessage>
      </SampleLayout>
    );
  }
  if (!canSearch) {
    // 첫 진입 — 검색 권한이 없으면 볼 수 있는 첫 메뉴로
    const first = firstMenuPath(
      navItems({
        canSearch,
        canStats: can(Feature.STATS),
        canDaemon: can(Feature.DAEMON_VIEW),
        canExclude: can(Feature.EXCLUDE_VIEW),
        view: parseView(null),
      }),
    );
    if (first) return <Navigate to={first} replace />;
    return (
      <SampleLayout title="Photon" description={SEARCH_DESC}>
        <AppCenterMessage>샘플 검색 권한이 없습니다. 관리자에게 문의하세요.</AppCenterMessage>
      </SampleLayout>
    );
  }
  return <SearchContent />;
}

/** 적용된 필터 수 — key 기준(같은 key 의 OR 값 여러 개는 하나), 진단율 · 등록일은 각각 하나 */
function appliedFilterCount(query: SampleSearchQuery): number {
  let n = 0;
  for (const [k, v] of Object.entries(query)) {
    if (k === 'q' || k === 'match' || k === 'ratio_max' || k === 'date_to' || v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    n += 1;
  }
  if (query.ratio_min === undefined && query.ratio_max !== undefined) n += 1;
  if (query.date_from === undefined && query.date_to !== undefined) n += 1;
  return n;
}

/** 결과 줄 왼쪽 — 지금 적용된 검색 방식 (단일 검색) */
function SingleModeLabel({ query }: { query: SampleSearchQuery }) {
  const { theme } = useThemeStore();
  const filters = appliedFilterCount(query);
  const plus = filters > 0 ? ` · 필터 ${filters}개` : '';
  if (query.q && query.match === 'substring') return <Chip>진단명 부분일치 · 악성 샘플만{plus}</Chip>;
  if (query.q && detectHashType(query.q)) return <Chip>해시 검색 · 악성 · 예외 · 화이트{plus}</Chip>;
  if (query.q) return <Chip>{`검색어 ${query.q}${plus}`}</Chip>;
  if (filters > 0) return <span style={{ color: theme.colors.text }}>필터 {filters}개 · 악성 샘플만</span>;
  return (
    <>
      <span style={{ flex: 'none', color: theme.colors.text }}>검색어 없음 · 최근 등록순</span>
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>검색 전체 내보내기는 검색어나 필터를 넣으면 고를 수 있습니다</span>
    </>
  );
}

/** 검색 권한이 확인된 뒤에만 마운트 — 권한 없는 사용자가 검색 API 를 부르지 않게 한다 */
function SearchContent() {
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const [req, setReq] = useState<SearchRequest>({ mode: 'single', query: {} });
  // 상세는 페이지 이동 대신 오버레이 서랍 — 검색 결과/페이지 상태가 유지된다 (admin 패턴)
  // 대상은 해시 + 풀 + 풀 안 id — 같은 md5 가 여러 풀(화이트 여러 행)이어도 누른 그 줄을 연다
  const [detailRef, setDetailRef] = useState<SampleRef | null>(null);
  // 필터 판을 펼치면 검색 줄 묶음이 커지므로 표 overhead 를 보정한다 (결과가 새로 그려질 때 반영)
  const [barExpanded, setBarExpanded] = useState(false);
  // 태그 꼬리표 클릭 → 검색창에 tag:값 주입 후 즉시 검색
  const [inject, setInject] = useState<{ text: string; seq: number } | null>(null);
  const handleTagClick = useCallback((tag: string) => {
    setInject((prev) => ({ text: modifierToken('tag', tag), seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  // 주소 ?hash=<MD5|SHA256> (패턴 앱 "샘플 앱에서 보기") — 검색창에 넣어 검색하고, 1건이면 상세까지 연다.
  // 값은 읽은 뒤 주소에서 지운다 (새로 고침 · 뒤로 가기로 다시 열리지 않게). 형식이 틀리면 무시.
  const [searchParams, setSearchParams] = useSearchParams();
  const [autoOpen, setAutoOpen] = useState<string | null>(null);
  useEffect(() => {
    const raw = searchParams.get('hash');
    if (raw === null) return;
    const hash = raw.trim().toLowerCase();
    setSearchParams({}, { replace: true });
    if (!detectHashType(hash)) return;
    setAutoOpen(hash);
    setInject((prev) => ({ text: hash, seq: (prev?.seq ?? 0) + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const handlePageLoaded = useCallback(
    (query: SampleSearchQuery, items: SampleSummary[]) => {
      if (!autoOpen || query.q?.toLowerCase() !== autoOpen) return;
      setAutoOpen(null);
      // 1건이면 그 줄, 같은 해시가 예외 · 화이트에도 있으면 악성 한 줄(패턴의 근거 샘플은 악성)을 연다
      const malware = items.filter((s) => poolKind(s) === 'malware');
      const one = items.length === 1 ? items[0] : malware.length === 1 ? malware[0] : null;
      if (one) setDetailRef(sampleRef(one));
    },
    [autoOpen],
  );
  const overhead = OVERHEAD + (barExpanded ? SAMPLE_SEARCHBAR_EXPANDED_H - SAMPLE_SEARCHBAR_H : 0);

  useEffect(() => {
    let active = true;
    getFilterMeta()
      .then((m) => {
        if (active) setMeta(m);
      })
      .catch(() => {
        // 필터 옵션 로드 실패 시 select 만 비활성 유지 (검색어/기간 검색은 가능)
      });
    return () => {
      active = false;
    };
  }, []);

  // 검색바가 비어 있는 초기 전체 목록인지 — 검색어/필터가 하나라도 있어야 "검색 전체" 내보내기 허용
  const searched =
    req.mode === 'multi' ||
    Object.values(req.query).some((v) => v !== undefined && (!Array.isArray(v) || v.length > 0));

  // 로케일 국명 → 알파-2 코드 (표 로케일 칸)
  const localeCodes = useMemo(
    () => new Map((meta?.locales ?? []).filter((o) => o.label).map((o) => [o.name, o.label as string])),
    [meta],
  );

  const detailKey = detailRef ? `${detailRef.pool}:${detailRef.id}` : null;
  const isOpenRow = useCallback((s: SampleSummary) => sampleKey(s) === detailKey, [detailKey]);
  const shared = {
    overhead,
    localeCodes,
    filterOpen: barExpanded,
    onSelect: (s: SampleSummary) => setDetailRef(sampleRef(s)),
    onTagClick: handleTagClick,
    isSelected: isOpenRow,
  };

  return (
    <SampleLayout title="Photon" description={SEARCH_DESC} guide={SEARCH_GUIDE}>
      {/* 표 카드 한 장 — 검색 줄(56) · [필터 판] · 결과 줄(40) · 표 · 쪽 넘김. 검색 줄은 검색 방식이 바뀌어도 그대로 남는다 */}
      <TableBlock guide="sample-results">
        <SampleSearchBar meta={meta} onSearch={setReq} onExpandChange={setBarExpanded} inject={inject} />
        {req.mode === 'single' ? (
          <SingleResults query={req.query} searched={searched} onPageLoaded={handlePageLoaded} {...shared} />
        ) : (
          <MultiResults hashes={req.hashes} {...shared} />
        )}
      </TableBlock>
      <Drawer isOpen={detailRef !== null} onClose={() => setDetailRef(null)} width="720px">
        {detailRef && (
          <SampleDetailPanel
            key={`${detailRef.pool}:${detailRef.id}`}
            target={detailRef}
            vendorNames={(meta?.vendors ?? []).map((v) => v.name)}
            onClose={() => setDetailRef(null)}
          />
        )}
      </Drawer>
    </SampleLayout>
  );
}

/**
 * 체크박스 선택 상태 — 해시 키로 요약을 보관해 페이지를 넘겨도 선택이 유지된다.
 * (CSV/ZIP 내보내기가 선택 항목의 데이터를 그대로 쓴다)
 */
function useSampleSelection() {
  const [map, setMap] = useState<Map<string, SampleSummary>>(new Map());

  const toggle = useCallback((sample: SampleSummary) => {
    setMap((prev) => {
      const next = new Map(prev);
      const key = sampleKey(sample);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.set(key, sample);
      }
      return next;
    });
  }, []);

  /** items 가 모두 선택돼 있으면 해제, 아니면 모두 추가 */
  const toggleAllOf = useCallback((items: SampleSummary[]) => {
    setMap((prev) => {
      const next = new Map(prev);
      const allIn = items.length > 0 && items.every((s) => next.has(sampleKey(s)));
      items.forEach((s) => {
        if (allIn) {
          next.delete(sampleKey(s));
        } else {
          next.set(sampleKey(s), s);
        }
      });
      return next;
    });
  }, []);

  const clear = useCallback(() => setMap(new Map()), []);

  const selected = useMemo(() => new Set(map.keys()), [map]);
  const items = useMemo(() => Array.from(map.values()), [map]);
  return { selected, items, toggle, toggleAllOf, clear };
}

/** 결과 줄 · 표 공통 props */
interface ResultsProps {
  overhead: number;
  localeCodes: Map<string, string>;
  /** 필터 판이 펼쳐져 있는지 — 결과 줄 안내 */
  filterOpen: boolean;
  onSelect: (sample: SampleSummary) => void;
  onTagClick: (tag: string) => void;
  /** 상세가 열려 있는 줄 */
  isSelected: (sample: SampleSummary) => boolean;
}

/** 검색 줄 · 띠 안 세로 구분선 */
function VSep() {
  const { theme } = useThemeStore();
  return <span aria-hidden style={{ flex: 'none', width: '1px', height: '20px', background: theme.colors.border, margin: '0 4px' }} />;
}

/** 결과 줄 (40px) — 왼쪽 검색 방식 · 안내, 오른쪽 고른 수 · 풀기 · 타입 다시 판정 · CSV 내보내기 · 파일 받기 */
function ResultStrip({
  left,
  filterOpen,
  selected,
  onClear,
  exportActions,
}: {
  left: ReactNode;
  filterOpen: boolean;
  selected: SampleSummary[];
  onClear: () => void;
  exportActions: ReactNode;
}) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const stored = selected.filter(isDownloadable).length;
  return (
    <StripRow>
      <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 auto', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        {left}
        {filterOpen && <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>고르면 검색창에 key:값 으로 들어갑니다</span>}
      </span>
      {selected.length > 0 && (
        <>
          <span title={`고른 ${selected.length}개 중 파일 보관 ${stored}개`} style={{ flex: 'none', color: c.text, whiteSpace: 'nowrap' }}>
            고른 <b style={{ color: c.primarySoftText, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{selected.length.toLocaleString()}</b>건
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onClear} title="고른 것을 모두 풉니다">
            풀기
          </Button>
          <VSep />
        </>
      )}
      <ReclassifyAction selected={selected} />
      {exportActions}
    </StripRow>
  );
}

/** 칸이 많은 표라 칸 좌우 여백 16 → 10 (common PagedTable dense 와 같은 규칙) */
const DENSE_CSS = `.irms-dense th, .irms-dense td { padding-left: 10px !important; padding-right: 10px !important; }`;

/** 빈 목록 — 첫 줄 굵게 + 할 일 한 줄 (common PagedTable 과 같은 모양) */
function EmptyRows({ title, hint }: { title: string; hint: string }) {
  const { theme } = useThemeStore();
  return (
    <TableEmptyState>
      <b style={{ color: theme.colors.text, fontWeight: 600 }}>{title}</b>
      <span style={{ color: theme.colors.textMuted }}>{hint}</span>
    </TableEmptyState>
  );
}

/** 결과 0건이어도 쪽 넘김 줄에 "총 0건" 을 남긴다 */
function ZeroSummary() {
  const { theme } = useThemeStore();
  return (
    <>
      총 <b style={{ color: theme.colors.text, fontWeight: 600 }}>0</b>건
    </>
  );
}

/** 단일 검색 (해시 1개/진단명 + 필터) — cursor 페이지네이션, 선택은 페이지를 넘어 유지 */
function SingleResults({
  query,
  searched,
  overhead,
  localeCodes,
  filterOpen,
  onSelect,
  onTagClick,
  isSelected,
  onPageLoaded,
}: ResultsProps & {
  query: SampleSearchQuery;
  searched: boolean;
  /** 한 페이지를 다 받았을 때 — 그 페이지의 조건과 줄 (주소 ?hash= 자동 상세용) */
  onPageLoaded?: (query: SampleSearchQuery, items: SampleSummary[]) => void;
}) {
  const filterKey = JSON.stringify(query);
  const sel = useSampleSelection();
  const { error: loadError, track } = useLoadError();

  const pageSize = useFixedPageSize({ overhead, rowHeight: TABLE_ROW_H });

  const fetcher = useCallback(
    (cursor: string | undefined, snapshotIdx: number | undefined, size: number) =>
      track(getSamples(query, cursor, snapshotIdx, size)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const nav = usePagedNav<SampleSummary>({
    fetcher,
    size: pageSize,
    deps: [filterKey],
  });

  // 요청이 끝난 순간(loading true → false)에만 알린다 — 조건이 막 바뀐 렌더에는 이전 조건의 줄이 남아 있다
  const wasLoading = useRef(false);
  useEffect(() => {
    if (wasLoading.current && !nav.loading && !nav.error) onPageLoaded?.(query, nav.items);
    wasLoading.current = nav.loading;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.loading]);

  // 검색 조건이 바뀌면 이전 선택은 의미가 없다
  useEffect(() => {
    sel.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  // "검색 전체" 내보내기 — cursor 페이지 반복 조회 (EXPORT_ALL_MAX 상한)
  const fetchAllResults = useCallback(async () => {
    const acc: SampleSummary[] = [];
    let cursor: string | undefined;
    let snapshot: number | undefined;
    for (;;) {
      const page = await getSamples(query, cursor, snapshot, 100);
      acc.push(...page.items);
      snapshot = page.snapshot_idx;
      if (!page.has_more || !page.next_cursor || acc.length >= EXPORT_ALL_MAX) break;
      cursor = page.next_cursor;
    }
    return acc.slice(0, EXPORT_ALL_MAX);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  const selection: SampleSelection = {
    selected: sel.selected,
    onToggle: sel.toggle,
    onToggleAll: () => sel.toggleAllOf(nav.items),
    allSelected: nav.items.length > 0 && nav.items.every((s) => sel.selected.has(sampleKey(s))),
  };

  const error = loadError ?? nav.error;
  const showEmpty = !nav.loading && !error && nav.items.length === 0;
  const loadingEmpty = nav.loading && nav.items.length === 0;

  return (
    <>
      <ResultStrip
        left={<SingleModeLabel query={query} />}
        filterOpen={filterOpen}
        selected={sel.items}
        onClear={sel.clear}
        exportActions={
          <ExportActions
            selected={sel.items}
            listItems={nav.items}
            listLabel="현재 페이지"
            all={searched ? { total: nav.total, fetchAll: fetchAllResults } : undefined}
          />
        }
      />
      {error && <ErrorBanner onRetry={() => void nav.refresh()}>{error}</ErrorBanner>}
      <style>{DENSE_CSS}</style>
      <div className="irms-dense" style={{ flex: showEmpty || loadingEmpty ? '0 0 auto' : 1, minHeight: 0, overflow: 'auto' }} aria-busy={nav.loading || undefined}>
        <SampleTable
          items={nav.items}
          onSelect={onSelect}
          localeCodes={localeCodes}
          selection={selection}
          onTagClick={onTagClick}
          isSelected={isSelected}
        />
      </div>
      {loadingEmpty && <TableEmptyState>불러오는 중…</TableEmptyState>}
      {showEmpty && <EmptyRows title="검색 결과가 없습니다." hint="진단명은 일부만 넣어도 찾습니다. 필터를 줄이거나 해시를 확인해 보세요." />}
      <div style={{ marginTop: 'auto' }}>
        <Pagination
          page={nav.page}
          totalPages={nav.totalPages}
          total={nav.total}
          totalCapped={nav.totalCapped}
          hasPrev={nav.hasPrev}
          hasNext={nav.hasNext}
          onPrev={nav.prev}
          onNext={nav.next}
          loading={nav.loading}
          summary={!nav.loading && nav.total === 0 ? <ZeroSummary /> : undefined}
        />
      </div>
    </>
  );
}

/** 못 찾은 해시 상자 — 표 아래. 머리(개수 · 복사 · 접기) + 해시 목록(4줄 넘으면 상자 안 스크롤) */
function MissingHashes({ hashes, open, onToggle }: { hashes: string[]; open: boolean; onToggle: () => void }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div style={{ flex: 'none', margin: '12px 16px', border: `1px solid ${c.border}`, borderRadius: theme.radius.md, overflow: 'hidden' }}>
      <div
        style={{
          height: `${MISS_HEAD_H}px`,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 8px 0 12px',
          background: c.tableHead,
          borderBottom: open ? `1px solid ${c.border}` : 'none',
          fontSize: theme.fontSize.sm,
          color: c.textSecondary,
        }}
      >
        <span>
          못 찾은 해시 <b style={{ color: c.text, fontWeight: 600 }}>{hashes.length.toLocaleString()}</b>개
        </span>
        <span style={{ flex: 1 }} />
        <CopyButton text={hashes.join('\n')} title="못 찾은 해시 모두 복사" />
        <Button type="button" variant="ghost" size="sm" onClick={onToggle} aria-expanded={open}>
          {open ? '접기' : '펼치기'}
        </Button>
      </div>
      {open && (
        <div
          style={{
            maxHeight: `${16 + MISS_MAX_LINES * MISS_LINE_H}px`,
            overflowY: 'auto',
            boxSizing: 'border-box',
            padding: '8px 12px',
            fontFamily: MONO,
            fontSize: '12.5px',
            lineHeight: `${MISS_LINE_H}px`,
            color: c.text,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}
        >
          {hashes.join('\n')}
        </div>
      )}
    </div>
  );
}

/**
 * 해시 여러 개 검색 결과 — 같은 화면에서 찾은 것 표 + 고르기 · 내보내기,
 * 못 찾은 해시는 표 아래 상자 (결과 ≤ 500 이라 클라이언트 페이지네이션)
 */
function MultiResults({
  hashes,
  overhead,
  localeCodes,
  filterOpen,
  onSelect,
  onTagClick,
  isSelected,
}: ResultsProps & { hashes: string[] }) {
  const { theme } = useThemeStore();
  const c = theme.colors;

  const [result, setResult] = useState<MultiSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [missOpen, setMissOpen] = useState(true);
  const [retry, setRetry] = useState(0);
  const sel = useSampleSelection();

  const hashesKey = hashes.join(',');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setResult(null);
    setPage(1);
    setMissOpen(true);
    sel.clear();
    multiSearch(hashes)
      .then((r) => {
        if (active) setResult(r);
      })
      .catch(() => {
        if (active) setError('멀티 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hashesKey, retry]);

  const matched = result?.matched ?? [];
  const unmatched = result?.unmatched ?? [];

  // 줄 수 — 화면 높이에서 못 찾은 해시 상자 높이를 빼고 계산 (한 번에 다 받은 목록이라 쪽 크기가 바뀌어도 다시 부르지 않는다)
  const boxH = missBoxHeight(unmatched.length, missOpen);
  const pageSize = useMemo(
    () => Math.max(5, Math.floor((window.innerHeight - overhead - boxH) / TABLE_ROW_H)),
    [overhead, boxH],
  );

  const totalPages = Math.max(1, Math.ceil(matched.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => matched.slice((safePage - 1) * pageSize, safePage * pageSize),
    [matched, safePage, pageSize],
  );

  const selection: SampleSelection = {
    selected: sel.selected,
    onToggle: sel.toggle,
    // 해시 여러 개 검색은 찾은 것 전체가 메모리에 있으므로 칸 머리 체크는 전 쪽 대상
    onToggleAll: () => sel.toggleAllOf(matched),
    allSelected: matched.length > 0 && matched.every((s) => sel.selected.has(sampleKey(s))),
  };

  const showEmpty = !loading && !error && matched.length === 0;

  return (
    <>
      <ResultStrip
        left={
          result ? (
            <span style={{ color: c.text }}>
              찾음 <b style={{ fontWeight: 600 }}>{matched.length.toLocaleString()}</b> · 못 찾음{' '}
              <b style={{ fontWeight: 600, color: unmatched.length > 0 ? c.dangerSoftText : c.text }}>{unmatched.length.toLocaleString()}</b>
            </span>
          ) : (
            <Chip>해시 {hashes.length.toLocaleString()}개 검색</Chip>
          )
        }
        filterOpen={filterOpen}
        selected={sel.items}
        onClear={sel.clear}
        exportActions={<ExportActions selected={sel.items} listItems={matched} listLabel="일치 전체" />}
      />
      {error && <ErrorBanner onRetry={() => setRetry((n) => n + 1)}>{error}</ErrorBanner>}
      <style>{DENSE_CSS}</style>
      <div className="irms-dense" style={{ flex: '0 1 auto', minHeight: 0, overflow: 'auto' }} aria-busy={loading || undefined}>
        <SampleTable
          items={pageItems}
          onSelect={onSelect}
          localeCodes={localeCodes}
          selection={selection}
          onTagClick={onTagClick}
          isSelected={isSelected}
        />
      </div>
      {loading && <TableEmptyState>해시 여러 개 검색 중…</TableEmptyState>}
      {showEmpty && (
        <EmptyRows
          title="일치하는 샘플이 없습니다."
          hint={unmatched.length > 0 ? '못 찾은 해시는 아래 상자에서 복사할 수 있습니다. 해시가 맞는지 확인해 보세요.' : '해시가 맞는지 확인해 보세요.'}
        />
      )}
      {unmatched.length > 0 && <MissingHashes hashes={unmatched} open={missOpen} onToggle={() => setMissOpen((v) => !v)} />}
      <div style={{ marginTop: 'auto' }}>
        <Pagination
          page={safePage}
          totalPages={totalPages}
          total={matched.length}
          hasPrev={safePage > 1}
          hasNext={safePage < totalPages}
          onPrev={() => setPage(safePage - 1)}
          onNext={() => setPage(safePage + 1)}
          loading={loading}
          summary={!loading && matched.length === 0 ? <ZeroSummary /> : undefined}
        />
      </div>
    </>
  );
}
