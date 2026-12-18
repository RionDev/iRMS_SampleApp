import { useEffect, useState } from 'react';
import { Button } from '@common/components/Button';
import { useThemeStore } from '@common/stores/themeStore';
import { getSamplePatterns } from '../services/sampleService';
import type { SamplePatterns } from '../types/sample';
import { goTo } from '../utils/goTo';
import { T_KIND_LABEL, T_KIND_ORDER } from '../utils/tachyon';

/** 패턴 앱 주소 — 종류 탭(kind) 또는 전체 탭, 근거 샘플(sample=md5)로 거른 목록 */
export function patternUrl(md5: string, kind?: string): string {
  const p = new URLSearchParams(kind ? { kind, sample: md5 } : { sample: md5 });
  return `/pattern/?${p.toString()}`;
}

/** 패턴 앱 Tachyon 화면 — 종류 탭(kind) + 근거 샘플 MD5 조건(md5=). 패턴 앱 `tachyon/format.ts` readTFilters 가 받는 쿼리 */
export function tachyonUrl(md5: string, kind: string): string {
  return `/pattern/tachyon?${new URLSearchParams({ kind, md5 }).toString()}`;
}

/** tachyon 종류별 수 — 패턴 앱 탭 순서, 0 · 모르는 종류는 뺀다 */
export function tachyonLinks(t: Record<string, number> | null | undefined): Link[] {
  if (!t) return [];
  return T_KIND_ORDER.filter((k) => (t[k] ?? 0) > 0).map((k) => ({ kind: k, label: `T·${T_KIND_LABEL[k]}`, count: t[k] }));
}

type Link = { kind: string; label: string; count: number };

/** 개수가 있는 것만 — 근거 패턴(HDB · HSB · IHB · MDB · LDB) 다음 근거 예외 키(IHB · MDB 탭) */
export function evidenceLinks(p: SamplePatterns): Link[] {
  const rows: Link[] = [
    { kind: 'hdb', label: 'HDB', count: p.hdb },
    { kind: 'hsb', label: 'HSB', count: p.hsb },
    { kind: 'ihb', label: 'IHB', count: p.ihb },
    { kind: 'mdb', label: 'MDB', count: p.mdb },
    { kind: 'ldb', label: 'LDB', count: p.ldb },
    { kind: 'ihb', label: 'IHB 예외 키', count: p.except_ihb },
    { kind: 'mdb', label: 'MDB 예외 키', count: p.except_mdb },
  ];
  return rows.filter((r) => r.count > 0);
}

/**
 * 상세 아래 상자 "이 파일(MD5)이 근거인 패턴 · 예외 키" — 목업 sample-pools ② · ③ (리뷰 반영: 줄의 풀이 아니라 MD5 전체,
 * 패턴 앱 sample=<md5> 와 같은 범위라 숫자가 맞는다). 상세 본문이 뜬 뒤 따로 불러온다(예외 키 표는 근거 칸 인덱스가 없어 0.5초쯤).
 * 누르면 지금 탭을 패턴 앱으로 넘긴다(뒤로 가기로 돌아옴). 패턴 앱 보기 권한이 있을 때만 그린다(부르는 쪽이 판단).
 * Photon 다음 tachyon 종류별 수(T·PE …, 옅은 파랑) — 누르면 패턴 앱 Tachyon 그 종류 탭에 이 MD5 조건. tachyon 이 null 이면 "tachyon 조회 실패"(2026-12-18).
 */
export function EvidencePatterns({ md5 }: { md5: string }) {
  const { theme, isDarkMode } = useThemeStore();
  const c = theme.colors;
  const [data, setData] = useState<SamplePatterns | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setFailed(false);
    getSamplePatterns(md5).then(
      (d) => active && setData(d),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [md5]);

  const title = '이 파일(MD5)이 근거인 패턴 · 예외 키';
  const links = data ? evidenceLinks(data) : [];
  const tLinks = data ? tachyonLinks(data.tachyon) : [];
  // tachyon: null = isarc-db 조회 실패, 칸 없음(옛 BE) = 안 그림
  const tFailed = data?.tachyon === null;
  const box = {
    border: `1px solid ${isDarkMode ? '#9a3412' : '#fdba74'}`,
    background: isDarkMode ? '#1c1917' : '#fffbf5',
    borderRadius: theme.radius.md,
    padding: '12px 14px',
  };
  const muted = { color: c.textMuted, fontSize: theme.fontSize.sm };
  const chip = (tachyon: boolean) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    border: `1px solid ${tachyon ? (isDarkMode ? '#1e3a8a' : '#bfdbfe') : c.border}`,
    background: tachyon ? (isDarkMode ? '#172554' : '#eff6ff') : c.surface,
    color: c.text,
    borderRadius: theme.radius.sm,
    padding: '4px 10px',
    cursor: 'pointer',
    fontSize: theme.fontSize.base,
  });
  const count = (n: number) => <span style={{ color: c.primary, fontWeight: 700 }}>{n.toLocaleString()}</span>;
  const arrow = <span style={{ color: c.textMuted }}>→</span>;

  return (
    <div data-testid="evidence" style={box}>
      <div style={{ fontSize: theme.fontSize.sm, fontWeight: 700, color: c.textMuted, letterSpacing: '0.04em', marginBottom: '8px' }}>
        {title}
      </div>
      {!data && !failed && <span style={muted}>불러오는 중…</span>}
      {failed && <span style={{ ...muted, color: c.danger }}>근거 패턴 · 예외 키 수를 불러오지 못했습니다.</span>}
      {data && links.length === 0 && tLinks.length === 0 && (
        <span style={muted}>
          이 파일이 근거인 패턴 · 예외 키 없음
          {tFailed && <span style={{ marginLeft: '8px', color: c.danger }}>(tachyon 조회 실패)</span>}
        </span>
      )}
      {data && (links.length > 0 || tLinks.length > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {links.map((l) => (
            <button
              key={l.label}
              type="button"
              onClick={() => goTo(patternUrl(data.md5, l.kind))}
              title={`패턴 앱 ${l.label.split(' ')[0]} 탭에서 이 샘플로 거른 목록 (지금 탭에서 열림)`}
              style={chip(false)}
            >
              <b>{l.label}</b>
              {count(l.count)}
              {arrow}
            </button>
          ))}
          {data.cluster_id != null && data.ldb > 0 && (
            <span style={muted}>(속한 클러스터 {data.cluster_id})</span>
          )}
          {tLinks.map((l) => (
            <button
              key={l.label}
              type="button"
              onClick={() => goTo(tachyonUrl(data.md5, l.kind))}
              title={`패턴 앱 Tachyon ${T_KIND_LABEL[l.kind]} 탭에서 이 샘플 MD5 로 찾은 목록 (지금 탭에서 열림)`}
              style={chip(true)}
            >
              <b>{l.label}</b>
              {count(l.count)}
              {arrow}
            </button>
          ))}
          {tFailed && <span style={{ ...muted, color: c.danger }}>tachyon 조회 실패</span>}
          {links.length > 0 && (
            <span style={{ marginLeft: 'auto' }}>
              <Button variant="secondary" onClick={() => goTo(patternUrl(data.md5))}>
                전체 탭에서 보기
              </Button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
