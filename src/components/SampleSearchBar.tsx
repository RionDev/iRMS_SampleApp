import { useEffect, useMemo, useState, type ClipboardEvent, type ReactNode } from 'react';
import { Button } from '@common/components/Button';
import { Icon } from '@common/components/Icon';
import { SearchBar } from '@common/components/SearchBar';
import { SearchInput } from '@common/components/SearchInput';
import { SearchSelect } from '@common/components/SearchSelect';
import { LAYOUT } from '@common/hooks/useFixedPageSize';
import { useThemeStore } from '@common/stores/themeStore';
import type { FilterMeta, FilterOption, SearchRequest } from '../types/sample';
import { MULTI_SEARCH_MAX } from '../types/sample';
import { detectHashType, parseHashList } from '../utils/hash';
import {
  DICT_MODIFIERS,
  modifierToken,
  parseSearchInput,
  upsertModifierToken,
  type DictModifierKey,
} from '../utils/searchQuery';
import { MONO } from './ui';

/** 검색 줄(표 카드 맨 위) 높이 — common SearchBar 와 같은 56 */
export const SAMPLE_SEARCHBAR_H = LAYOUT.SEARCHBAR_H;
/** 필터 판 높이 — 위아래 여백 12 · 32px 3줄 · 줄 간격 8 · 아래 선 1 */
const FILTER_PANEL_H = 12 + 32 * 3 + 8 * 2 + 12 + 1;
/** 필터를 펼쳤을 때 검색 줄 + 필터 판 높이 — SearchPage overhead 보정용 */
export const SAMPLE_SEARCHBAR_EXPANDED_H = SAMPLE_SEARCHBAR_H + FILTER_PANEL_H;

/** 도움말 섹션당 한 번에 보여줄 값 칩 수 (로케일 등 사전이 커서 제한) */
const HELP_CHIP_LIMIT = 30;

interface SampleSearchBarProps {
  /** GET /meta/filters 응답 (로딩 전 null — 필터 문법 사용 시 안내) */
  meta: FilterMeta | null;
  onSearch: (req: SearchRequest) => void;
  /** 필터 판 펼침 여부 변경 알림 — 부모의 overhead 보정 · 결과 줄 안내용 */
  onExpandChange?: (expanded: boolean) => void;
  /** 외부 주입 검색 (예: 태그 꼬리표 클릭) — seq 가 바뀔 때마다 text 로 교체 후 즉시 검색 */
  inject?: { text: string; seq: number } | null;
}

/** 사전 필터 섹션 정의 — 필터 판 select / 문법 상자 공용 (short: 필터 판 select 이름) */
const DICT_SECTIONS: { key: keyof typeof DICT_MODIFIERS; label: string; short: string }[] = [
  { key: 'format', label: '파일 포맷', short: '포맷' },
  { key: 'category', label: '파일 타입 분류', short: '분류' },
  { key: 'spectype', label: '세부 타입', short: '세부 타입' },
  { key: 'compiler', label: '컴파일러', short: '컴파일러' },
  { key: 'linker', label: '링커', short: '링커' },
  { key: 'library', label: '라이브러리', short: '라이브러리' },
  { key: 'crypter', label: '크립터', short: '크립터' },
  { key: 'overlay', label: '오버레이', short: '오버레이' },
  { key: 'resource', label: '리소스', short: '리소스' },
  { key: 'pool', label: '풀', short: '풀' },
  { key: 'locale', label: '로케일', short: '로케일' },
  { key: 'source', label: '수집 소스', short: '소스' },
  { key: 'vendor', label: '진단 벤더', short: '벤더' },
  { key: 'tag', label: '태그', short: '태그' },
  { key: 'label', label: '위협 유형 (VT 라벨)', short: '위협 유형' },
];

/** 특수 값(미분류/실패류)은 이름순에 묻히지 않게 목록 최상단으로 올린다 */
const SPECIAL_OPTION_RANK: Record<string, number> = {
  unknown: 0,
  fail: 1,
  multi: 2,
  error: 3,
};

function sortSpecialFirst(options: FilterOption[]): FilterOption[] {
  return [...options].sort((a, b) => {
    const ra = SPECIAL_OPTION_RANK[a.name.toLowerCase()] ?? 99;
    const rb = SPECIAL_OPTION_RANK[b.name.toLowerCase()] ?? 99;
    return ra - rb; // 특수 값만 앞으로, 나머지는 원래 순서(이름순) 유지 — sort 는 stable
  });
}

