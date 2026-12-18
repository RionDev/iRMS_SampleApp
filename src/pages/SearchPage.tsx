import type { GuideConfig } from '@common/components/GuideTour';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { TABLE_ROW_H, TABLE_THEAD_H } from '@common/components/BaseTable';
import { Drawer } from '@common/components/Drawer';
import { Pagination } from '@common/components/Pagination';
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
import { poolKind, sampleKey, sampleRef } from '../utils/pool';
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

/** TableBlock 상하 padding 합 (16*2) */
const TABLEBLOCK_PAD_Y = 32;
const OVERHEAD =
  LAYOUT.HEADER_H +
  LAYOUT.FOOTER_H +
  LAYOUT.MAIN_PAD_Y +
  SAMPLE_SEARCHBAR_H +
  LAYOUT.SEARCHBAR_MARGIN +
  TABLEBLOCK_PAD_Y +
  TABLE_THEAD_H +
  LAYOUT.PAGINATION_H;

/** 선택/요약 툴바(40) + 아래 여백(8) + 전체 선택 행(26) — 단일/멀티 공통 */
const TOOLBAR_H = 74;

const SEARCH_GUIDE: GuideConfig = {
  id: 'sample/search@3',
  steps: [
    { target: 'sidebar', title: '메뉴', body: '샘플 검색(Photon · Tachyon), 통계(유입 · 파일 타입 · 진단), 데몬 관리, 수집 제외(해시 · 라벨)를 오갑니다. 지금 화면은 Photon 샘플 검색입니다. 권한이 있는 메뉴만 보입니다. 왼쪽 위 버튼으로 메뉴를 접을 수 있습니다.' },
    { target: 'sample-query', title: '검색창', body: '해시나 진단명을 넣고 Enter 를 누릅니다. 해시로 찾으면 악성(Black · Gray) 샘플과 함께 예외 · 화이트 샘플도 찾습니다(화이트는 MD5 로만). 해시를 여러 개(줄바꿈·공백 구분, 최대 500개) 붙여 넣으면 한꺼번에 찾고, 못 찾은 해시는 따로 모아 보여 줍니다. 진단명 검색과 필터는 악성 샘플만 봅니다.' },
    { target: 'sample-filter', title: '필터', body: '포맷·분류·벤더·태그·로케일, 진단율, 등록일을 골라 좁힙니다. 고르면 검색창에 label:trojan 같은 글자로 들어가므로 직접 써도 됩니다.' },
    { target: 'sample-help', title: '필터 문법', body: '쓸 수 있는 필터와 값 목록입니다. 값을 누르면 검색창에 바로 들어갑니다.' },
    { target: 'sample-results', title: '검색 결과', body: '맨 앞 풀 칸이 Black · Gray · 예외 · 화이트를 알려 줍니다. 같은 MD5 가 여러 풀에 있으면 풀마다 한 줄입니다(예외 · 화이트는 진단 · 태그가 없어 -). 줄을 누르면 오른쪽에 상세가 열리고, 아래 "이 파일(MD5)이 근거인 패턴 · 예외 키"의 개수를 누르면 패턴 앱 그 탭으로 넘어갑니다(패턴 앱 권한이 있을 때, 뒤로 가기로 돌아옴). 태그를 누르면 그 태그로 다시 검색합니다. 왼쪽 체크박스로 고른 샘플은 페이지를 넘겨도 유지됩니다.' },
    { target: 'sample-export', title: '내보내기', body: '고른 샘플, 현재 페이지, 검색 전체를 CSV 로 받거나 샘플 파일을 ZIP(비밀번호 infected)으로 받습니다. 예외 · 화이트 샘플도 같이 담깁니다. 검색 전체는 검색어나 필터를 넣었을 때만 고를 수 있습니다. 고른 샘플 파일이 200개를 넘으면 등록일이 최신인 200개만 받습니다.' },
    { target: 'sample-reclassify-many', title: '타입 다시 판정', body: '고른 줄(악성 · 예외 풀, 최대 100개)의 파일 타입을 저장된 파일로 다시 판정합니다. 창에서 지금 값과 새 값을 비교하고, 바뀌는 줄만 체크되어 있어 적용을 눌러야 바뀝니다. 한 샘플은 상세 "파일 타입 상세" 옆 버튼으로도 합니다.' },
  ],
};

export function SearchPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded: featuresLoaded } = useFeatures(SAMPLE_APP);
  const canSearch = can(Feature.SEARCH);

  if (!featuresLoaded) {
    return (
      <SampleLayout title="Photon">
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
      <SampleLayout title="Photon">
        <AppCenterMessage>샘플 검색 권한이 없습니다. 관리자에게 문의하세요.</AppCenterMessage>
      </SampleLayout>
    );
  }
  return <SearchContent />;
}

