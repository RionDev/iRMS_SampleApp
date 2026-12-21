import { Button } from '@common/components/Button';
import { Modal } from '@common/components/Modal';
import { useFeatures } from '@common/hooks/useFeatures';
import { useThemeStore } from '@common/stores/themeStore';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Feature, SAMPLE_APP } from '../features';
import { applyReclassify, loadTypeMeta, previewReclassify } from '../services/registerService';
import type { ReclassifyApplyResult, ReclassifyPreviewItem, ReclassifyRef } from '../types/register';
import type { FilterMeta, SampleSummary } from '../types/sample';
import { errorMessage } from '../utils/error';
import { poolKind } from '../utils/pool';
import {
  PREVIEW_CHUNK,
  RECLASSIFY_MAX,
  applicable,
  changedKeys,
  chunks,
  reasonText,
  reclassifyRef,
  shortMd5,
} from '../utils/reclassify';
import { TYPE_KEYS, TYPE_LABEL, typeName } from '../utils/typeNames';
import { MONO, Note } from './ui';

const refKey = (r: ReclassifyRef) => `${r.pool_kind}:${r.id}`;

/**
 * 타입 다시 판정 창 (목업 sample-round2 ④). 열면 5개씩 나눠 미리보기를 차례로 받고(게이트웨이 60초),
 * 한 줄이면 9칸 지금 | 새 값, 여러 줄이면 줄마다 "바뀌는 칸 · 지금 → 새 값". 바뀌는 줄만 미리 체크, 적용은 한 번에.
 */
