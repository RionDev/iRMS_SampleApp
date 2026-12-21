import { AppCenterMessage } from '@common/components/AppCenterMessage';
import { BaseTable, type TableColumn } from '@common/components/BaseTable';
import { Button } from '@common/components/Button';
import type { GuideConfig } from '@common/components/GuideTour';
import { StatusBadge, type StatusTone } from '@common/components/StatusBadge';
import { TableEmptyState } from '@common/components/TableEmptyState';
import { useAppAccess } from '@common/hooks/useAuth';
import { useFeatures } from '@common/hooks/useFeatures';
import { useThemeStore } from '@common/stores/themeStore';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SampleLayout } from '../components/SampleLayout';
import { MONO, Note } from '../components/ui';
import { Feature, SAMPLE_APP } from '../features';
import { useRegisterJob } from '../hooks/useRegisterJob';
import { applyRegister, createRegisterJob, loadTypeMeta, type UploadProgress } from '../services/registerService';
import type { RegisterFile, RegisterJob, RegisterPool, RegisterResultItem } from '../types/register';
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
  type Chip as PreviewChip,
  type ChipTone,
  type ResultGroup,
} from '../utils/register';
import { typeSummary } from '../utils/typeNames';

/** 패턴 앱 — 키 예외 · 등록 권한이 있어야 "패턴 앱에서 이어서 하기" 링크를 보인다 */
const PATTERN_APP = '/pattern';
const PATTERN_EXCEPT = 'except';
const PATTERN_REGISTER = 'register';

const DESCRIPTION = '파일을 올려 Black · Gray · 화이트로 등록합니다. 올린 뒤 미리보기로 무엇이 바뀌는지 보고 등록합니다.';

const POOL_OPTIONS: { value: RegisterPool; label: string; desc: string }[] = [
  { value: 'black', label: 'Black', desc: '악성 확정 — 샘플 + 파일 타입, 원하면 시그니처까지' },
  { value: 'gray', label: 'Gray', desc: '의심 — 샘플 + 파일 타입만' },
  { value: 'white', label: '화이트', desc: '정상 — 단순 등록 또는 키 추출해서 예외' },
];

export const REGISTER_GUIDE: GuideConfig = {
  id: 'sample/register@2',
  steps: [
    { target: 'register-files', title: '1. 파일', body: '등록할 파일을 끌어다 놓거나 눌러서 고릅니다. 여러 개를 한꺼번에 올릴 수 있고, 압축 파일은 풀지 않고 그 파일 하나로 등록합니다. [비우기]로 고른 파일을 지웁니다.' },
    { target: 'register-pool', title: '2. 풀 · 옵션', body: 'Black · Gray · 화이트 중 하나를 고릅니다. 고른 풀 칸 안에 그 풀의 옵션이 열립니다 — Black 은 시그니처 추출, 화이트는 단순 등록 · 키 추출해서 예외. 시그니처 추출 · 키 예외는 등록 뒤 패턴 앱 키 추출 화면에서 같은 작업으로 이어서 합니다.' },
    { target: 'register-upload', title: '올려서 미리보기', body: '파일과 풀을 고른 뒤 누르면 파일을 올리고 오른쪽에 미리보기가 뜹니다. 옵션을 바꿨으면 [다시 올려서 미리보기]로 다시 올립니다.' },
    { target: 'register-preview', title: '3. 미리보기', body: '올린 파일의 MD5 · 파일 타입과, 고른 풀로 등록하면 어떻게 되는지(새로 등록 · 이미 Black · Gray→Black 승격 · 화이트 — 건너뜀 등)를 보여 줍니다. 풀을 바꾸면 바로 다시 계산합니다.' },
    { target: 'register-apply', title: '등록', body: '실제로 바뀌는 파일(새로 등록 · 승격) 수가 버튼에 보입니다. 되돌리기는 없습니다.' },
    { target: 'register-result', title: '4. 결과', body: '미리보기 자리에 파일마다 성공 · 그대로 · 건너뜀 · 실패와 이유를 보여 줍니다. 이어서 할 일이 있으면 아래 링크로 패턴 앱에서 계속합니다. [새로 올리기]로 처음부터 다시 합니다.' },
  ],
};

/** 미리보기 처리 배지 색 — 새로 등록 success · 승격 info · 그대로 muted · 건너뜀 warning · 실패 danger */
const PREVIEW_TONE: Record<ChipTone, StatusTone> = {
  new: 'success',
  promote: 'info',
  same: 'muted',
  skip: 'warning',
  wait: 'muted',
  fail: 'danger',
};

/** 등록 결과 배지 색 — 성공 success · 그대로 muted · 건너뜀 warning · 실패 danger */
const RESULT_TONE: Record<ResultGroup, StatusTone> = {
  ok: 'success',
  same: 'muted',
  skip: 'warning',
  fail: 'danger',
};

