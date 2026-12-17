import { useEffect, useState } from 'react';
import { Button } from '@common/components/Button';
import { useThemeStore } from '@common/stores/themeStore';
import { getSamplePatterns } from '../services/sampleService';
import type { SamplePatterns, SampleRef } from '../types/sample';
import { goTo } from '../utils/goTo';

/** 패턴 앱 주소 — 종류 탭(kind) 또는 전체 탭, 근거 샘플(sample=md5)로 거른 목록 */
export function patternUrl(md5: string, kind?: string): string {
  const p = new URLSearchParams(kind ? { kind, sample: md5 } : { sample: md5 });
  return `/pattern/?${p.toString()}`;
}

type Link = { kind: string; label: string; count: number };

/** 개수가 있는 종류만 — 악성: 근거 패턴(HDB · HSB · IHB · MDB · LDB), 예외 · 화이트: 근거 예외 키(IHB · MDB 탭) */
export function evidenceLinks(p: SamplePatterns): Link[] {
  const rows: Link[] =
    p.pool_kind === 'malware'
      ? [
          { kind: 'hdb', label: 'HDB', count: p.hdb ?? 0 },
          { kind: 'hsb', label: 'HSB', count: p.hsb ?? 0 },
          { kind: 'ihb', label: 'IHB', count: p.ihb ?? 0 },
          { kind: 'mdb', label: 'MDB', count: p.mdb ?? 0 },
          { kind: 'ldb', label: 'LDB', count: p.ldb ?? 0 },
        ]
      : [
          { kind: 'ihb', label: 'IHB 예외 키', count: p.except_ihb ?? 0 },
          { kind: 'mdb', label: 'MDB 예외 키', count: p.except_mdb ?? 0 },
        ];
  return rows.filter((r) => r.count > 0);
}

/**
 * 상세 아래 상자 "이 샘플이 근거인 패턴"(악성) / "이 샘플이 근거인 예외 키"(예외 · 화이트) — 목업 sample-pools ② · ③.
 * 상세 본문이 뜬 뒤 따로 불러온다(예외 키 표는 근거 칸 인덱스가 없어 0.5초쯤).
 * 누르면 지금 탭을 패턴 앱으로 넘긴다(뒤로 가기로 돌아옴). 패턴 앱 보기 권한이 있을 때만 그린다(부르는 쪽이 판단).
 */
export function EvidencePatterns({ target }: { target: SampleRef }) {
  const { theme, isDarkMode } = useThemeStore();
  const c = theme.colors;
  const [data, setData] = useState<SamplePatterns | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setFailed(false);
    getSamplePatterns(target).then(
      (d) => active && setData(d),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [target]);

  const keys = target.pool !== 'malware';
  const title = keys ? '이 샘플이 근거인 예외 키' : '이 샘플이 근거인 패턴';
  const links = data ? evidenceLinks(data) : [];
  const box = {
    border: `1px solid ${isDarkMode ? '#9a3412' : '#fdba74'}`,
    background: isDarkMode ? '#1c1917' : '#fffbf5',
    borderRadius: theme.radius.md,
    padding: '12px 14px',
  };
  const muted = { color: c.textMuted, fontSize: theme.fontSize.sm };

  return (
    <div data-testid="evidence" style={box}>
      <div style={{ fontSize: theme.fontSize.sm, fontWeight: 700, color: c.textMuted, letterSpacing: '0.04em', marginBottom: '8px' }}>
        {title}
      </div>
      {!data && !failed && <span style={muted}>불러오는 중…</span>}
      {failed && <span style={{ ...muted, color: c.danger }}>{keys ? '근거 예외 키 수를' : '근거 패턴 수를'} 불러오지 못했습니다.</span>}
      {data && links.length === 0 && <span style={muted}>{keys ? '이 샘플이 근거인 예외 키 없음' : '이 샘플이 근거인 패턴 없음'}</span>}
      {data && links.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {links.map((l) => (
            <button
              key={l.kind}
              type="button"
              onClick={() => goTo(patternUrl(data.md5, l.kind))}
              title={`패턴 앱 ${l.label.split(' ')[0]} 탭에서 이 샘플로 거른 목록 (지금 탭에서 열림)`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                border: `1px solid ${c.border}`,
                background: c.surface,
                color: c.text,
                borderRadius: theme.radius.sm,
                padding: '4px 10px',
                cursor: 'pointer',
                fontSize: theme.fontSize.base,
              }}
            >
              <b>{l.label}</b>
              <span style={{ color: c.primary, fontWeight: 700 }}>{l.count.toLocaleString()}</span>
              <span style={{ color: c.textMuted }}>→</span>
            </button>
          ))}
          {data.pool_kind === 'malware' && data.cluster_id != null && (data.ldb ?? 0) > 0 && (
            <span style={muted}>(속한 클러스터 {data.cluster_id})</span>
          )}
          <span style={{ marginLeft: 'auto' }}>
            <Button variant="secondary" onClick={() => goTo(patternUrl(data.md5))}>
              전체 탭에서 보기
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}
