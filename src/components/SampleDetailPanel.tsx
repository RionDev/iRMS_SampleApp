import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@common/components/Button';
import { Chip } from '@common/components/StatusBadge';
import { useFeatures } from '@common/hooks/useFeatures';
import { useThemeStore } from '@common/stores/themeStore';
import { Feature, SAMPLE_APP } from '../features';
import { loadTypeMeta } from '../services/registerService';
import { downloadSample, extractErrorDetail, getSampleDetail } from '../services/sampleService';
import { BATCH_ZIP_PASSWORD, type SampleDetail, type SampleRef } from '../types/sample';
import { detectionColor, formatDate, formatSize, saveBlob, storageStatusLabel } from '../utils/format';
import { POOL_LABEL } from '../utils/pool';
import { CopyButton } from './CopyButton';
import { EvidencePatterns } from './EvidencePatterns';
import { ReclassifyButton } from './ReclassifyDialog';
import { DrawerShell, KV, MONO, SectionTitle } from './ui';

/** 패턴 앱 — "이 샘플이 근거인 패턴" 상자는 패턴 앱 보기 권한이 있을 때만 */
const PATTERN_APP = '/pattern';
const PATTERN_VIEW = 'view';

// 받기 실패 — 파일 없음 · 연결 실패를 나눠 알린다 (목업 tachyon v3 ⑤, 패턴 앱 Tachyon 상세와 같은 말)
export const DOWNLOAD_ERROR_LABEL: Record<string, string> = {
  not_stored: '보관 중인 샘플이 아니어서 다운로드할 수 없습니다.',
  file_missing: '저장소에 파일이 없어요. 저장 서버에서 지워졌거나 옮겨졌어요.',
  fetch_failed: '저장소에 연결하지 못했어요. 잠시 뒤 다시 받아 주세요.',
};

/** 이름-값 칸 이름 폭 (목업 84) */
const LABEL_W = 84;

const TYPE_FIELD_LABELS: [keyof NonNullable<SampleDetail['type']>, string][] = [
  ['spectype', '세부 타입'],
  ['compiler', '컴파일러'],
  ['linker', '링커'],
  ['library', '라이브러리'],
  ['crypter', '크립터'],
  ['overlay', '오버레이'],
  ['resource', '리소스'],
];

function Muted({ children }: { children: ReactNode }) {
  const { theme } = useThemeStore();
  return <span style={{ color: theme.colors.textMuted }}>{children}</span>;
}

/** 해시 — 고정폭 글자 + (값이 있으면) 복사 아이콘, 없으면 흐린 "없음" */
function Hash({ value, copy }: { value: string | null | undefined; copy?: boolean }) {
  if (!value) return <Muted>없음</Muted>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: '4px', maxWidth: '100%' }}>
      <span style={{ fontFamily: MONO, overflowWrap: 'anywhere', minWidth: 0 }}>{value}</span>
      {copy && (
        <span style={{ marginTop: '-2px' }}>
          <CopyButton text={value} />
        </span>
      )}
    </span>
  );
}

/** 포맷 · 분류 — 있는 값만 " · " 로 잇고, 둘 다 없으면 "없음" */
function joinOrNone(...values: (string | null | undefined)[]): ReactNode {
  const v = values.filter((x): x is string => !!x);
  return v.length ? v.join(' · ') : <Muted>없음</Muted>;
}

/** 크기 — "41.6 KB (42,559 bytes)" */
function Size({ bytes }: { bytes: number }) {
  return (
    <>
      {formatSize(bytes)} <Muted>({bytes.toLocaleString()} bytes)</Muted>
    </>
  );
}

/**
 * 칸 격자 — 테두리 상자 안에 cols 칸씩, 칸 사이는 옅은 선 (목업 .sample-ty).
 * 칸마다 위 작은 흐린 이름 + 아래 값. 마지막 줄은 빈 칸으로 채운다.
 */
