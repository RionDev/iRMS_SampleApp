// 통계 카드 CSV — 카드가 이미 받아 둔 응답으로 만든다(BE 호출 없음). 직렬화는 utils/csv.ts tableToCsv.

import { tableToCsv } from '../../utils/csv';
import { saveBlob } from '../../utils/format';
import type { InflowItem, TrendItem, View } from '../types/stats';
import type { BarItem } from './chartOptions';
import { DAYS, barItemLabel } from './chartOptions';
import { formatGrowth } from './format';
import { VIEWS } from './view';

export type CsvCell = string | number | null;

/** 카드 안 한 덩어리(차트 하나 · 표 하나). 한 카드에 여러 덩어리가 있으면 title 로 구분한다 */
export interface CsvSection {
  title?: string;
  columns: string[];
  rows: CsvCell[][];
}

/**
 * 덩어리들 → CSV 문자열.
 * - 하나면 그 머리줄 + 행
 * - 여럿이고 열이 모두 같으면 맨 앞에 "구분" 열을 붙여 한 표로
 * - 열이 다르면 덩어리마다 제목 줄 · 머리줄 · 행을 빈 줄로 띄워 차례로
 */
export function sectionsToCsv(sections: CsvSection[]): string {
  if (sections.length === 0) return tableToCsv([], []);
  if (sections.length === 1) return tableToCsv(sections[0].columns, sections[0].rows);
  const same = sections.every((s) => s.columns.join('\u0000') === sections[0].columns.join('\u0000'));
  if (same) {
    return tableToCsv(
      ['구분', ...sections[0].columns],
      sections.flatMap((s) => s.rows.map((r) => [s.title ?? '', ...r])),
    );
  }
  const lines = sections.flatMap((s, i) => [
    ...(i > 0 ? [[]] : []),
    ...(s.title ? [[s.title]] : []),
    s.columns,
    ...s.rows,
  ]) as CsvCell[][];
  return tableToCsv(lines[0] as string[], lines.slice(1));
}

/** 파일 이름에 못 쓰는 글자 · 공백 · 끝의 괄호 설명(예: "PE 세부 (…)")을 뺀다 */
function clean(part: string): string {
  return part.replace(/\s*\([^)]*\)\s*$/, '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '');
}

function today(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "유입_source별유입_주간_2026-12-18.csv" — 페이지 · 카드 · (고른 값) · 보기 · 받은 날 */
export function csvFileName(page: string, card: string, view: View, extra?: string | null, now: Date = new Date()): string {
  const viewLabel = VIEWS.find((v) => v.value === view)?.label ?? view;
  return `${[page, card, extra, viewLabel].filter((p): p is string => !!p).map(clean).filter(Boolean).join('_')}_${today(now)}.csv`;
}

export function saveSectionsCsv(sections: CsvSection[], filename: string): void {
  saveBlob(new Blob([sectionsToCsv(sections)], { type: 'text/csv;charset=utf-8' }), filename);
}

// ── 카드별 행 만들기 — 값은 차트가 그리는 순서 · 이름 그대로, 숫자는 엑셀에서 셈할 수 있게 쉼표 없이 ──

/** TOP-N 막대 — 위(큰 값)부터, "기타 N건" 이 보이면 마지막 줄 */
export function barSection(items: BarItem[], others = 0, title?: string): CsvSection {
  const rows: CsvCell[][] = [...items].sort((a, b) => b.count - a.count).map((it) => [barItemLabel(it), it.count]);
  if (others > 0) rows.push(['기타', others]);
  return { title, columns: ['이름', '건수'], rows };
}

/** 세로 막대(구간 · 시간) — 라벨 · 값 짝 */
export function labeledSection(labelColumn: string, labels: string[], values: number[], title?: string): CsvSection {
  return { title, columns: [labelColumn, '건수'], rows: labels.map((l, i) => [l, values[i] ?? 0]) };
}

/** 급상승 · 신규 등장 표 — 지금 고른 탭 그대로 */
export function trendSection(items: TrendItem[], tab: 'rising' | 'new', title?: string): CsvSection {
  const tabLabel = tab === 'rising' ? '급상승' : '신규 등장';
  return {
    title,
    columns: ['목록', '순위', '이름', '전주', '이번 주', '증가율'],
    rows: items.map((it) => [tabLabel, it.rank, it.name, it.prev_count, it.cur_count, formatGrowth(it.growth_pct)]),
  };
}

/** 유입 Black · Gray 누적 막대 — dateColumn 은 "날짜" 또는 "월" */
export function inflowSection(items: InflowItem[], dateColumn: string, title?: string): CsvSection {
  return { title, columns: [dateColumn, '합계', 'Black', 'Gray'], rows: items.map((i) => [i.date, i.count, i.black, i.gray]) };
}

/** 요일 × 시 히트맵 — 요일 한 줄에 0시..23시 */
export function heatmapSection(cells: number[][], title?: string): CsvSection {
  return {
    title,
    columns: ['요일', ...Array.from({ length: 24 }, (_, h) => `${h}시`)],
    rows: cells.map((row, d) => [DAYS[d] ?? String(d), ...row]),
  };
}
