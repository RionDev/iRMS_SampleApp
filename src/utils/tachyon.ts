import axios from 'axios';
import type { TachyonQuery, TachyonSampleCount } from '../types/tachyon';

/** 408 too_slow — 서버가 50초(SAMPLE_TACHYON_QUERY_TIMEOUT)에서 끊었다 */
export const TOO_SLOW = '조건이 넓어 50초 안에 끝나지 않았습니다. 조건을 좁혀 주세요.';
/** 429 busy — 동시 실행 자리가 없다 */
export const BUSY = '지금 검색이 몰려 있습니다. 잠시 뒤 다시 시도해 주세요.';

/** 패턴 종류 → 표시 이름 (패턴 앱 Tachyon 탭 이름과 같게) */
export const T_KIND_LABEL: Record<string, string> = {
  pe: 'PE',
  p2e: 'P2E',
  p3e: 'P3E',
  ppe: 'PPE',
  script: 'Script',
  binary: 'Binary',
};
export const T_KIND_ORDER = ['pe', 'p2e', 'p3e', 'ppe', 'script', 'binary'];

const PREFIX = /(^|,)\s*(hash|diagname|3rdname)\s*:/i;

/**
 * 자유 입력 → BE q. `hash:` · `diagname:` · `3rdname:` 접두가 있으면 그대로,
 * 없으면 해시 목록으로 본다(공백 · 줄바꿈 · , · ; 로 나눠 `hash:a;b`). 빈 값은 undefined
 */
export function toQ(input: string): string | undefined {
  const text = input.trim();
  if (!text) return undefined;
  if (PREFIX.test(text)) return text;
  const hashes = text.split(/[\s,;]+/).filter(Boolean);
  return `hash:${hashes.join(';')}`;
}

/** 날짜 → YYYY-MM-DD (현지 시각) */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 조회 기간 기본 — 어제 ~ 오늘 (NEO 화면 기본) */
export function defaultRange(today = new Date()): { from: string; to: string } {
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  return { from: ymd(y), to: ymd(today) };
}

/** 화면 조건 → API 쿼리 (빈 값은 뺀다) */
export function toApiParams(q: TachyonQuery): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (q.q) out.q = q.q;
  if (q.state !== undefined) out.state = q.state;
  if (q.locale !== undefined) out.locale = q.locale;
  if (q.date_from) out.date_from = q.date_from;
  if (q.date_to) out.date_to = q.date_to;
  return out;
}

/** 목록 · 건수 오류 → 한 줄. too_slow(408 · 클라이언트 시간 초과 · 게이트웨이 504) · busy(429) 는 정해진 문구 */
export function tErrorText(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const status = e.response?.status;
    const detail = e.response?.data?.detail;
    if (detail === 'too_slow' || status === 408 || status === 504 || e.code === 'ECONNABORTED') return TOO_SLOW;
    if (detail === 'busy' || status === 429) return BUSY;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return '검색 조건 형식이 맞지 않습니다.';
    if (!e.response) return '서버에 연결하지 못했습니다.';
    if (status === 403) return '권한이 없습니다.';
  }
  return '검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
}

/** 건수 표시 — 세는 중 null, 못 셈 '?', 상한 넘음 "10,000+" (앞에 "약" 은 부르는 쪽) */
export function countText(c: TachyonSampleCount | 'failed' | null): string | null {
  if (c === null) return null;
  if (c === 'failed' || c.total === null) return '?';
  return `${c.total.toLocaleString()}${c.total_capped ? '+' : ''}`;
}

/** 샘플 상태 배지 색 — 패턴연동 success · 등록실패 danger · 예외샘플 warning · 그 밖(샘플보관 · 기간만료 …) muted */
export function stateTone(state: number | null, name: string | null): 'success' | 'danger' | 'warning' | 'muted' {
  if (state === LINKED_STATE) return 'success';
  const n = (name ?? '').replace(/\s/g, '');
  if (n.includes('등록실패')) return 'danger';
  if (n.includes('예외샘플')) return 'warning';
  return 'muted';
}

/** 상태 1(패턴연동)은 NEO 처럼 패턴에서 출발 — 기간 · 정렬이 패턴 등록일 */
export const LINKED_STATE = 1;

/** 화이트 줄인가 (hash: 검색 첫 쪽 끝에 붙는 isarc-db.white_sample 줄) */
export function isWhiteRow(s: { pool_kind?: string }): boolean {
  return s.pool_kind === 'white';
}

/** 줄 키 — 상태 1 은 같은 샘플이 패턴마다 여러 줄, 근거 샘플이 없으면 id 가 null 이라 패턴까지 묶는다. 화이트는 id 가 다른 표라 앞에 white: */
export function tachyonRowKey(s: { pool_kind?: string; id: number | null; patterns: { kind: string; id: number }[] }): string {
  if (isWhiteRow(s)) return `white:${s.id}`;
  return `${s.id ?? '-'}|${s.patterns.map((p) => `${p.kind}:${p.id}`).join(',')}`;
}

/** 표용 MD5 — 앞 12자리 + … (전체는 title · 복사) */
export function shortMd5(md5: string): string {
  return md5.length > 12 ? `${md5.slice(0, 12)}…` : md5;
}