/** 카드 — 머리 48px(제목 · 흐린 요약 · 오른쪽 단추) + 본문 */
function Card({ title, meta, guide, right, grow, children }: {
  title: string;
  meta?: ReactNode;
  guide: string;
  right?: ReactNode;
  /** 남은 높이를 다 가져간다 (오른쪽 미리보기 · 결과) */
  grow?: boolean;
  children: ReactNode;
}) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <section
      data-guide={guide}
      aria-label={title}
      style={{
        background: c.surface,
        border: `1px solid ${c.border}`,
        borderRadius: theme.radius.lg,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        minWidth: 0,
        overflow: 'hidden',
        ...(grow ? { flex: 1 } : { flex: 'none' }),
      }}
    >
      <div style={{ flex: '0 0 48px', display: 'flex', alignItems: 'center', gap: '10px', padding: '0 16px', borderBottom: `1px solid ${c.border}`, minWidth: 0 }}>
        <h2 style={{ margin: 0, fontSize: theme.fontSize.base, fontWeight: 600, color: c.text, whiteSpace: 'nowrap' }}>{title}</h2>
        {meta && <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{meta}</span>}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', flex: 'none' }}>{right}</div>
      </div>
      {children}
    </section>
  );
}

/** 카드 아래 흐린 한 줄 (위 1px 선) */
function Foot({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderTop: `1px solid ${c.border}`, fontSize: theme.fontSize.sm, color: c.textMuted }}>
      {children}
    </div>
  );
}

function UploadIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