/** 검색 권한이 확인된 뒤에만 마운트 — 권한 없는 사용자가 검색 API 를 부르지 않게 한다 */
function SearchContent() {
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const [req, setReq] = useState<SearchRequest>({ mode: 'single', query: {} });
  // 상세는 페이지 이동 대신 오버레이 드로어 — 검색 결과/페이지 상태가 유지된다 (admin 패턴)
  // 대상은 해시 + 풀 + 풀 안 id — 같은 md5 가 여러 풀(화이트 여러 행)이어도 누른 그 줄을 연다
  const [detailRef, setDetailRef] = useState<SampleRef | null>(null);
  // 필터 패널 확장 시 검색바 블럭이 커지므로 테이블 overhead 를 보정한다
  const [barExpanded, setBarExpanded] = useState(false);
  // 태그 뱃지 클릭 → 검색바에 tag:값 주입 후 즉시 검색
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
  const overhead =
    OVERHEAD +
    TOOLBAR_H +
    (barExpanded ? SAMPLE_SEARCHBAR_EXPANDED_H - SAMPLE_SEARCHBAR_H : 0);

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

  // 검색바가 비어 있는 초기 전체 목록인지 — 검색어/필터가 하나라도 있어야 내보내기 허용
  const searched =
    req.mode === 'multi' ||
    Object.values(req.query).some(
      (v) => v !== undefined && (!Array.isArray(v) || v.length > 0),
    );

  // 로케일 국명 → 알파-2 코드 (테이블 국기 표시용)
  const localeCodes = useMemo(
    () =>
      new Map(
        (meta?.locales ?? [])
          .filter((o) => o.label)
          .map((o) => [o.name, o.label as string]),
      ),
    [meta],
  );

  return (
    <SampleLayout title="Photon" guide={SEARCH_GUIDE}>
      <SampleSearchBar
        meta={meta}
        onSearch={setReq}
        onExpandChange={setBarExpanded}
        inject={inject}
      />
      {req.mode === 'single' ? (
        <SingleResults
          query={req.query}
          searched={searched}
          overhead={overhead}
          localeCodes={localeCodes}
          onSelect={(s) => setDetailRef(sampleRef(s))}
          onTagClick={handleTagClick}
          onPageLoaded={handlePageLoaded}
        />
      ) : (
        <MultiResults
          hashes={req.hashes}
          overhead={overhead}
          localeCodes={localeCodes}
          onSelect={(s) => setDetailRef(sampleRef(s))}
          onTagClick={handleTagClick}
        />
      )}
      <Drawer isOpen={detailRef !== null} onClose={() => setDetailRef(null)} width="min(1120px, 96vw)">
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

/** 단일 검색 (해시 1개/진단명 + 필터) — cursor 페이지네이션, 선택은 페이지를 넘어 유지 */
function SingleResults({
  query,
  searched,
  overhead,
  localeCodes,
  onSelect,
  onTagClick,
  onPageLoaded,
}: {
  query: SampleSearchQuery;
  searched: boolean;
  overhead: number;
  localeCodes: Map<string, string>;
  onSelect: (sample: SampleSummary) => void;
  onTagClick: (tag: string) => void;
  /** 한 페이지를 다 받았을 때 — 그 페이지의 조건과 줄 (주소 ?hash= 자동 상세용) */
  onPageLoaded?: (query: SampleSearchQuery, items: SampleSummary[]) => void;
}) {
  const { theme } = useThemeStore();
  const filterKey = JSON.stringify(query);
  const sel = useSampleSelection();

  const pageSize = useFixedPageSize({ overhead, rowHeight: TABLE_ROW_H });

  const fetcher = useCallback(
    (cursor: string | undefined, snapshotIdx: number | undefined, size: number) =>
      getSamples(query, cursor, snapshotIdx, size),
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
    allSelected:
      nav.items.length > 0 && nav.items.every((s) => sel.selected.has(sampleKey(s))),
  };

  return (
    <TableBlock guide="sample-results">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          height: '40px',
          marginBottom: '8px',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: theme.fontSize.base,
            fontWeight: 700,
            color: theme.colors.text,
            whiteSpace: 'nowrap',
          }}
        >
          검색 결과{' '}
          <span style={{ color: theme.colors.primary }}>
            {nav.total.toLocaleString()}
            {nav.totalCapped ? '+' : ''}
          </span>{' '}
          건
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ReclassifyAction selected={sel.items} />
          <ExportActions
            selected={sel.items}
            listItems={nav.items}
            listLabel="현재 페이지"
            all={searched ? { total: nav.total, fetchAll: fetchAllResults } : undefined}
          />
        </div>
      </div>
      <SampleTable
        items={nav.items}
        onSelect={onSelect}
        localeCodes={localeCodes}
        selection={selection}
        onTagClick={onTagClick}
      />
      {nav.loading && <TableEmptyState>로딩 중...</TableEmptyState>}
      {!nav.loading && nav.error && <TableEmptyState>{nav.error}</TableEmptyState>}
      {!nav.loading && !nav.error && nav.items.length === 0 && (
        <TableEmptyState>검색 결과가 없습니다.</TableEmptyState>
      )}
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
        />
      </div>
    </TableBlock>
  );
}

