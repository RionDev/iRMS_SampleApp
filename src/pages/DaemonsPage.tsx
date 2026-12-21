import { AppCenterMessage } from "@common/components/AppCenterMessage";
import { Button } from "@common/components/Button";
import { Chips } from "@common/components/Chips";
import { ErrorBanner } from "@common/components/ErrorBanner";
import type { GuideConfig } from "@common/components/GuideTour";
import { useAppAccess } from "@common/hooks/useAuth";
import { useFeatures } from "@common/hooks/useFeatures";
import { useThemeStore } from "@common/stores/themeStore";
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ConfirmModal } from "../components/ConfirmModal";
import { SampleLayout } from "../components/SampleLayout";
import { LockMark, MONO, Note } from "../components/ui";
import { Feature, SAMPLE_APP } from "../features";
import { useLoadError } from "../hooks/useLoadError";
import { listDaemonPolicies, updateDaemonPolicies } from "../services/policyService";
import type { DaemonPolicies, DaemonPolicy, PolicyEdits, PolicyKey } from "../types/daemon";
import { InputError } from "../utils/error";
import { changedOnly, editErrors, editList } from "../utils/policy";

const DESCRIPTION =
  "250 데몬 3개의 설정(photon-db policy_daemon)입니다. 데몬이 약 1시간마다 다시 읽고, 데몬을 멈추거나 데이터를 지울 수 있는 값은 저장하지 않습니다.";

function rangeText(k: PolicyKey) {
  return k.kind === "uint" && k.min !== null ? `${k.min}~${k.max}` : null;
}

const cardId = (service: string) => `daemon-${service}`;

/** 표가 아닌 카드 — 테두리 1px, 높이는 내용만큼 */
function Panel({ label, id, children }: { label: string; id?: string; children: ReactNode }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <section
      id={id}
      aria-label={label}
      style={{ flex: "0 0 auto", display: "flex", flexDirection: "column", background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radius.md, overflow: "hidden", minWidth: 0 }}
    >
      {children}
    </section>
  );
}

