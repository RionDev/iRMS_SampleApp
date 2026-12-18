import { describe, expect, it } from 'vitest';
import {
  barSection,
  csvFileName,
  heatmapSection,
  inflowSection,
  labeledSection,
  sectionsToCsv,
  trendSection,
} from './csvExport';

const BOM = '\uFEFF';

describe('sectionsToCsv', () => {
  it('덩어리 하나: BOM + 머리줄 + 행 (CRLF, 쉼표 칸은 따옴표)', () => {
    expect(sectionsToCsv([{ columns: ['이름', '건수'], rows: [['a,b', 3]] }])).toBe(`${BOM}이름,건수\r\n"a,b",3\r\n`);
  });

  it('열이 같은 여러 덩어리: 맨 앞 구분 열로 한 표', () => {
    const csv = sectionsToCsv([
      { title: 'file_category', columns: ['이름', '건수'], rows: [['Exe', 2]] },
      { title: 'file_overlay', columns: ['이름', '건수'], rows: [['Yes', 1]] },
    ]);
    expect(csv).toBe(`${BOM}구분,이름,건수\r\nfile_category,Exe,2\r\nfile_overlay,Yes,1\r\n`);
  });

  it('열이 다른 여러 덩어리: 제목 · 머리줄 · 행을 빈 줄로 띄워 차례로', () => {
    const csv = sectionsToCsv([
      { title: '일별 유입', columns: ['날짜', '합계'], rows: [['2026-12-12', 5]] },
      { title: '요일', columns: ['요일', '0시'], rows: [['월', 1]] },
    ]);
    expect(csv).toBe(`${BOM}일별 유입\r\n날짜,합계\r\n2026-12-12,5\r\n\r\n요일\r\n요일,0시\r\n월,1\r\n`);
  });
});

describe('csvFileName', () => {
  const now = new Date(2026, 11, 18, 9, 0, 0);
  it('페이지_카드_보기_날짜 — 공백 · 끝 괄호 설명은 뺀다', () => {
    expect(csvFileName('유입', 'source 별 유입', 'week', null, now)).toBe('유입_source별유입_주간_2026-12-18.csv');
    expect(csvFileName('파일 타입', 'PE 세부 (file_category · file_spectype)', 'rising', 'PE32', now)).toBe(
      '파일타입_PE세부_PE32_급상승_2026-12-18.csv',
    );
  });
  it('파일 이름에 못 쓰는 글자는 뺀다', () => {
    expect(csvFileName('진단', 'vendor 별 진단명', 'total', 'A/B:C', now)).toBe('진단_vendor별진단명_ABC_전체_2026-12-18.csv');
  });
});

describe('행 만들기', () => {
  it('barSection: 큰 값부터, locale 은 전체 이름 (코드), 기타는 마지막', () => {
    const s = barSection(
      [
        { name: 'KR', full_name: 'Korea', count: 1 },
        { name: 'CN', full_name: 'China', count: 9 },
      ],
      4,
    );
    expect(s.columns).toEqual(['이름', '건수']);
    expect(s.rows).toEqual([
      ['China (CN)', 9],
      ['Korea (KR)', 1],
      ['기타', 4],
    ]);
  });

  it('trendSection: 고른 탭 · 증가율 문구 그대로', () => {
    const s = trendSection([{ id: 1, name: 'x', rank: 1, cur_count: 30, prev_count: 0, growth_pct: null }], 'new');
    expect(s.columns).toEqual(['목록', '순위', '이름', '전주', '이번 주', '증가율']);
    expect(s.rows).toEqual([['신규 등장', 1, 'x', 0, 30, '신규']]);
  });

  it('inflowSection · labeledSection · heatmapSection', () => {
    expect(inflowSection([{ date: '2026-12', count: 3, black: 2, gray: 1 }], '월').rows).toEqual([['2026-12', 3, 2, 1]]);
    expect(labeledSection('구간', ['0-10%'], [7]).rows).toEqual([['0-10%', 7]]);
    const h = heatmapSection([Array.from({ length: 24 }, (_, i) => i)]);
    expect(h.columns).toHaveLength(25);
    expect(h.columns[1]).toBe('0시');
    expect(h.rows[0][0]).toBe('월');
    expect(h.rows[0][24]).toBe(23);
  });
});