/**
 * 멀티 해시 검색 결과 — 같은 화면에서 matched 테이블 + 선택 액션,
 * unmatched 는 요약 툴바에서 펼쳐 확인 (결과 ≤ 500 이라 클라이언트 페이지네이션)
 */
function MultiResults({
  hashes,
  overhead,
  localeCodes,
  onSelect,
  onTagClick,
}: {
  hashes: string[];
  overhead: number;
  localeCodes: Map<string, string>;
  onSelect: (sample: SampleSummary) => void;
  onTagClick: (tag: string) => void;
}) {
  const { theme, isDarkMode } = useThemeStore();

  const [result, setResult] = useState<MultiSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [showUnmatched, setShowUnmatched] = useState(false);
  const sel = useSampleSelection();

  const hashesKey = hashes.join(',');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setResult(null);
    setPage(1);
    setShowUnmatched(false);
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
  }, [hashesKey]);

  const pageSize = useFixedPageSize({ overhead, rowHeight: TABLE_ROW_H });

  const matched = result?.matched ?? [];
  const unmatched = result?.unmatched ?? [];

  const totalPages = Math.max(1, Math.ceil(matched.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => matched.slice((safePage - 1) * pageSize, safePage * pageSize),
    [matched, safePage, pageSize],
  );

  const selection: SampleSelection = {
    selected: sel.selected,
    onToggle: sel.toggle,
    // 멀티 검색은 matched 전체가 메모리에 있으므로 전체 선택은 전 페이지 대상
    onToggleAll: () => sel.toggleAllOf(matched),
    allSelected:
      matched.length > 0 && matched.every((s) => sel.selected.has(sampleKey(s))),
  };

  const countStyle = (color: string) => ({ color, fontWeight: 700 as const });

  return (
    <TableBlock guide="sample-results">
      {/* 요약 + 선택 액션 툴바 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          height: '40px',
          marginBottom: '8px',
          flexShrink: 0,
          fontSize: theme.fontSize.base,
          color: theme.colors.text,
        }}
      >
        <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
          일치 <span style={countStyle(theme.colors.success)}>{matched.length.toLocaleString()}</span>
          {' · '}불일치{' '}
          <span style={countStyle(unmatched.length > 0 ? theme.colors.danger : theme.colors.textMuted)}>
            {unmatched.length.toLocaleString()}
          </span>
        </span>
        {unmatched.length > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              onClick={() => setShowUnmatched((v) => !v)}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                cursor: 'pointer',
                fontSize: theme.fontSize.sm,
                color: theme.colors.primary,
                textDecoration: 'underline',
                whiteSpace: 'nowrap',
              }}
            >
              {showUnmatched ? '불일치 해시 접기' : '불일치 해시 보기'}
            </button>
            <CopyButton text={unmatched.join('\n')} title="불일치 해시 전체 복사" />
          </span>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ReclassifyAction selected={sel.items} />
          <ExportActions selected={sel.items} listItems={matched} listLabel="일치 전체" />
        </div>
      </div>

      {/* 불일치 해시 목록 (펼침 시 — 페이지가 세로 스크롤될 수 있음) */}
      {showUnmatched && unmatched.length > 0 && (
        <div
          style={{
            maxHeight: '160px',
            overflowY: 'auto',
            marginBottom: '8px',
            padding: '10px 12px',
            borderRadius: theme.radius.sm,
            backgroundColor: isDarkMode ? theme.colors.pageBackground : theme.colors.surfaceMuted,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: theme.fontSize.sm,
            color: theme.colors.textMuted,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            flexShrink: 0,
          }}
        >
          {unmatched.join('\n')}
        </div>
      )}

      <SampleTable
        items={pageItems}
        onSelect={onSelect}
        localeCodes={localeCodes}
        selection={selection}
        onTagClick={onTagClick}
      />
      {loading && <TableEmptyState>멀티 검색 중...</TableEmptyState>}
      {!loading && error && <TableEmptyState>{error}</TableEmptyState>}
      {!loading && !error && matched.length === 0 && (
        <TableEmptyState>일치하는 샘플이 없습니다.</TableEmptyState>
      )}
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
        />
      </div>
    </TableBlock>
  );
}