/** 파일명 위 · MD5 아래 두 줄 칸 */
function NameMd5({ name, md5 }: { name: string; md5: string | null }) {
  const { theme } = useThemeStore();
  const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  return (
    <div style={{ lineHeight: '17px', minWidth: 0, padding: '4px 0' }}>
      <div title={name} style={{ ...cut, fontFamily: MONO, fontSize: theme.fontSize.sm, color: theme.colors.text }}>
        {name}
      </div>
      <div style={{ ...cut, fontFamily: MONO, fontSize: theme.fontSize.xs, color: theme.colors.textMuted }}>{md5 ?? '-'}</div>
    </div>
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

  const rows = useMemo(() => job?.files ?? [], [job]);
  const chips = useMemo(() => rows.map((f) => chipFor(pool, f)), [rows, pool]);
  const chipBySeq = useMemo(() => new Map(rows.map((f, i) => [f.seq, chips[i]] as [number, PreviewChip])), [rows, chips]);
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
  const sub = (color: string, text: ReactNode) => <div style={{ ...muted, color, lineHeight: '16px', whiteSpace: 'normal' }}>{text}</div>;
  const totalSize = files.reduce((s, f) => s + f.size, 0);
  const rootChanged = !!job && job.root !== root;
  const LIST_MAX = 4;

  // ---- 1. 파일 ----
  const fileCard = (
    <Card
      title="1. 파일"
      guide="register-files"
      right={
        files.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={!!upload || applying}>
            비우기
          </Button>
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
          margin: '16px',
          border: `1.5px dashed ${dragOver ? c.primary : c.borderStrong}`,
          borderRadius: theme.radius.lg,
          padding: files.length ? '12px 16px' : '22px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '4px',
          textAlign: 'center',
          fontSize: theme.fontSize.base,
          color: c.text,
          cursor: 'pointer',
          background: dragOver ? c.primarySoft : undefined,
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
          <span>
            <b>파일 {files.length}개</b> <span style={muted}>· 합계 {fmtSize(totalSize)} — 더 놓으면 함께 올립니다</span>
          </span>
        ) : (
          <>
            <span style={{ color: c.textMuted, display: 'inline-flex' }}>
              <UploadIcon />
            </span>
            <b>파일을 끌어다 놓거나 눌러서 고르세요</b>
            <span style={muted}>여러 개 가능 · 압축 파일은 풀지 않고 그 파일 하나로 등록합니다</span>
          </>
        )}
      </label>
      {files.length > 0 && (
        <div style={{ margin: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: theme.fontSize.sm, color: c.textSecondary }}>
          {files.slice(0, LIST_MAX).map((f, i) => (
            <div key={`${i}-${f.name}`} style={{ display: 'flex', gap: '8px' }}>
              <span title={f.name} style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: MONO, color: c.text }}>
                {f.name}
              </span>
              <span style={{ fontVariantNumeric: 'tabular-nums', flex: 'none' }}>{fmtSize(f.size)}</span>
            </div>
          ))}
          {files.length > LIST_MAX && <span style={{ color: c.textMuted }}>외 {files.length - LIST_MAX}개</span>}
        </div>
      )}
    </Card>
  );

  // ---- 2. 풀 (고른 풀 칸 안에 그 풀의 옵션) ----
  const radio: CSSProperties = { display: 'inline-flex', gap: '6px', alignItems: 'center', color: c.text, fontSize: theme.fontSize.base, cursor: applying ? 'default' : 'pointer' };
  const poolOption = (o: (typeof POOL_OPTIONS)[number]) => {
    const on = pool === o.value;
    return (
      <div
        key={o.value}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
          padding: '10px 12px',
          border: `1px solid ${on ? c.primarySoftBorder : c.border}`,
          borderRadius: theme.radius.md,
          background: on ? c.primarySoft : undefined,
        }}
      >
        <label style={radio}>
          <input type="radio" name="pool" value={o.value} checked={on} onChange={() => setPool(o.value)} disabled={applying} />
          <b style={{ fontWeight: 600 }}>{o.label}</b>
        </label>
        <span style={{ ...muted, color: c.textSecondary, paddingLeft: '22px' }}>{o.desc}</span>
        {on && o.value === 'black' && (
          <div style={{ padding: '6px 0 0 22px' }}>
            <label style={radio}>
              <input type="checkbox" checked={signature} onChange={(e) => setSignature(e.target.checked)} disabled={applying} />
              시그니처도 추출해서 등록 <span style={muted}>(패턴 앱에서 이어서)</span>
            </label>
          </div>
        )}
        {on && o.value === 'white' && (
          <div role="radiogroup" aria-label="화이트 옵션" style={{ padding: '6px 0 0 22px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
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
      </div>
    );
  };
  const poolCard = (
    <Card title="2. 풀" guide="register-pool">
      <div style={{ padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div role="radiogroup" aria-label="풀" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {POOL_OPTIONS.map(poolOption)}
        </div>
        <div data-guide="register-upload" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
          {/* 이 단계의 주 단추 — 미리보기가 뜬 뒤에는 "등록 (n)" 이 주 단추라 보통 단추로 */}
          <Button type="button" variant={job ? 'secondary' : 'primary'} onClick={start} disabled={!files.length || !!upload || applying}>
            <UploadIcon size={14} />
            {job ? '다시 올려서 미리보기' : '올려서 미리보기'}
          </Button>
          {upload && (
            <span role="status" style={muted}>
              올리는 중 {upload.total ? Math.round((upload.loaded / upload.total) * 100) : 0}% ({fmtSize(upload.loaded)} / {fmtSize(upload.total)})
            </span>
          )}
        </div>
        {rootChanged && <Note tone="warning">옵션이 올릴 때와 달라졌습니다 — 패턴 앱에서 이어 하려면 다시 올려 주세요</Note>}
        {uploadError && <Note tone="danger">올리지 못했습니다 — {uploadError}</Note>}
      </div>
    </Card>
  );

  // ---- 오른쪽: 3. 미리보기 → 4. 결과 (같은 자리) ----
  const tableWrap: CSSProperties = { flex: 1, minHeight: 0, overflow: 'auto' };
  let right: ReactNode;
  if (results) {
    const resultCols: TableColumn<RegisterResultItem>[] = [
      { key: 'name', label: '파일명 · MD5', render: (r) => <NameMd5 name={r.name} md5={r.md5} /> },
      {
        key: 'group',
        label: '결과',
        width: '104px',
        render: (r) => {
          const g = resultGroup(r.kind);
          return <StatusBadge tone={RESULT_TONE[g]}>{RESULT_GROUP_LABEL[g]}</StatusBadge>;
        },
      },
      {
        key: 'detail',
        label: '이유 · 내용',
        width: '40%',
        render: (r) => {
          const g = resultGroup(r.kind);
          const kind = RESULT_KIND_LABEL[r.kind] ?? r.kind;
          // 결과 배지와 같은 말(실패 · 그대로)은 되풀이하지 않는다
          const showKind = kind !== RESULT_GROUP_LABEL[g];
          return (
            <span title={[showKind ? kind : '', r.detail].filter(Boolean).join(' · ')} style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {showKind && <span style={{ color: c.textSecondary }}>{kind}</span>}
              {showKind && r.detail && <span style={{ color: c.textMuted }}> · </span>}
              {r.detail ? <span style={{ color: c.textMuted }}>{r.detail}</span> : !showKind && <span style={{ color: c.textMuted }}>-</span>}
            </span>
          );
        },
      },
    ];
    const summary =
      (['ok', 'same', 'skip', 'fail'] as ResultGroup[])
        .filter((g) => counts[g] > 0)
        .map((g) => `${RESULT_GROUP_LABEL[g]} ${counts[g]}`)
        .join(' · ') || '없음';
    right = (
      <Card
        title="4. 결과"
        meta={summary}
        guide="register-result"
        grow
        right={
          <Button type="button" variant="secondary" onClick={reset}>
            새로 올리기
          </Button>
        }
      >
        <div style={tableWrap}>
          <BaseTable items={results} columns={resultCols} rowKey={(r) => r.seq} stickyHeader />
        </div>
        {canContinue && job && (
          <Foot>
            <a href={patternExtractUrl(job.job_id)} style={{ color: c.primarySoftText, fontSize: theme.fontSize.base, fontWeight: 600, textDecoration: 'none' }}>
              패턴 앱에서 이어서 하기 — {resultPool === 'black' ? '시그니처 추출해서 등록' : '키 추출해서 예외'} →
            </a>
            <span style={{ marginLeft: 'auto' }}>지금 탭에서 열립니다</span>
          </Foot>
        )}
      </Card>
    );
  } else if (job) {
    const previewCols: TableColumn<RegisterFile>[] = [
      { key: 'name', label: '파일명 · MD5', render: (f) => <NameMd5 name={f.name} md5={f.md5} /> },
      {
        key: 'size',
        label: '크기',
        width: '88px',
        align: 'right',
        muted: true,
        render: (f) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtSize(f.file_size ?? f.size)}</span>,
      },
      {
        key: 'type',
        label: '파일 타입',
        width: '22%',
        render: (f) => (
          <div style={{ minWidth: 0 }}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{typeSummary(meta, f.type)}</div>
            {f.type_fail && sub(c.warningSoftText, '파일 타입 판정 실패')}
          </div>
        ),
      },
      {
        key: 'chip',
        label: '처리',
        width: '28%',
        render: (f) => {
          const ch = chipBySeq.get(f.seq);
          return (
            <div style={{ minWidth: 0, padding: '4px 0' }}>
              {ch && <StatusBadge tone={PREVIEW_TONE[ch.tone]}>{ch.label}</StatusBadge>}
              {f.status === 'fail' && f.message && sub(c.dangerSoftText, f.message)}
              {whiteUnknown(pool, f) && sub(c.warningSoftText, '화이트 표를 확인하지 못했습니다 (등록 때 다시 봅니다)')}
            </div>
          );
        },
      },
    ];
    right = (
      <Card
        title="3. 미리보기"
        meta={
          <span role={extracting ? 'status' : undefined}>
            {job.files.length} 파일 · {extracting ? '판정하는 중' : '판정'} {job.progress.done} / {job.progress.total}
          </span>
        }
        guide="register-preview"
        grow
        right={
          <span data-guide="register-apply">
            <Button type="button" onClick={apply} disabled={applying || extracting || actionable === 0}>
              {applying ? '등록 중...' : `등록 (${actionable})`}
            </Button>
          </span>
        }
      >
        {(pollError || applyError) && (
          <div style={{ padding: '12px 16px 0', display: 'flex', flexDirection: 'column', gap: '8px', flex: 'none' }}>
            {pollError && <Note tone="warning">진행을 읽지 못했습니다 — {pollError} (다시 시도하는 중)</Note>}
            {applyError && (
              <Note tone="danger" style={{ whiteSpace: 'pre-line' }}>
                등록하지 못했습니다 — {applyError}
              </Note>
            )}
          </div>
        )}
        <div style={tableWrap}>
          <BaseTable items={job.files} columns={previewCols} rowKey={(f) => f.seq} stickyHeader />
        </div>
        <Foot>"그대로" · "건너뜀" · "추출 실패" 줄은 등록 수에서 뺍니다. 되돌리기는 없습니다.</Foot>
      </Card>
    );
  } else {
    right = (
      <Card title="3. 미리보기" guide="register-preview" grow>
        <TableEmptyState>
          <b style={{ color: c.text, fontWeight: 600 }}>파일을 올리면 여기서 미리 봅니다.</b>
          <span style={{ color: c.textMuted, maxWidth: '520px' }}>
            파일마다 MD5 · 파일 타입과, 고른 풀로 등록하면 어떻게 되는지(새로 등록 · 이미 Black · Gray→Black 승격 · 화이트 — 건너뜀)를 보여 줍니다.
          </span>
        </TableEmptyState>
      </Card>
    );
  }

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '400px minmax(0, 1fr)', gap: '16px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 0, overflowY: 'auto' }}>
        {fileCard}
        {poolCard}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>{right}</div>
    </div>
  );
}

/** 샘플 등록 — 파일을 올려 Black · Gray · 화이트 풀로 등록 (목업 sample-round2 ③). 권한 register. API 는 pattern-service. 왼쪽 400px 1 파일 · 2 풀, 오른쪽 3 미리보기 → 4 결과 */
export function RegisterPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  return (
    <SampleLayout title="샘플 등록" description={DESCRIPTION} guide={REGISTER_GUIDE}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {loaded && (can(Feature.REGISTER) ? <RegisterContent /> : <AppCenterMessage>샘플을 등록할 권한이 없습니다</AppCenterMessage>)}
      </div>
    </SampleLayout>
  );
}
