// 통계 카드 CSV 받기 — StatsLayout 이 권한 · 페이지 · 보기를 내려 주고, ChartCard 머리에 버튼 하나,
// 카드 본문(데이터를 부르는 곳)은 useCardCsv(데이터, 행 만들기) 만 부른다.

import { createContext, useContext, useEffect, useId, useMemo, useReducer, useRef } from 'react';
import type { ReactNode } from 'react';
import { useThemeStore } from '@common/stores/themeStore';
import type { View } from '../types/stats';
import type { CsvSection } from '../utils/csvExport';
import { csvFileName, saveSectionsCsv } from '../utils/csvExport';

/** 통계 화면 공통 — 통계 · CSV 내보내기 권한이 둘 다 있을 때만 StatsLayout 이 준다. 없으면 버튼이 없다 */
export interface StatsCsvInfo {
  page: string;
  view: View;
}
export const StatsCsvContext = createContext<StatsCsvInfo | null>(null);

type Build = () => CsvSection[];

interface CardCsvRegistry {
  set: (key: string, build: Build | null) => void;
  remove: (key: string) => void;
}
const CardCsvContext = createContext<CardCsvRegistry | null>(null);

/**
 * 카드 본문이 지금 그리는 값을 카드 CSV 에 올린다. data 가 null 이면(로딩 · 실패) 아직 받을 것이 없다.
 * build 는 누를 때 최신 data · 화면 상태(탭 등)로 부른다. 같은 카드 안 여러 본문은 올라온 순서대로 이어 붙인다.
 */
export function useCardCsv<T>(data: T | null | undefined, build: (data: T) => CsvSection | CsvSection[]): void {
  const registry = useContext(CardCsvContext);
  const key = useId();
  const latest = useRef({ data, build });
  latest.current = { data, build };
  const ready = data != null;

  useEffect(() => {
    if (!registry) return;
    registry.set(
      key,
      ready
        ? () => {
            const out = latest.current.build(latest.current.data as T);
            return Array.isArray(out) ? out : [out];
          }
        : null,
    );
  }, [registry, key, ready]);

  useEffect(() => () => registry?.remove(key), [registry, key]);
}

/** ChartCard 안에서 쓰는 등록부 — 받을 것이 하나라도 있으면 버튼을 켠다 */
export function useCardCsvRegistry() {
  const sources = useRef(new Map<string, Build | null>());
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const registry = useMemo<CardCsvRegistry>(
    () => ({
      // Map 은 처음 넣은 자리를 지킨다 — 로딩으로 null 이 됐다 돌아와도 순서가 바뀌지 않는다
      set: (key, build) => {
        sources.current.set(key, build);
        bump();
      },
      remove: (key) => {
        sources.current.delete(key);
        bump();
      },
    }),
    [],
  );
  const builds = [...sources.current.values()].filter((b): b is Build => b !== null);
  const collect = () => builds.flatMap((b) => b());
  return { registry, ready: builds.length > 0, collect };
}

export function CardCsvProvider({ registry, children }: { registry: CardCsvRegistry; children: ReactNode }) {
  return <CardCsvContext.Provider value={registry}>{children}</CardCsvContext.Provider>;
}

interface CsvButtonProps {
  info: StatsCsvInfo;
  card: string;
  extra?: string | null;
  ready: boolean;
  collect: () => CsvSection[];
}

/** 카드 오른쪽 위 맨 끝 "CSV" 글자 버튼 — 누르면 창 없이 바로 받는다 */
export function CsvButton({ info, card, extra, ready, collect }: CsvButtonProps) {
  const { theme } = useThemeStore();
  return (
    <button
      type="button"
      data-guide="stats-csv"
      aria-label={`${card} CSV 받기`}
      title={ready ? '지금 보이는 값을 CSV 로 받기' : '받을 값이 없습니다'}
      disabled={!ready}
      onClick={() => saveSectionsCsv(collect(), csvFileName(info.page, card, info.view, extra))}
      style={{
        background: 'none',
        border: 0,
        padding: '2px 4px',
        fontSize: theme.fontSize.xs,
        fontWeight: 600,
        fontFamily: theme.fontFamily,
        color: ready ? theme.colors.primary : theme.colors.textMuted,
        cursor: ready ? 'pointer' : 'default',
        whiteSpace: 'nowrap',
      }}
      onMouseEnter={(e) => {
        if (ready) e.currentTarget.style.textDecoration = 'underline';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.textDecoration = 'none';
      }}
    >
      CSV
    </button>
  );
}
