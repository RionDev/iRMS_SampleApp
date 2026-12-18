import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { Button } from '@common/components/Button';
import type { GuideConfig } from '@common/components/GuideTour';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { useThemeStore } from '@common/stores/themeStore';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SampleLayout } from '../components/SampleLayout';
import { Feature, SAMPLE_APP } from '../features';
import { useRegisterJob } from '../hooks/useRegisterJob';
import { applyRegister, createRegisterJob, loadTypeMeta, type UploadProgress } from '../services/registerService';
import type { RegisterJob, RegisterPool, RegisterResultItem } from '../types/register';
import type { FilterMeta } from '../types/sample';
import { errorMessage } from '../utils/error';
import {
  RESULT_GROUP_LABEL,
  RESULT_KIND_LABEL,
  chipFor,
  continuesInPattern,
  fmtSize,
  isExtracted,
  jobDone,
  patternExtractUrl,
  resultGroup,
  whiteUnknown,
  type ChipTone,
  type ResultGroup,
} from '../utils/register';
import { typeSummary } from '../utils/typeNames';

/** 패턴 앱 — 키 예외 · 등록 권한이 있어야 "패턴 앱에서 이어서 하기" 링크를 보인다 */
const PATTERN_APP = '/pattern';
const PATTERN_EXCEPT = 'except';
const PATTERN_REGISTER = 'register';

const POOL_OPTIONS: { value: RegisterPool; label: string; desc: string }[] = [
  { value: 'black', label: 'Black', desc: '악성 확정 — 샘플 + 파일 타입, 원하면 시그니처까지' },
  { value: 'gray', label: 'Gray', desc: '의심 — 샘플 + 파일 타입만' },
  { value: 'white', label: '화이트', desc: '정상 — 단순 등록 또는 키 추출해서 예외' },
];

export const REGISTER_GUIDE: GuideConfig = {
  id: 'sample/register',
  steps: [
    { target: 'register-files', title: '파일 올리기', body: '등록할 파일을 끌어다 놓거나 눌러서 고릅니다. 여러 개를 한꺼번에 올릴 수 있고, 압축 파일은 풀지 않고 그 파일 하나로 등록합니다.' },
    { target: 'register-pool', title: '풀 · 옵션', body: 'Black · Gray · 화이트 중 하나를 고릅니다. Black 시그니처 추출 · 화이트 키 예외는 등록 뒤 패턴 앱 키 추출 화면에서 같은 작업으로 이어서 합니다.' },
    { target: 'register-preview', title: '미리보기', body: '올린 파일의 MD5 · 파일 타입과, 고른 풀로 등록하면 어떻게 되는지(새로 등록 · 이미 Black · Gray→Black 승격 · 화이트 — 건너뜀 등)를 보여 줍니다. 풀을 바꾸면 바로 다시 계산합니다.' },
    { target: 'register-apply', title: '등록', body: '실제로 바뀌는 파일(새로 등록 · 승격) 수가 버튼에 보입니다. 되돌리기는 없습니다.' },
    { target: 'register-result', title: '결과', body: '파일마다 성공 · 그대로 · 건너뜀 · 실패와 이유를 보여 줍니다. 이어서 할 일이 있으면 아래 링크로 패턴 앱에서 계속합니다.' },
  ],
};

const TONE_COLOR = (c: Record<string, string>): Record<ChipTone, string> => ({
  new: c.success,
  promote: c.primary,
  same: c.textMuted,
  skip: c.warning,
  wait: c.textMuted,
  fail: c.danger,
});

const GROUP_COLOR = (c: Record<string, string>): Record<ResultGroup, string> => ({
  ok: c.success,
  same: c.textMuted,
  skip: c.warning,
  fail: c.danger,
});