export function ReclassifyDialog({
  refs,
  title,
  onClose,
  onApplied,
}: {
  refs: ReclassifyRef[];
  title: string;
  onClose: () => void;
  /** 하나라도 적용되면 부른다 (상세 다시 읽기) */
  onApplied?: () => void;
}) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const [items, setItems] = useState<ReclassifyPreviewItem[]>([]);
  const [done, setDone] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<ReclassifyApplyResult[] | null>(null);
  const single = refs.length === 1;

  useEffect(() => {
    let active = true;
    setItems([]);
    setDone(0);
    setChecked(new Set());
    setLoadError(null);
    loadTypeMeta()
      .then((m) => active && setMeta(m))
      .catch(() => undefined); // 이름 사전을 못 받으면 숫자로 보인다
    (async () => {
      for (const part of chunks(refs, PREVIEW_CHUNK)) {
        try {
          const got = await previewReclassify(part);
          if (!active) return;
          setItems((prev) => [...prev, ...got]);
          setChecked((prev) => {
            const next = new Set(prev);
            got.filter(applicable).forEach((it) => next.add(refKey(it)));
            return next;
          });
          setDone((n) => n + part.length);
        } catch (e) {
          if (!active) return;
          setLoadError(errorMessage(e));
          return;
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [refs]);

  const total = refs.length;
  const loading = done < total && !loadError;
  const toApply = useMemo(() => items.filter((it) => applicable(it) && checked.has(refKey(it))), [items, checked]);

  const toggle = (k: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const apply = async () => {
    if (!toApply.length) return;
    setBusy(true);
    setError(null);
    try {
      const res = await applyReclassify(toApply.map((it) => ({ pool_kind: it.pool_kind, id: it.id, type: it.new! })));
      const bad = res.filter((r) => !r.ok);
      if (res.some((r) => r.ok)) onApplied?.();
      if (bad.length) setFailed(bad);
      else onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const muted: CSSProperties = { color: c.textMuted, fontSize: theme.fontSize.sm };
  // 창 안 작은 표 — 테두리 · 머리 32 (패턴 앱 useMiniTable 과 같은 모양)
  const wrap: CSSProperties = { border: `1px solid ${c.border}`, borderRadius: theme.radius.md, overflow: 'auto' };
  const table: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: theme.fontSize.base, color: c.text, tableLayout: 'fixed' };
  const th: CSSProperties = {
    position: 'sticky',
    top: 0,
    height: '32px',
    padding: '0 12px',
    background: c.tableHead,
    color: c.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: 600,
    textAlign: 'left',
    whiteSpace: 'nowrap',
    borderBottom: `1px solid ${c.border}`,
  };
  const td: CSSProperties = { padding: '7px 12px', borderBottom: `1px solid ${c.borderSubtle}`, verticalAlign: 'top', overflowWrap: 'anywhere' };
  const hi: CSSProperties = { background: c.warningSoft };
  const changedCount = items.filter(applicable).length;
  const applicableKeys = items.filter(applicable).map(refKey);
  const allChecked = applicableKeys.length > 0 && applicableKeys.every((k) => checked.has(k));
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(applicableKeys));

  const one = single ? items[0] : undefined;
  const w = single ? 512 : 812;

  return (
    <Modal isOpen onClose={busy ? () => undefined : onClose} title={title} maxWidth={w + 48}>
      <div style={{ width: `min(${w}px, 80vw)`, fontSize: theme.fontSize.base, color: c.text, display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {loading && (
          <p role="status" style={{ ...muted, margin: 0 }}>
            판정하는 중… {done} / {total}
          </p>
        )}
        {loadError && (
          <Note tone="danger">
            판정하지 못했습니다 — {loadError} ({done} / {total} 까지 받음)
          </Note>
        )}

        {single && one && (
          <>
            {one.reason ? (
              <Note tone="danger">판정 못 함 — {reasonText(one)}</Note>
            ) : (
              <div style={wrap}>
                <table style={table}>
                  <thead>
                    <tr>
                      <th style={{ ...th, width: '110px' }}>칸</th>
                      <th style={th}>지금 값</th>
                      <th style={th}>새 값</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TYPE_KEYS.map((k, i) => {
                      const ch = one.changed.includes(k);
                      const last = i === TYPE_KEYS.length - 1 ? { borderBottom: 'none' } : null;
                      return (
                        <tr key={k} data-changed={ch ? 'true' : undefined} style={ch ? hi : undefined}>
                          <td style={{ ...td, ...last, color: c.textSecondary }}>{TYPE_LABEL[k]}</td>
                          <td style={{ ...td, ...last }}>{typeName(meta, k, one.current?.[k])}</td>
                          <td style={{ ...td, ...last, fontWeight: ch ? 600 : undefined }}>{typeName(meta, k, one.new?.[k])}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {!one.reason && (
              <p style={{ ...muted, margin: 0 }}>
                {one.changed.length
                  ? `바뀌는 칸 ${one.changed.length}개 (노란 줄). 적용하면 검색 · 통계에 새 값이 쓰입니다.`
                  : '바뀌는 칸 없음'}
              </p>
            )}
          </>
        )}

        {!single && items.length > 0 && (
          <>
            <div style={{ ...wrap, maxHeight: '420px' }}>
              <table style={table}>
                <thead>
                  <tr>
                    <th style={{ ...th, width: '36px', padding: 0, textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        aria-label="바뀌는 줄 모두 적용"
                        disabled={applicableKeys.length === 0}
                        checked={allChecked}
                        onChange={toggleAll}
                        style={{ margin: 0, verticalAlign: 'middle' }}
                      />
                    </th>
                    <th style={{ ...th, width: '262px' }}>MD5</th>
                    <th style={{ ...th, width: '120px' }}>바뀌는 칸</th>
                    <th style={th}>지금 → 새 값</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const k = refKey(it);
                    const can = applicable(it);
                    const keys = changedKeys(it);
                    return (
                      <tr key={k}>
                        <td style={{ ...td, padding: '7px 0', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            aria-label={`${it.md5 ?? k} 적용`}
                            disabled={!can}
                            checked={can && checked.has(k)}
                            onChange={() => toggle(k)}
                            style={{ margin: 0, verticalAlign: 'middle' }}
                          />
                        </td>
                        <td style={{ ...td, fontFamily: MONO, fontSize: theme.fontSize.sm }} title={it.md5 ?? undefined}>
                          {it.md5 ?? `${it.pool_kind} #${it.id}`}
                        </td>
                        {it.reason ? (
                          <>
                            <td style={{ ...td, color: c.dangerSoftText }}>판정 못 함</td>
                            <td style={{ ...td, color: c.textMuted }}>{reasonText(it)}</td>
                          </>
                        ) : keys.length ? (
                          <>
                            <td style={td}>{keys.map((key) => TYPE_LABEL[key]).join(' · ')}</td>
                            <td style={td}>
                              {keys.map((key, i) => (
                                <span key={key}>
                                  {i > 0 && ' · '}
                                  {typeName(meta, key, it.current?.[key])} → <b style={{ fontWeight: 600 }}>{typeName(meta, key, it.new?.[key])}</b>
                                </span>
                              ))}
                            </td>
                          </>
                        ) : (
                          <>
                            <td style={{ ...td, color: c.textMuted }}>바뀌는 칸 없음</td>
                            <td style={td} />
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p style={{ ...muted, margin: 0 }}>
              바뀌는 줄 {changedCount}개. 바뀌는 줄만 체크되어 있고, 체크한 줄만 적용합니다. 한 번에 최대 {RECLASSIFY_MAX}개.
            </p>
          </>
        )}

        {failed && (
          <Note tone="danger">
            적용하지 못한 {failed.length}개:
            {failed.map((f) => (
              <div key={refKey(f)}>
                {f.pool_kind} #{f.id} — {f.detail || '실패'}
              </div>
            ))}
          </Note>
        )}
        {error && (
          <Note tone="danger" style={{ whiteSpace: 'pre-line' }}>
            {error}
          </Note>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', borderTop: `1px solid ${c.border}`, marginTop: '20px', paddingTop: '16px' }}>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy} autoFocus>
          {failed ? '닫기' : '취소'}
        </Button>
        {!failed && (
          <Button type="button" onClick={apply} disabled={loading || toApply.length === 0} busy={busy} busyLabel="적용 중...">
            {single ? '적용' : `적용 (${toApply.length})`}
          </Button>
        )}
      </div>
    </Modal>
  );
}

const NO_FILE = '저장소에 파일이 없어 다시 판정할 수 없습니다.';

/** 상세 서랍 "파일 타입 상세" 머리 오른쪽 작은 버튼 — reclassify 권한, 악성 · 예외 풀만. 파일이 없으면 끄고 이유 툴팁 */
export function ReclassifyButton({
  target,
  md5,
  downloadable,
  onApplied,
}: {
  target: ReclassifyRef | null;
  md5: string;
  downloadable: boolean;
  onApplied: () => void;
}) {
  const { can } = useFeatures(SAMPLE_APP);
  const [open, setOpen] = useState(false);
  const kind = target?.pool_kind;
  const id = target?.id;
  // 부모가 그릴 때마다 새 객체를 주므로 값으로 묶는다 (창이 미리보기를 다시 부르지 않게)
  const refs = useMemo<ReclassifyRef[]>(() => (kind && id != null ? [{ pool_kind: kind, id }] : []), [kind, id]);
  if (!target || !can(Feature.RECLASSIFY)) return null;
  return (
    <>
      <span data-guide="sample-reclassify" title={downloadable ? undefined : NO_FILE}>
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)} disabled={!downloadable}>
          타입 다시 판정
        </Button>
      </span>
      {open && (
        <ReclassifyDialog refs={refs} title={`타입 다시 판정 — ${shortMd5(md5)}`} onClose={() => setOpen(false)} onApplied={onApplied} />
      )}
    </>
  );
}

/** 검색 결과 표 위 "타입 다시 판정 (n)" — 고른 줄 중 악성 · 예외 풀만, 최대 100개 */
export function ReclassifyAction({ selected }: { selected: SampleSummary[] }) {
  const { can } = useFeatures(SAMPLE_APP);
  const [open, setOpen] = useState<ReclassifyRef[] | null>(null);
  if (!can(Feature.RECLASSIFY)) return null;
  const refs = selected.map((s) => reclassifyRef(poolKind(s), s.id)).filter((r): r is ReclassifyRef => r !== null);
  const over = refs.length > RECLASSIFY_MAX;
  const why = refs.length === 0 ? '악성 · 예외 풀 줄을 고르세요' : over ? `한 번에 최대 ${RECLASSIFY_MAX}개` : undefined;
  return (
    <>
      <span data-guide="sample-reclassify-many" title={why} style={{ flex: 'none' }}>
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(refs)} disabled={!!why}>
          타입 다시 판정{refs.length ? ` (${refs.length})` : ''}
        </Button>
      </span>
      {open && <ReclassifyDialog refs={open} title={`타입 다시 판정 — 고른 ${open.length}개`} onClose={() => setOpen(null)} />}
    </>
  );
}