/** 데몬 하나 — 머리(이름 · 서버 · 수정 시각) · 주의 띠 · 줄마다 [이름 · 키][값][범위 · 설명] */
function DaemonCard({
  d,
  edits,
  errors,
  canEdit,
  onEdit,
}: {
  d: DaemonPolicy;
  edits: PolicyEdits;
  errors: Record<string, string>;
  canEdit: boolean;
  onEdit: (service: string, key: string, value: string) => void;
}) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const cell: CSSProperties = { padding: "9px 16px", borderBottom: `1px solid ${c.borderSubtle}`, minWidth: 0 };
  const broken = d.parse_errors.length > 0;
  return (
    <Panel label={d.service} id={cardId(d.service)}>
      <div style={{ flex: "0 0 44px", display: "flex", alignItems: "center", gap: "10px", padding: "0 16px", borderBottom: `1px solid ${c.border}`, whiteSpace: "nowrap", minWidth: 0 }}>
        <h3 style={{ margin: 0, fontSize: theme.fontSize.base, fontWeight: 600, color: c.text }}>{d.service}</h3>
        <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{d.host}</span>
        {d.updated_date && <span style={{ marginLeft: "auto", fontSize: theme.fontSize.sm, color: c.textMuted }}>수정 {d.updated_date.slice(0, 16)}</span>}
      </div>
      {d.desc && (
        <div style={{ padding: "8px 16px", background: c.tableHead, borderBottom: `1px solid ${c.border}`, fontSize: theme.fontSize.sm, color: c.textSecondary, lineHeight: 1.6 }}>
          주의: {d.desc}
        </div>
      )}
      {broken && (
        <div style={{ padding: "12px 16px 0" }}>
          <Note tone="danger">
            지금 DB 값을 데몬 규칙으로 풀지 못해 웹에서 고칠 수 없습니다.
            {d.parse_errors.map((e) => (
              <div key={e}>· {e}</div>
            ))}
          </Note>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "240px minmax(200px, 300px) minmax(0, 1fr)" }}>
        {d.keys.map((k) => {
          const id = `${d.service}.${k.name}`;
          const edited = edits[d.service]?.[k.name];
          const value = edited ?? d.values[k.name] ?? "";
          const err = errors[id];
          const changed = edited !== undefined && edited !== d.values[k.name];
          const editable = canEdit && !broken && !k.readonly;
          const range = rangeText(k);
          return (
            <div key={k.name} style={{ display: "contents" }}>
              <label htmlFor={id} style={{ ...cell, fontSize: theme.fontSize.base, lineHeight: 1.45, color: c.text }}>
                {k.label}
                <div style={{ fontFamily: MONO, fontSize: theme.fontSize.sm, color: c.textMuted }}>{k.name}</div>
              </label>
              <div style={{ ...cell, display: "flex", flexDirection: "column", gap: "3px" }}>
                {editable ? (
                  <input
                    id={id}
                    value={value}
                    onChange={(e) => onEdit(d.service, k.name, e.target.value)}
                    aria-invalid={!!err}
                    style={{
                      width: "100%",
                      height: "32px",
                      padding: "0 10px",
                      boxSizing: "border-box",
                      fontFamily: MONO,
                      fontSize: theme.fontSize.base,
                      color: c.text,
                      background: !err && changed ? c.primarySoft : c.surface,
                      border: `1px solid ${err ? c.danger : changed ? c.primary : c.border}`,
                      borderRadius: theme.radius.sm,
                      minWidth: 0,
                    }}
                  />
                ) : (
                  <span
                    id={id}
                    style={{ minHeight: "32px", display: "inline-flex", alignItems: "center", fontFamily: MONO, fontSize: theme.fontSize.base, wordBreak: "break-all", color: k.readonly ? c.textMuted : c.text }}
                  >
                    {value || "-"}
                    {k.readonly && <LockMark title={`읽기 전용 — ${k.readonly}`} />}
                  </span>
                )}
                {err && (
                  <span role="alert" style={{ fontSize: theme.fontSize.sm, color: c.dangerSoftText }}>
                    {err}
                  </span>
                )}
              </div>
              <span style={{ ...cell, fontSize: theme.fontSize.sm, color: c.textMuted, lineHeight: 1.6 }}>
                {range && <b style={{ fontWeight: 600, color: c.textSecondary }}>{range} · </b>}
                {k.readonly ? `읽기 전용 — ${k.readonly}` : k.help}
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

const DAEMONS_GUIDE: GuideConfig = {
  id: "sample/daemons@2",
  steps: [
    { target: "policies-jump", title: "바로 가기", body: "데몬 이름을 누르면 그 카드로 내려갑니다. 위 줄은 내려도 그대로 남습니다." },
    {
      target: "policies-cards",
      title: "데몬 정책",
      body: "250 데몬 3개(NpClusmal · NpRegiMal · NpSigExt)의 설정 값입니다. 데몬이 약 1시간마다 다시 읽습니다. 회색 자물쇠는 바꿀 수 없는 값, 고친 칸은 파랗게, 범위를 벗어난 칸은 빨갛게 됩니다.",
    },
    { target: "policies-save", title: "되돌리기 · 저장", body: "고친 값은 저장을 눌러야 들어갑니다. 저장 전에 바뀌는 값을 한 번 더 보여 줍니다. 되돌리기는 저장 전 고친 것을 모두 버립니다." },
  ],
};

function DaemonsContent() {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const { can } = useFeatures(SAMPLE_APP);
  const canEdit = can(Feature.DAEMON_EDIT);
  const [data, setData] = useState<DaemonPolicies | null>(null);
  const [edits, setEdits] = useState<PolicyEdits>({});
  const [jumped, setJumped] = useState<string | undefined>(undefined);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { error: loadError, track } = useLoadError();

  const load = useCallback(() => {
    track(listDaemonPolicies())
      .then((d) => {
        setData(d);
        setEdits({});
      })
      .catch(() => {});
  }, [track]);
  useEffect(load, [load]);
  const errors = useMemo(() => (data ? editErrors(data, edits) : {}), [data, edits]);
  const changes = useMemo(() => (data ? editList(data, edits) : []), [data, edits]);
  const errorCount = Object.keys(errors).length;

  const onEdit = (service: string, key: string, value: string) => setEdits((e) => ({ ...e, [service]: { ...e[service], [key]: value } }));
  const jump = (service: string | undefined) => {
    if (!service) return;
    setJumped(service);
    document.getElementById(cardId(service))?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <Panel label="바로 가기 · 저장">
        <div style={{ height: "56px", display: "flex", alignItems: "center", gap: "8px", padding: "0 16px", whiteSpace: "nowrap", minWidth: 0 }}>
          <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, marginRight: "4px" }}>바로 가기</span>
          <span data-guide="policies-jump">
            <Chips<string | undefined> ariaLabel="바로 가기" options={(data?.services ?? []).map((d) => ({ value: d.service, label: d.service }))} value={jumped} onChange={jump} />
          </span>
          <span style={{ flex: 1 }} />
          {data &&
            (canEdit ? (
              <>
                <span style={{ fontSize: theme.fontSize.sm, color: errorCount ? c.dangerSoftText : c.textSecondary }}>
                  {errorCount ? `고칠 칸 ${errorCount}개 · ` : ""}바뀐 값 {changes.length}개
                </span>
                <span data-guide="policies-save" style={{ display: "inline-flex", gap: "8px" }}>
                  <Button type="button" variant="secondary" onClick={() => setEdits({})} disabled={changes.length === 0 && !errorCount}>
                    되돌리기
                  </Button>
                  <Button type="button" onClick={() => setConfirmOpen(true)} disabled={changes.length === 0 || errorCount > 0}>
                    저장
                  </Button>
                </span>
              </>
            ) : (
              <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted }}>보기만 할 수 있습니다 — 고치려면 데몬 정책 고치기 권한이 필요합니다</span>
            ))}
        </div>
      </Panel>
      {loadError && (
        <ErrorBanner inCard={false} onRetry={load}>
          {loadError}
        </ErrorBanner>
      )}
      {data && (
        <div data-guide="policies-cards" style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
          {data.services.map((d) => (
            <DaemonCard key={d.service} d={d} edits={edits} errors={errors} canEdit={canEdit} onEdit={onEdit} />
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmOpen}
        title="데몬 정책 저장"
        confirmLabel="저장"
        busyLabel="저장하는 중…"
        onClose={() => setConfirmOpen(false)}
        onConfirm={async () => {
          if (!data) return;
          if (errorCount) throw new InputError("빨간 칸을 먼저 고쳐 주세요");
          const fresh = await updateDaemonPolicies(changedOnly(data, edits));
          setData(fresh);
          setEdits({});
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ border: `1px solid ${c.border}`, borderRadius: theme.radius.md, overflow: "hidden" }}>
            {changes.map((ch, i) => (
              <div
                key={`${ch.service}.${ch.key}`}
                style={{ padding: "7px 12px", borderTop: i ? `1px solid ${c.borderSubtle}` : undefined, fontFamily: MONO, fontSize: theme.fontSize.sm, wordBreak: "break-all", color: c.text }}
              >
                <span style={{ color: c.textMuted }}>{ch.service}.</span>
                {ch.key}: {ch.from} → <b style={{ color: c.primarySoftText }}>{ch.to}</b>
              </div>
            ))}
          </div>
          <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, lineHeight: 1.6 }}>
            데몬이 약 1시간 안에 다시 읽어 반영합니다. 보관 일수는 날짜가 바뀔 때 적용되고, 폴더 경로를 바꾸면 데몬을 재시작해야 작업 폴더가 바뀝니다.
            SIG_SCORE_* 는 photon-tool 수동 등록 점수에도 적용됩니다.
          </span>
        </div>
      </ConfirmModal>
    </>
  );
}

/** 데몬 정책 — 샘플 · 패턴 등록에 관여하는 250 데몬 3개의 정책(photon-db.policy_daemon). 보기 daemon_view, 고치기 daemon_edit.
 *  업데이트 앱 데몬 정책과 같은 모양: 위 고정 줄(바로 가기 · 바뀐 값 · 되돌리기 · 저장) + 아래에서만 스크롤하는 데몬 카드. */
export function DaemonsPage() {
  useAppAccess(SAMPLE_APP);
  const { can, loaded } = useFeatures(SAMPLE_APP);
  return (
    <SampleLayout title="데몬 정책" description={DESCRIPTION} guide={DAEMONS_GUIDE}>
      {loaded && (can(Feature.DAEMON_VIEW) ? <DaemonsContent /> : <AppCenterMessage>데몬 정책을 볼 권한이 없습니다</AppCenterMessage>)}
    </SampleLayout>
  );
}