/** 필터 판 select — 고른 값도 "포맷: PE64" 처럼 이름이 붙어 보이게 옵션마다 이름을 앞에 둔다 */
function FilterSelect({
  value,
  name,
  options,
  isLocale,
  onChange,
}: {
  value: string;
  name: string;
  options: FilterOption[] | undefined;
  isLocale?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <SearchSelect
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={!options}
      aria-label={name}
      title={name}
      style={{ gridColumn: 'span 2', width: '100%', minWidth: 0 }}
    >
      <option value="">{name}: 전체</option>
      {options &&
        sortSpecialFirst(options).map((o) => (
          <option key={o.id} value={o.id}>
            {name}: {isLocale && o.label ? `${o.label} — ${o.name}` : o.name}
          </option>
        ))}
    </SearchSelect>
  );
}

/** 깔때기 그림 (common Icon 에 없어 직접) */
function FunnelIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ display: 'block' }}>
      <polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3" />
    </svg>
  );
}

export function SampleSearchBar({ meta, onSearch, onExpandChange, inject }: SampleSearchBarProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [q, setQ] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [helpFilter, setHelpFilter] = useState('');

  const parsed = useMemo(() => parseSearchInput(q, meta), [q, meta]);

  // 자유 텍스트에 유효 해시가 2개 이상이면 멀티 해시 검색 (VirusTotal 방식)
  const hashes = useMemo(() => parseHashList(parsed.freeText), [parsed.freeText]);
  const isMulti = hashes.valid.length >= 2;
  const overLimit = hashes.valid.length > MULTI_SEARCH_MAX;

  const freeText = parsed.freeText;
  const hashType = detectHashType(freeText);
  const isDiagname = freeText !== '' && hashType === null && !isMulti;

  // 진단명 검색은 항상 부분일치 (사용자가 습관적으로 붙인 * 는 제거)
  const diagQuery = isDiagname ? freeText.replace(/^\*+|\*+$/g, '') : freeText;

  const filterSuffix = parsed.modifierCount > 0 ? ` + 필터 ${parsed.modifierCount}` : '';
  const errorMessages = [
    ...(overLimit ? [`해시 ${hashes.valid.length}개 — 최대 ${MULTI_SEARCH_MAX}개까지 가능합니다`] : []),
    ...parsed.errors,
  ];
  const hasError = errorMessages.length > 0;

  const hint = hasError
    ? `입력 오류 ${errorMessages.length}건`
    : !q.trim()
      ? ''
      : isMulti
        ? `해시 여러 개 검색 (${hashes.valid.length}개${
            hashes.invalid.length > 0 ? ` · 무시 ${hashes.invalid.length}` : ''
          })${parsed.modifierCount > 0 ? ' — 필터 미적용' : ''}`
        : hashType
          ? `해시 검색 (${hashType.toUpperCase()})${filterSuffix}`
          : isDiagname
            ? `진단명 검색 (부분일치)${filterSuffix}`
            : `필터 ${parsed.modifierCount}`;

  const hintColor = hasError
    ? c.dangerSoftText
    : isMulti && parsed.modifierCount > 0
      ? c.warningSoftText
      : c.textMuted;

  const setFilterPanel = (open: boolean) => {
    setFilterOpen(open);
    onExpandChange?.(open);
  };

  // ESC 로 문법 상자 / 필터 판 닫기
  useEffect(() => {
    if (!helpOpen && !filterOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.body.dataset.modalOpen) return;
      setHelpOpen(false);
      setFilterOpen(false);
      onExpandChange?.(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [helpOpen, filterOpen]);

  const doSubmit = () => {
    if (hasError) return;
    setHelpOpen(false);
    if (isMulti) {
      onSearch({ mode: 'multi', hashes: hashes.valid });
      return;
    }
    onSearch({
      mode: 'single',
      query: {
        ...parsed.filters,
        q: diagQuery || undefined,
        match: isDiagname ? 'substring' : undefined,
      },
    });
  };

  // 외부 주입 검색 — q 교체 후 리렌더로 parsed 가 갱신된 다음 제출한다
  const [pendingInjectSeq, setPendingInjectSeq] = useState<number | null>(null);
  useEffect(() => {
    if (!inject) return;
    setQ(inject.text);
    setPendingInjectSeq(inject.seq);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inject?.seq]);
  useEffect(() => {
    if (pendingInjectSeq === null) return;
    if (inject && q !== inject.text) return; // setQ 반영 대기
    setPendingInjectSeq(null);
    doSubmit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInjectSeq, q]);

  // 여러 줄 해시 목록 붙여넣기 지원 — input 은 개행을 버리므로 공백으로 정규화해 삽입
  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/[\r\n\t]/.test(text)) return;
    e.preventDefault();
    const normalized = text.replace(/[\s,]+/g, ' ').trim();
    const input = e.currentTarget;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    setQ(input.value.slice(0, start) + normalized + input.value.slice(end));
  };

  /** 문법 상자에서 값 클릭 → 검색창 끝에 토큰 추가 */
  const appendToken = (token: string) => {
    setQ((prev) => (prev.trim() ? `${prev.trim()} ${token}` : token));
  };

  // ── 필터 판 (select/입력) ↔ 검색어 토큰 동기화 ──
  const f = parsed.filters;

  const setDict = (key: DictModifierKey, idStr: string) => {
    if (!idStr) {
      setQ((prev) => upsertModifierToken(prev, key, null));
      return;
    }
    const opt = meta?.[DICT_MODIFIERS[key]].find((o) => String(o.id) === idStr);
    if (!opt) return;
    // locale 은 알파-2 코드로 삽입 (국명은 길고 공백 포함)
    const value = key === 'locale' ? (opt.label ?? opt.name) : opt.name;
    setQ((prev) => upsertModifierToken(prev, key, modifierToken(key, value)));
  };

  const dictValue = (key: DictModifierKey): string => {
    const v = f[key];
    if (Array.isArray(v)) return String(v[0] ?? '');
    return v === undefined ? '' : String(v);
  };

  const ratioMin = f.ratio_min?.toString() ?? '';
  const ratioMax = f.ratio_max?.toString() ?? '';
  const setRatio = (min: string, max: string) => {
    setQ((prev) =>
      upsertModifierToken(prev, 'ratio', min === '' && max === '' ? null : `ratio:${min}..${max}`),
    );
  };

  const dateFrom = f.date_from ?? '';
  const dateTo = f.date_to ?? '';
  const setDates = (from: string, to: string) => {
    setQ((prev) =>
      upsertModifierToken(prev, 'date', from === '' && to === '' ? null : `date:${from}..${to}`),
    );
  };

  const code = (t: ReactNode) => (
    <code style={{ fontFamily: MONO, fontSize: '12px', background: c.surfaceMuted, color: c.text, borderRadius: theme.radius.sm, padding: '0 4px' }}>{t}</code>
  );
  const rangeLabel = (t: string) => <span style={{ flex: 'none', fontSize: theme.fontSize.sm, color: c.textSecondary, whiteSpace: 'nowrap' }}>{t}</span>;
  const tilde = <span style={{ flex: 'none', color: c.textMuted }}>~</span>;
  const barH = filterOpen ? SAMPLE_SEARCHBAR_EXPANDED_H : SAMPLE_SEARCHBAR_H;

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <SearchBar inCard onSearch={doSubmit}>
        <SearchInput
          data-guide="sample-query"
          aria-label="검색어"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onPaste={handlePaste}
          placeholder="해시(여러 개 가능) · 진단명 · 필터 — label:trojan tag:stealer format:exe ratio:30..70"
          // 검색 줄의 남는 폭을 모두 가져간다 (SearchBar 안쪽 묶음이 남는 폭까지 줄어든다)
          style={{ flex: '1 1 auto', width: '100vw', minWidth: '280px' }}
        />
        {hint && (
          <span
            title={hint}
            style={{
              maxWidth: '300px',
              flexShrink: 0,
              fontSize: theme.fontSize.sm,
              color: hintColor,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {hint}
          </span>
        )}
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setFilterPanel(!filterOpen);
            setHelpOpen(false);
          }}
          data-guide="sample-filter"
          title="필터를 골라 검색창에 넣습니다"
          aria-expanded={filterOpen}
        >
          <FunnelIcon />
          {filterOpen ? '필터 접기' : '필터'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          icon="help"
          onClick={() => {
            setHelpOpen((v) => !v);
            setFilterPanel(false);
          }}
          data-guide="sample-help"
          title="필터 문법 도움말"
          aria-expanded={helpOpen}
        >
          문법
        </Button>
      </SearchBar>

      {/* 필터 판 — 고르면 검색어에 key:값 토큰이 들어가거나 바뀐다. 15개를 6칸 3줄 + 진단율 · 등록일 */}
      {filterOpen && (
        <div
          style={{
            height: `${FILTER_PANEL_H}px`,
            boxSizing: 'border-box',
            padding: '12px 16px',
            borderBottom: `1px solid ${c.border}`,
            background: c.tableHead,
            display: 'grid',
            gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
            gridAutoRows: '32px',
            gap: '8px',
            alignItems: 'center',
          }}
        >
          {DICT_SECTIONS.map(({ key, short }) => (
            <FilterSelect
              key={key}
              name={short}
              value={dictValue(key)}
              options={meta?.[DICT_MODIFIERS[key]]}
              isLocale={key === 'locale'}
              onChange={(v) => setDict(key, v)}
            />
          ))}
          <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            {rangeLabel('진단율 %')}
            <SearchInput
              type="number"
              min={0}
              max={100}
              value={ratioMin}
              onChange={(e) => setRatio(e.target.value, ratioMax)}
              placeholder="0"
              aria-label="진단율 하한"
              title="진단율 하한"
              style={{ flex: 1, minWidth: 0, width: 'auto', textAlign: 'center', padding: '0 4px' }}
            />
            {tilde}
            <SearchInput
              type="number"
              min={0}
              max={100}
              value={ratioMax}
              onChange={(e) => setRatio(ratioMin, e.target.value)}
              placeholder="100"
              aria-label="진단율 상한"
              title="진단율 상한"
              style={{ flex: 1, minWidth: 0, width: 'auto', textAlign: 'center', padding: '0 4px' }}
            />
          </div>
          <div style={{ gridColumn: 'span 4', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            {rangeLabel('등록일')}
            <SearchInput
              type="date"
              value={dateFrom}
              onChange={(e) => setDates(e.target.value, dateTo)}
              aria-label="등록일 시작"
              title="등록일 시작"
              style={{ flex: 1, minWidth: 0, width: 'auto' }}
            />
            {tilde}
            <SearchInput
              type="date"
              value={dateTo}
              onChange={(e) => setDates(dateFrom, e.target.value)}
              aria-label="등록일 끝"
              title="등록일 끝"
              style={{ flex: 1, minWidth: 0, width: 'auto' }}
            />
          </div>
        </div>
      )}

      {/* 검색 줄 아래 뜨는 상자: 입력 오류 / 필터 문법 */}
      <div
        style={{
          position: 'absolute',
          top: `${barH + 4}px`,
          left: '16px',
          right: '16px',
          zIndex: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          pointerEvents: 'none',
        }}
      >
        {/* 입력 오류 — 후보 목록 등 긴 메시지를 잘림 없이 */}
        {hasError && (
          <div
            role="alert"
            style={{
              pointerEvents: 'auto',
              background: c.dangerSoft,
              color: c.dangerSoftText,
              border: `1px solid ${c.dangerSoftBorder}`,
              borderRadius: theme.radius.md,
              boxShadow: theme.shadow.popover,
              padding: '10px 12px',
              fontSize: theme.fontSize.sm,
              lineHeight: 1.6,
              wordBreak: 'break-all',
            }}
          >
            {errorMessages.map((msg) => (
              <div key={msg}>{msg}</div>
            ))}
          </div>
        )}

        {helpOpen && (
          <div
            role="dialog"
            aria-label="검색 필터 문법"
            style={{
              pointerEvents: 'auto',
              alignSelf: 'flex-end',
              width: 'min(640px, 100%)',
              maxHeight: '480px',
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
              background: c.surface,
              color: c.text,
              border: `1px solid ${c.border}`,
              borderRadius: '12px',
              boxShadow: theme.shadow.popover,
              fontSize: theme.fontSize.sm,
            }}
          >
            <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: '8px', padding: '16px 20px 12px' }}>
              <h2 style={{ margin: 0, flex: 1, fontSize: theme.fontSize.lg, fontWeight: 600 }}>검색 필터 문법</h2>
              <Button type="button" variant="ghost" size="sm" aria-label="문법 닫기" onClick={() => setHelpOpen(false)}>
                <Icon name="x" size={16} />
              </Button>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 20px 12px' }}>
              <div style={{ color: c.textSecondary, lineHeight: 1.75, display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <b style={{ color: c.text, fontWeight: 600 }}>기본</b> — 검색어와 {code('key:값')} 필터를 섞어 씁니다. 값에 공백이 있으면{' '}
                  {code('tag:"a b"')} 처럼 따옴표로 감쌉니다. 해시(SHA256/MD5) 1개는 해시 검색, 여러 개를 붙여넣으면 멀티 해시 검색이 됩니다
                  (멀티 검색에는 필터 미적용). 그 외 텍스트는 진단명으로 자동 부분일치 검색됩니다. 필터 값은 일부만 입력해도 됩니다 — 로케일은
                  코드/국명 어느 쪽이든 {code('locale:KR')} · {code('locale:china')}.
                </div>
                <div>
                  <b style={{ color: c.text, fontWeight: 600 }}>같은 필터를 여러 번 쓰면</b> — 포맷·카테고리·풀·로케일·소스는 <b style={{ color: c.text }}>OR</b>:{' '}
                  {code('format:exe format:zip')} 은 &quot;EXE 또는 ZIP&quot;. 샘플당 값이 1개인 항목이라 {code('locale:china')} 처럼 여러 값에 걸려도 전부 OR 로
                  검색합니다. 벤더도 <b style={{ color: c.text }}>OR</b>: {code('vendor:kaspersky')} 는 &quot;카스퍼스키가 진단한 샘플&quot;(미진단 제외). 진단명과
                  함께 쓰면 {code('vendor:kaspersky Trojan.Win32')} 처럼 &quot;그 벤더가 그 진단명을 준 샘플&quot;만 찾습니다. 태그·라벨은{' '}
                  <b style={{ color: c.text }}>AND</b>: {code('tag:apt tag:stealer')} 는 &quot;두 태그를 모두 가진 샘플&quot;. 그래서 tag/label 값은 하나로 정확히
                  좁혀야 하며, 여러 값에 걸리면 후보를 안내합니다.
                </div>
                <div>
                  <b style={{ color: c.text, fontWeight: 600 }}>범위</b> — 진단율 {code('ratio:30..70')} · {code('ratio:50')} · {code('ratio:30..')}(이상), 등록일{' '}
                  {code('date:2026-01-01..2026-06-30')} · {code('date:2026-01-01..')}(이후)
                </div>
              </div>
              {!meta && <div style={{ color: c.warningSoftText }}>필터 목록을 불러오는 중입니다...</div>}
              {meta && (
                <>
                  <SearchInput
                    value={helpFilter}
                    onChange={(e) => setHelpFilter(e.target.value)}
                    placeholder="필터 값 검색 (예: trojan, KR)"
                    aria-label="필터 값 검색"
                    style={{ width: '100%', marginBottom: '10px' }}
                  />
                  {DICT_SECTIONS.map(({ key, label }) => {
                    const options = meta[DICT_MODIFIERS[key]];
                    if (options.length === 0) return null;
                    const needle = helpFilter.trim().toLowerCase();
                    const visible = needle
                      ? options.filter(
                          (o) => o.name.toLowerCase().includes(needle) || o.label?.toLowerCase().includes(needle),
                        )
                      : options;
                    // 값 검색 중에는 일치하는 섹션을 자동으로 펼친다
                    const isOpen = needle ? visible.length > 0 : openSection === key;
                    return (
                      <div key={key} style={{ marginBottom: '4px' }}>
                        <button
                          type="button"
                          onClick={() => setOpenSection((cur) => (cur === key ? null : key))}
                          aria-expanded={isOpen}
                          style={{
                            border: 'none',
                            background: 'none',
                            padding: '3px 0',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: theme.fontSize.sm,
                            fontFamily: theme.fontFamily,
                            color: c.text,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <span style={{ color: c.textMuted, width: '10px' }}>{isOpen ? '▾' : '▸'}</span>
                          {label} {code(`${key}:`)}
                          <span style={{ color: c.textMuted, fontWeight: 400 }}>
                            {needle ? `${visible.length}/${options.length}개` : `${options.length}개`}
                          </span>
                        </button>
                        {isOpen && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', padding: '4px 0 6px 16px' }}>
                            {sortSpecialFirst(visible)
                              .slice(0, HELP_CHIP_LIMIT)
                              .map((o) => {
                                // locale 은 국명 대신 알파-2 코드 칩으로 (개수가 많고 코드 입력이 간편)
                                const value = key === 'locale' ? (o.label ?? o.name) : o.name;
                                return (
                                  <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => appendToken(modifierToken(key, value))}
                                    title={o.label ? `${o.name} — ${key}:${value} 추가` : `${key}:${value} 추가`}
                                    style={{
                                      height: '22px',
                                      padding: '0 8px',
                                      border: 'none',
                                      borderRadius: theme.radius.sm,
                                      background: c.surfaceMuted,
                                      color: c.textSecondary,
                                      fontSize: theme.fontSize.sm,
                                      fontFamily: theme.fontFamily,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {value}
                                  </button>
                                );
                              })}
                            {visible.length > HELP_CHIP_LIMIT && (
                              <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, alignSelf: 'center' }}>
                                외 {visible.length - HELP_CHIP_LIMIT}개 — 위 검색으로 좁혀 주세요
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
            <div style={{ flex: 'none', display: 'flex', justifyContent: 'flex-end', padding: '12px 20px', borderTop: `1px solid ${c.border}` }}>
              <Button type="button" variant="secondary" onClick={() => setHelpOpen(false)}>
                닫기
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