function CellGrid({ cols, cells, mono }: { cols: number; cells: { label: string; value: ReactNode }[]; mono?: boolean }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const padded = [...cells];
  while (padded.length % cols) padded.push({ label: '', value: null });
  const rows = padded.length / cols;
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        border: `1px solid ${c.border}`,
        borderRadius: theme.radius.md,
        overflow: 'hidden',
        marginBottom: '16px',
      }}
    >
      {padded.map((cell, i) => {
        const style: CSSProperties = {
          padding: '7px 12px',
          minWidth: 0,
          borderBottom: Math.floor(i / cols) < rows - 1 ? `1px solid ${c.borderSubtle}` : undefined,
          borderLeft: i % cols ? `1px solid ${c.borderSubtle}` : undefined,
        };
        return (
          <div key={cell.label || `empty-${i}`} style={style}>
            {cell.label && (
              <>
                <span style={{ display: 'block', fontSize: theme.fontSize.xs, color: c.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={cell.label}>
                  {cell.label}
                </span>
                <span style={{ display: 'block', overflowWrap: 'anywhere', fontFamily: mono ? MONO : undefined }}>{cell.value ?? <Muted>-</Muted>}</span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 요약 4칸 — 진단 · 진단율 · 수집 소스 · 등록일 (지난 도넛 자리) */
function Summary({ detail }: { detail: SampleDetail }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const { detect_count: n, total_count: total } = detail;
  const ratio = detail.detect_ratio ?? (n != null && total ? Math.round((n / total) * 100) : null);
  const big: CSSProperties = { fontSize: '17px', fontWeight: 600, fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 };
  const small: CSSProperties = { fontSize: theme.fontSize.lg, fontWeight: 600, lineHeight: 1.4, paddingTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const cells: [string, ReactNode, CSSProperties][] = [
    ['진단', n != null && total != null ? `${n.toLocaleString()} / ${total.toLocaleString()}` : '-', big],
    ['진단율', ratio != null ? `${ratio}%` : '-', { ...big, color: detectionColor(theme, n, total) }],
    ['수집 소스', detail.source ?? '-', small],
    ['등록일', formatDate(detail.register_date), small],
  ];
  return (
    <div
      data-testid="detail-summary"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', border: `1px solid ${c.border}`, borderRadius: theme.radius.lg, marginBottom: '16px' }}
    >
      {cells.map(([label, value, style], i) => (
        <div key={label} style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, borderLeft: i ? `1px solid ${c.border}` : undefined }}>
          <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted }}>{label}</span>
          <span style={style} title={typeof value === 'string' ? value : undefined}>
            {value}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 2단 이름-값 (목업 .sample-2c) */
function TwoCol({ left, right }: { left: [string, ReactNode][]; right: [string, ReactNode][] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0 24px' }}>
      <KV labelWidth={LABEL_W} rows={left} style={{ marginBottom: '16px' }} />
      <KV labelWidth={LABEL_W} rows={right} style={{ marginBottom: '16px' }} />
    </div>
  );
}

/** "파일 타입 상세" 머리 — 오른쪽 작은 "타입 다시 판정" */
function TypeHeader({ title, action }: { title: string; action: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '0 0 8px', minHeight: '28px' }}>
      <b style={{ fontSize: theme.fontSize.base, fontWeight: 600 }}>{title}</b>
      <span style={{ flex: 1 }} />
      {action}
    </div>
  );
}

function typeCells(type: SampleDetail['type']) {
  return TYPE_FIELD_LABELS.map(([field, label]) => ({ label, value: type?.[field] ?? null }));
}

function Tags({ tags, labels }: { tags: string[]; labels: string[] }) {
  if (!tags.length && !labels.length) return <Muted>없음</Muted>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}>
      {tags.map((t) => (
        <Chip key={`t-${t}`}>{t}</Chip>
      ))}
      {labels.map((l) => (
        <Chip key={`l-${l}`} title="라벨">
          {l}
        </Chip>
      ))}
    </span>
  );
}

interface SampleDetailPanelProps {
  /** 검색 결과 줄 — 해시 + 풀 + 풀 안 id */
  target: SampleRef;
  /** 전체 벤더명 (meta/filters) — 미진단 벤더까지 진단명 표에 노출하기 위함 */
  vendorNames: string[];
  onClose: () => void;
}

/**
 * 샘플 상세 — Drawer(720) 안 서랍 한 장 (목업 drawerA, 탭 없음).
 * 머리(제목 + ×) → 요약 4칸 → 해시 → 2단 정보 → 파일 타입 상세(+ 타입 다시 판정) → 벤더별 진단명 → 근거 패턴 상자,
 * 아래 단추 줄 = 파일 받기 + 못 받는 이유 | 닫기. 페이지 이동 없이 열리므로 검색 결과/페이지 상태가 유지된다.
 */
export function SampleDetailPanel({ target, vendorNames, onClose }: SampleDetailPanelProps) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const { can } = useFeatures(SAMPLE_APP);
  const pattern = useFeatures(PATTERN_APP);

  const [detail, setDetail] = useState<SampleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** 로케일 나라 이름 → 두 글자 코드 (검색 필터 사전, 한 번만 받음) */
  const [localeCodes, setLocaleCodes] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setDetail(null);
    setNotice(null);

    getSampleDetail(target)
      .then((d) => {
        if (!active) return;
        setDetail(d);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setNotFound(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target]);

  useEffect(() => {
    let active = true;
    loadTypeMeta()
      .then((m) => active && setLocaleCodes(new Map(m.locales.filter((o) => o.label).map((o) => [o.name, o.label as string]))))
      .catch(() => undefined); // 사전을 못 받으면 나라 이름만 보인다
    return () => {
      active = false;
    };
  }, []);

  /** 타입 다시 판정 적용 뒤 — 로딩 표시 없이 상세만 다시 읽는다 */
  const reload = () => {
    getSampleDetail(target)
      .then(setDetail)
      .catch(() => undefined);
  };

  // 전체 벤더(meta) + 진단명 있는 벤더 합집합 — 미진단 벤더도 노출한다
  const vendorRows = useMemo(() => {
    const diagByVendor = new Map(detail?.diagnoses.map((d) => [d.vendor, d.diagname]) ?? []);
    const all = new Set<string>(vendorNames);
    diagByVendor.forEach((_, vendor) => all.add(vendor));
    return [...all]
      .sort((a, b) => a.localeCompare(b))
      .map((vendor) => ({ vendor, diagname: diagByVendor.get(vendor) ?? null }));
  }, [detail, vendorNames]);

  const handleDownload = async () => {
    if (!detail || !detail.downloadable || downloading) return;
    setDownloading(true);
    setNotice(null);
    try {
      const blob = await downloadSample(target);
      // BE 가 배치와 같은 암호 ZIP 으로 내려준다 (안에 <hash>.bin)
      saveBlob(blob, `${detail.sha256 ?? detail.md5}.zip`);
    } catch (error) {
      const detailMsg = await extractErrorDetail(error);
      setNotice((detailMsg && DOWNLOAD_ERROR_LABEL[detailMsg]) ?? '다운로드에 실패했습니다.');
    } finally {
      setDownloading(false);
    }
  };

  const poolName = target.pool === 'malware' ? (detail?.pool ?? '') : POOL_LABEL[target.pool];
  const title = detail ? `${poolName} 샘플 상세`.trim() : '샘플 상세';

  const small: CSSProperties = { fontSize: theme.fontSize.sm, color: c.textMuted, alignSelf: 'center', minWidth: 0 };
  const footer = detail && (
    <>
      {can(Feature.DOWNLOAD) && (
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={handleDownload}
            disabled={!detail.downloadable}
            busy={downloading}
            busyLabel="다운로드 중..."
            title={detail.downloadable ? `샘플 파일 다운로드 (암호 ZIP, 비밀번호 ${BATCH_ZIP_PASSWORD})` : DOWNLOAD_ERROR_LABEL.not_stored}
          >
            파일 받기
          </Button>
          {notice ? (
            <span role="alert" style={{ ...small, color: c.dangerSoftText }}>
              {notice}
            </span>
          ) : detail.downloadable ? (
            <span style={small}>
              ZIP 비밀번호 <b style={{ fontFamily: MONO, color: c.text }}>{BATCH_ZIP_PASSWORD}</b>
            </span>
          ) : (
            <span style={small}>{DOWNLOAD_ERROR_LABEL.not_stored}</span>
          )}
        </>
      )}
      <span style={{ flex: 1 }} />
      <Button type="button" variant="secondary" onClick={onClose}>
        닫기
      </Button>
    </>
  );

  const center: CSSProperties = { padding: '48px 0', textAlign: 'center', color: c.textMuted };

  return (
    <div style={{ height: '100%' }}>
      <DrawerShell title={title} onClose={onClose} footer={footer || undefined}>
        {loading && <div style={center}>로딩 중...</div>}
        {!loading && notFound && <div style={center}>샘플을 찾을 수 없습니다.</div>}

        {!loading && detail && target.pool !== 'malware' && <PoolDetailBody detail={detail} pool={target.pool} onReload={reload} />}

        {!loading && detail && target.pool === 'malware' && (
          <>
            <Summary detail={detail} />
            <KV
              labelWidth={LABEL_W}
              style={{ marginBottom: '16px' }}
              rows={[
                ['SHA256', <Hash value={detail.sha256} copy />],
                ['MD5', <Hash value={detail.md5} copy />],
                ['SSDEEP', <Hash value={detail.ssdeep} />],
              ]}
            />
            <TwoCol
              left={[
                ['크기', <Size bytes={detail.file_size} />],
                ['포맷 / 분류', joinOrNone(detail.format, detail.category)],
                ['풀', detail.pool ? <Chip>{detail.pool}</Chip> : <Muted>없음</Muted>],
              ]}
              right={[
                ['로케일', <Locale name={detail.locale} code={detail.locale ? localeCodes.get(detail.locale) : undefined} />],
                ['보관 상태', storageStatusLabel(detail.storage_status)],
                ['태그 / 라벨', <Tags tags={detail.tags} labels={detail.labels} />],
              ]}
            />

            <TypeHeader
              title="파일 타입 상세"
              action={<ReclassifyButton target={{ pool_kind: 'malware', id: detail.id }} md5={detail.md5} downloadable={detail.downloadable} onApplied={reload} />}
            />
            <CellGrid cols={4} cells={typeCells(detail.type)} />

            <SectionTitle title="벤더별 진단명" hint={`${detail.diagnoses.length} / ${vendorRows.length} 진단`} />
            {vendorRows.length > 0 ? (
              <CellGrid
                cols={3}
                cells={vendorRows.map(({ vendor, diagname }) => ({
                  label: vendor,
                  value: diagname ? <span style={{ fontFamily: MONO }}>{diagname}</span> : <Muted>미진단</Muted>,
                }))}
              />
            ) : (
              <p style={{ margin: '0 0 16px', color: c.textMuted }}>벤더 정보가 없습니다.</p>
            )}
          </>
        )}

        {/* 상세 아래 상자 — 본문이 뜬 뒤 따로 불러온다 (목업 ② · ③) */}
        {!loading && detail && pattern.can(PATTERN_VIEW) && <EvidencePatterns md5={detail.md5} />}
      </DrawerShell>
    </div>
  );
}

/** 로케일 — 두 글자 코드 + 흐린 나라 이름 (코드를 모르면 이름만) */
function Locale({ name, code }: { name: string | null; code?: string }) {
  if (!name) return <Muted>없음</Muted>;
  if (!code) return <>{name}</>;
  return (
    <span title={name}>
      {code.toUpperCase()} <Muted>{name}</Muted>
    </span>
  );
}

/** 예외 · 화이트 상세 — 같은 틀에 있는 칸만 (목업 ③). 진단 · 태그 · 라벨(화이트는 SHA256 · 등록일 · 파일 타입도) 은 "없음" */
function PoolDetailBody({ detail, pool, onReload }: { detail: SampleDetail; pool: 'exception' | 'white'; onReload: () => void }) {
  const { theme } = useThemeStore();
  const white = pool === 'white';
  const poolChip = <Chip>{detail.pool ?? POOL_LABEL[pool]}</Chip>;
  return (
    <>
      <KV
        labelWidth={LABEL_W}
        style={{ marginBottom: '16px' }}
        rows={
          white
            ? [
                ['MD5', <Hash value={detail.md5} copy />],
                ['파일 이름', <Hash value={detail.file_name} copy />],
              ]
            : [
                ['SHA256', <Hash value={detail.sha256} copy />],
                ['MD5', <Hash value={detail.md5} copy />],
              ]
        }
      />
      {white ? (
        <TwoCol
          left={[
            ['크기', <Size bytes={detail.file_size} />],
            ['풀', poolChip],
          ]}
          right={[['경로', detail.file_path ? <span style={{ fontFamily: MONO, overflowWrap: 'anywhere' }}>{detail.file_path}</span> : <Muted>없음</Muted>]]}
        />
      ) : (
        <TwoCol
          left={[
            ['크기', <Size bytes={detail.file_size} />],
            ['포맷 / 분류', joinOrNone(detail.type?.format, detail.type?.category)],
            ['풀', poolChip],
          ]}
          right={[
            ['등록일', formatDate(detail.register_date)],
            ['보관 상태', storageStatusLabel(detail.storage_status)],
          ]}
        />
      )}
      {!white && detail.type && (
        <>
          <TypeHeader
            title="파일 타입 상세"
            action={<ReclassifyButton target={{ pool_kind: 'exception', id: detail.id }} md5={detail.md5} downloadable={detail.downloadable} onApplied={onReload} />}
          />
          <CellGrid cols={4} cells={typeCells(detail.type)} />
        </>
      )}
      <p style={{ margin: '0 0 16px', color: theme.colors.textMuted, fontSize: theme.fontSize.sm }}>
        {white
          ? 'SHA256 · 등록일 · 파일 타입 · 진단 · 태그 · 라벨 없음 (화이트 표에 없는 정보)'
          : `${detail.type ? '' : '파일 타입 · '}진단 · 태그 · 라벨 없음 (예외 표에 없는 정보)`}
      </p>
    </>
  );
}