function Chip({ color, children }: { color: string; children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '1px 8px',
        borderRadius: '999px',
        border: `1px solid ${color}`,
        color,
        fontSize: theme.fontSize.sm,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}

function Card({ title, guide, right, children }: { title: string; guide: string; right?: ReactNode; children: ReactNode }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <section
      data-guide={guide}
      aria-label={title}
      style={{
        background: c.surface,
        border: `1px solid ${c.border}`,
        borderRadius: theme.radius.md,
        boxShadow: theme.shadow.card,
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <b style={{ fontSize: theme.fontSize.lg }}>{title}</b>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>{right}</div>
      </div>
      {children}
    </section>
  );
}

function RegisterContent() {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const pattern = useFeatures(PATTERN_APP);
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [pool, setPool] = useState<RegisterPool>('gray');
  const [signature, setSignature] = useState(false);
  const [whiteMode, setWhiteMode] = useState<'simple' | 'except'>('simple');
  const [created, setCreated] = useState<RegisterJob | null>(null);
  const [upload, setUpload] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [results, setResults] = useState<RegisterResultItem[] | null>(null);
  const [resultPool, setResultPool] = useState<RegisterPool | null>(null);
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const { job, error: pollError, refresh } = useRegisterJob(created);

  useEffect(() => {
    let active = true;
    loadTypeMeta()
      .then((m) => active && setMeta(m))
      .catch(() => undefined); // 이름 사전이 없으면 숫자로 보인다
    return () => {
      active = false;
    };
  }, []);

  const root = continuesInPattern(pool, signature, whiteMode);
  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
  };

  const reset = () => {
    setFiles([]);
    setCreated(null);
    setResults(null);
    setResultPool(null);
    setApplyError(null);
    setUploadError(null);
  };

  const start = async () => {
    if (!files.length || upload) return;
    setUploadError(null);
    setResults(null);
    setApplyError(null);
    setUpload({ loaded: 0, total: files.reduce((s, f) => s + f.size, 0) });
    try {
      const j = await createRegisterJob(files, root, setUpload);
      setCreated(j);
    } catch (e) {
      setUploadError(errorMessage(e));
    } finally {
      setUpload(null);
    }
  };

  const rows = job?.files ?? [];
  const chips = useMemo(() => rows.map((f) => chipFor(pool, f)), [rows, pool]);
  const actionable = chips.filter((ch) => ch.counts).length;
  const seqs = rows.filter(isExtracted).map((f) => f.seq);
  const extracting = !!job && !jobDone(job);

  const apply = async () => {
    if (!job || applying || !seqs.length) return;
    setApplying(true);
    setApplyError(null);
    try {
      const res = await applyRegister(job.job_id, pool, seqs);
      setResults(res.items);
      setResultPool(res.pool);
      void refresh();
    } catch (e) {
      setApplyError(errorMessage(e));
    } finally {
      setApplying(false);
    }
  };

  const counts = useMemo(() => {
    const out: Record<ResultGroup, number> = { ok: 0, same: 0, skip: 0, fail: 0 };
    results?.forEach((r) => (out[resultGroup(r.kind)] += 1));
    return out;
  }, [results]);

  const canContinue =
    !!job &&
    !!results &&
    !!resultPool &&
    continuesInPattern(resultPool, signature, whiteMode) &&
    (pattern.can(PATTERN_EXCEPT) || pattern.can(PATTERN_REGISTER));

  const muted: CSSProperties = { color: c.textMuted, fontSize: theme.fontSize.sm };
  const th: CSSProperties = { textAlign: 'left', padding: '8px 10px', borderBottom: `1px solid ${c.border}`, fontWeight: 600, ...muted, whiteSpace: 'nowrap' };
  const td: CSSProperties = { padding: '8px 10px', borderBottom: `1px solid ${c.border}`, fontSize: theme.fontSize.sm, verticalAlign: 'top' };
  const mono: CSSProperties = { ...td, fontFamily: 'monospace' };
  const tones = TONE_COLOR(c as unknown as Record<string, string>);
  const groups = GROUP_COLOR(c as unknown as Record<string, string>);
  const radio: CSSProperties = { display: 'inline-flex', gap: '6px', alignItems: 'center', color: c.text, fontSize: theme.fontSize.base };
  const totalSize = files.reduce((s, f) => s + f.size, 0);
  const rootChanged = !!job && job.root !== root;

  return (
    <div style={{ overflowY: 'auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Card
        title="1. 파일"
        guide="register-files"
        right={
          files.length > 0 && (
            <>
              <span style={muted}>
                {files.length}개 올림 · 합계 {fmtSize(totalSize)}
              </span>
              <Button type="button" variant="secondary" onClick={reset} disabled={!!upload || applying}>
                비우기
              </Button>
            </>
          )
        }
      >
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          style={{
            border: `2px dashed ${dragOver ? c.primary : c.border}`,
            borderRadius: theme.radius.md,
            padding: '22px',
            textAlign: 'center',
            color: c.textMuted,
            cursor: 'pointer',
            background: dragOver ? `color-mix(in srgb, ${c.primary} 8%, transparent)` : undefined,
          }}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            aria-label="올릴 파일"
            style={{ display: 'none' }}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          {files.length ? (
            <>
              <b style={{ color: c.text }}>
                파일 {files.length}개 · {fmtSize(totalSize)}
              </b>
              <br />
              <span style={muted}>
                {files.slice(0, 5).map((f) => f.name).join(', ')}
                {files.length > 5 ? ` 외 ${files.length - 5}개` : ''} — 더 놓으면 함께 올립니다
              </span>
            </>
          ) : (
            <>
              <b style={{ color: c.text }}>파일을 끌어다 놓거나 눌러서 고르세요</b>
              <br />
              <span style={muted}>여러 개 가능 · 압축 파일은 풀지 않고 그 파일 하나로 등록합니다</span>
            </>
          )}
        </label>
      </Card>

      <Card title="2. 풀" guide="register-pool">
        <div role="radiogroup" aria-label="풀" style={{ display: 'grid', gap: '8px' }}>
          {POOL_OPTIONS.map((o) => (
            <label key={o.value} style={radio}>
              <input type="radio" name="pool" value={o.value} checked={pool === o.value} onChange={() => setPool(o.value)} disabled={applying} />
              <b>{o.label}</b>
              <span style={muted}>{o.desc}</span>
            </label>
          ))}
        </div>
        {pool === 'black' && (
          <label style={{ ...radio, paddingLeft: '22px' }}>
            <input type="checkbox" checked={signature} onChange={(e) => setSignature(e.target.checked)} disabled={applying} />
            시그니처도 추출해서 등록 <span style={muted}>(패턴 앱에서 이어서)</span>
          </label>
        )}
        {pool === 'white' && (
          <div role="radiogroup" aria-label="화이트 옵션" style={{ display: 'flex', gap: '16px', paddingLeft: '22px', flexWrap: 'wrap' }}>
            <label style={radio}>
              <input type="radio" name="white-mode" checked={whiteMode === 'simple'} onChange={() => setWhiteMode('simple')} disabled={applying} />
              단순 등록
            </label>
            <label style={radio}>
              <input type="radio" name="white-mode" checked={whiteMode === 'except'} onChange={() => setWhiteMode('except')} disabled={applying} />
              키 추출해서 예외 <span style={muted}>(패턴 앱에서 이어서)</span>
            </label>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Button type="button" onClick={start} disabled={!files.length || !!upload || applying}>
            {job ? '다시 올려서 미리보기' : '올려서 미리보기'}
          </Button>
          {upload && (
            <span role="status" style={muted}>
              올리는 중 {upload.total ? Math.round((upload.loaded / upload.total) * 100) : 0}% ({fmtSize(upload.loaded)} / {fmtSize(upload.total)})
            </span>
          )}
          {rootChanged && (
            <span style={{ ...muted, color: c.warning }}>
              옵션이 올릴 때와 달라졌습니다 — 패턴 앱에서 이어 하려면 다시 올려 주세요
            </span>
          )}
        </div>
        {uploadError && (
          <p role="alert" style={{ color: c.danger, fontSize: theme.fontSize.sm, margin: 0 }}>
            올리지 못했습니다 — {uploadError}
          </p>
        )}
      </Card>

      {job && (
        <Card
          title={`3. 미리보기 ${job.files.length} 파일`}
          guide="register-preview"
          right={
            <>
              {extracting && (
                <span role="status" style={muted}>
                  판정하는 중 {job.progress.done} / {job.progress.total}
                </span>
              )}
              <span data-guide="register-apply">
                <Button type="button" onClick={apply} disabled={applying || extracting || actionable === 0}>
                  {applying ? '등록 중...' : `등록 (${actionable})`}
                </Button>
              </span>
            </>
          }
        >
          {pollError && (
            <p role="alert" style={{ color: c.warning, fontSize: theme.fontSize.sm, margin: 0 }}>
              진행을 읽지 못했습니다 — {pollError} (다시 시도하는 중)
            </p>
          )}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={th}>파일명</th>
                  <th style={th}>MD5</th>
                  <th style={th}>크기</th>
                  <th style={th}>파일 타입</th>
                  <th style={th}>처리</th>
                </tr>
              </thead>
              <tbody>
                {job.files.map((f, i) => (
                  <tr key={f.seq}>
                    <td style={{ ...td, wordBreak: 'break-all' }}>{f.name}</td>
                    <td style={mono}>{f.md5 ?? '-'}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{fmtSize(f.file_size ?? f.size)}</td>
                    <td style={td}>
                      {typeSummary(meta, f.type)}
                      {f.type_fail && <div style={{ ...muted, color: c.warning }}>파일 타입 판정 실패</div>}
                    </td>
                    <td style={td}>
                      <Chip color={tones[chips[i].tone]}>{chips[i].label}</Chip>
                      {f.status === 'fail' && f.message && <div style={{ ...muted, color: c.danger }}>{f.message}</div>}
                      {whiteUnknown(pool, f) && <div style={{ ...muted, color: c.warning }}>화이트 표를 확인하지 못했습니다 (등록 때 다시 봅니다)</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ ...muted, margin: 0 }}>"그대로" · "건너뜀" 줄은 등록 수에서 뺍니다. 되돌리기는 없습니다.</p>
          {applyError && (
            <p role="alert" style={{ color: c.danger, fontSize: theme.fontSize.sm, margin: 0, whiteSpace: 'pre-line' }}>
              등록하지 못했습니다 — {applyError}
            </p>
          )}
        </Card>
      )}

      {results && (
        <Card
          title={`4. 결과 — ${(['ok', 'same', 'skip', 'fail'] as ResultGroup[])
            .filter((g) => counts[g] > 0)
            .map((g) => `${RESULT_GROUP_LABEL[g]} ${counts[g]}`)
            .join(' · ') || '없음'}`}
          guide="register-result"
          right={
            <Button type="button" variant="secondary" onClick={reset}>
              새로 올리기
            </Button>
          }
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={th}>파일명</th>
                  <th style={th}>MD5</th>
                  <th style={th}>결과</th>
                  <th style={th}>이유 · 내용</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => {
                  const g = resultGroup(r.kind);
                  return (
                    <tr key={r.seq}>
                      <td style={{ ...td, wordBreak: 'break-all' }}>{r.name}</td>
                      <td style={mono}>{r.md5 ?? '-'}</td>
                      <td style={td}>
                        <Chip color={groups[g]}>{RESULT_GROUP_LABEL[g]}</Chip>{' '}
                        <span style={muted}>{RESULT_KIND_LABEL[r.kind] ?? r.kind}</span>
                      </td>
                      <td style={{ ...td, wordBreak: 'break-all' }}>{r.detail || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {canContinue && job && (
            <a href={patternExtractUrl(job.job_id)} style={{ color: c.primary, fontSize: theme.fontSize.base, fontWeight: 600 }}>
              패턴 앱에서 이어서 하기 — {resultPool === 'black' ? '시그니처 추출해서 등록' : '키 추출해서 예외'} →
            </a>
          )}
        </Card>
      )}
    </div>
  );
}

/** 샘플 등록 — 파일을 올려 Black · Gray · 화이트 풀로 등록 (목업 sample-round2 ③). 권한 register. API 는 pattern-service */
export function RegisterPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  return (
    <SampleLayout title="샘플 등록" guide={REGISTER_GUIDE}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {loaded && (can(Feature.REGISTER) ? <RegisterContent /> : <AppCenterMessage>샘플을 등록할 권한이 없습니다</AppCenterMessage>)}
      </div>
    </SampleLayout>
  );
}
