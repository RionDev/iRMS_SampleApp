import { AppCenterMessage } from "@common/components/AppCenterMessage";
import { TABLE_ROW_H, TABLE_THEAD_H, type TableColumn } from "@common/components/BaseTable";
import { Button } from "@common/components/Button";
import { Chips } from "@common/components/Chips";
import type { GuideConfig } from "@common/components/GuideTour";
import { Modal } from "@common/components/Modal";
import { PagedTable } from "@common/components/PagedTable";
import { SearchInput } from "@common/components/SearchInput";
import { SearchSelect } from "@common/components/SearchSelect";
import { useAppAccess } from "@common/hooks/useAuth";
import { useFeatures } from "@common/hooks/useFeatures";
import { LAYOUT, useFixedPageSize } from "@common/hooks/useFixedPageSize";
import { usePagedNav } from "@common/hooks/usePagedNav";
import { useThemeStore } from "@common/stores/themeStore";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { ConfirmModal } from "../components/ConfirmModal";
import { SampleLayout } from "../components/SampleLayout";
import { DangerLink, Field, MONO, Note, StripRow, TextField } from "../components/ui";
import { EXCLUDE_MENU } from "../excludeTables";
import { Feature, SAMPLE_APP } from "../features";
import { useExcludeMeta } from "../hooks/useExcludeMeta";
import { useLoadError } from "../hooks/useLoadError";
import { createRow, deleteRow, listRows, updateRow } from "../services/policyService";
import type { ColumnInfo, Row, TableInfo } from "../types/exclude";
import { errorMessage } from "../utils/error";
import { cellText, columnWidth, editableColumns, fieldHint, formErrors, isNumberColumn, toBody, toForm } from "../utils/row";

/** 찾기 줄 · 표 이름 띠 · 표 머리 · 쪽 넘김 · 머리 띠 · 바닥글 · 본문 여백 */
const OVERHEAD =
  LAYOUT.HEADER_H + LAYOUT.FOOTER_H + LAYOUT.MAIN_PAD_Y + LAYOUT.TABLE_BLOCK_BORDER_Y + LAYOUT.SEARCHBAR_H + LAYOUT.FILTER_ROW_H + TABLE_THEAD_H + LAYOUT.PAGINATION_H;

/** 줄을 올리면 오른쪽 끝 "고치기"가 보인다 (줄을 누르면 고친다는 표시) */
const EDIT_HINT_CSS = ".sample-edit{opacity:0}.irms-row:hover .sample-edit{opacity:1}";

/** 머리 띠 설명 — 표마다 한 줄 */
const DESCRIPTIONS: Record<string, string> = {
  policy_sample_exclude_hash: "샘플을 모을 때 뺄 해시를 보고 고칩니다. 데몬이 건마다 이 표를 읽어 고치면 다음 처리 건부터 씁니다.",
  policy_sample_exclude_label: "샘플을 모을 때 뺄 라벨을 보고 고칩니다. 데몬이 건마다 이 표를 읽어 고치면 다음 처리 건부터 씁니다.",
};

const BOOL = [
  { value: "1", label: "1" },
  { value: "0", label: "0" },
];

/** 위협정보 앱 정책 · 룰셋 표 화면 안내와 같은 단계 (수집 제외 표에는 벤더 칸이 없어 그 말만 뺐다) */
const GUIDE: GuideConfig = {
  id: "sample/exclude@2",
  steps: [
    { target: "table-filter", title: "찾기 · 추가", body: "글자 칸은 일부만 넣어도 찾습니다(Enter). 라벨 표는 enable 로 좁힐 수 있습니다. 새 행은 오른쪽 끝 '추가'." },
    { target: "table-name", title: "보고 있는 표", body: "photon-db 의 이 표를 칸 그대로 보여 주고 고칩니다. 데몬이 건마다 이 표를 읽으므로 고치면 다음 처리 건부터 바로 적용됩니다." },
    { target: "table-rows", title: "행", body: "권한이 있으면 행을 눌러 고치거나 지웁니다. enable 칸의 체크로 1 / 0 을 바로 바꿉니다." },
  ],
};

/** 입력 칸 하나. 빈칸은 NULL. 오류는 추가 · 저장을 누른 뒤에만 보인다. */
function RowField({ col, value, error, onChange }: { col: ColumnInfo; value: string; error?: string; onChange: (v: string) => void }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const hint = fieldHint(col) || undefined;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      {col.kind === "bool" ? (
        <Field label={col.name} hint={hint}>
          <Chips ariaLabel={col.name} options={BOOL} value={value} onChange={onChange} />
        </Field>
      ) : (
        <TextField
          label={col.name}
          hint={hint}
          value={value}
          aria-invalid={!!error}
          maxLength={col.kind === "md5" ? 32 : (col.max_length ?? undefined)}
          onChange={(e) => onChange(e.target.value)}
          style={{ ...(col.kind === "md5" ? { fontFamily: MONO } : null), ...(error ? { borderColor: c.danger } : null) }}
        />
      )}
      {error && (
        <span role="alert" style={{ fontSize: theme.fontSize.sm, color: c.dangerSoftText }}>
          {error}
        </span>
      )}
    </div>
  );
}

/** 추가 · 고치기 창. row 가 있으면 고치기(바뀐 칸만 보냄) + 아래 줄 왼쪽 "지우기". */
function RowModal({ info, label, row, onClose, onSaved }: { info: TableInfo; label: string; row: Row | null; onClose: () => void; onSaved: () => void }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [form, setForm] = useState(() => toForm(info.columns, row ?? undefined));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const errors = formErrors(info.columns, form);
  const body = toBody(info.columns, form, row ?? undefined);
  const nothing = row !== null && Object.keys(body).length === 0;

  useEffect(() => {
    const t = window.setTimeout(() => cancelRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);

  const close = () => {
    if (!busy) onClose();
  };
  const save = async () => {
    setTried(true);
    setError(null);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      if (row) await updateRow(info.name, Number(row.id), body);
      else await createRow(info.name, body);
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen staticBackdrop onClose={close} title={row ? `${label} — id ${row.id} 고치기` : `${label} — 행 추가`} maxWidth={480}>
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {editableColumns(info.columns).map((col) => (
          <RowField key={col.name} col={col} value={form[col.name] ?? ""} error={tried ? errors[col.name] : undefined} onChange={(v) => setForm((f) => ({ ...f, [col.name]: v }))} />
        ))}
        {error && (
          <Note tone="danger" style={{ whiteSpace: "pre-line" }}>
            {error}
          </Note>
        )}
      </div>
      <div style={{ display: "flex", gap: "8px", marginTop: "24px", alignItems: "center" }}>
        {row && <DangerLink onClick={() => setConfirmDelete(true)}>지우기</DangerLink>}
        <span style={{ flex: 1 }} />
        {nothing && <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted, marginRight: "4px" }}>바뀐 칸이 없습니다</span>}
        <Button ref={cancelRef} type="button" variant="secondary" onClick={close} disabled={busy}>
          취소
        </Button>
        <Button type="button" onClick={save} busy={busy} busyLabel={row ? "저장하는 중…" : "추가하는 중…"} disabled={nothing}>
          {row ? "저장" : "추가"}
        </Button>
      </div>
      {row && (
        <ConfirmModal
          isOpen={confirmDelete}
          title="행 지우기"
          confirmLabel="지우기"
          busyLabel="지우는 중…"
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await deleteRow(info.name, Number(row.id));
            onSaved();
          }}
        >
          <span style={{ fontFamily: MONO, color: c.text }}>{info.name}</span> 의 id {row.id} 행을 지웁니다. 데몬은 다음 처리 건부터 이 행을 보지 않습니다.
        </ConfirmModal>
      )}
    </Modal>
  );
}

/** 수집 제외 표 하나 — 조회 · 추가 · 고치기 · 지우기. 칸은 BE meta 대로 그린다. 보기 exclude_view, 고치기 exclude_edit.
 *  위협정보 앱 룰셋 표(TablePage)와 같은 모양: 찾기 · 추가는 표 카드 맨 위 줄, 표 이름 · 겹치면 안 되는 칸은 그 아래 띠. */
export function ExcludePage() {
  useAppAccess(SAMPLE_APP);
  const { table = "" } = useParams();
  const { can, loaded } = useFeatures(SAMPLE_APP);
  const label = EXCLUDE_MENU.find((t) => t.name === table)?.label ?? table;
  return (
    <SampleLayout title={label} description={DESCRIPTIONS[table]} guide={GUIDE}>
      {loaded && (can(Feature.EXCLUDE_VIEW) ? <ExcludeContent label={label} /> : <AppCenterMessage>수집 제외 표를 볼 권한이 없습니다</AppCenterMessage>)}
    </SampleLayout>
  );
}

function ExcludeContent({ label }: { label: string }) {
  const { table = "" } = useParams();
  const { theme } = useThemeStore();
  const c = theme.colors;
  const { can } = useFeatures(SAMPLE_APP);
  const { meta, error: metaError } = useExcludeMeta();
  const info = meta?.tables.find((t) => t.name === table);
  const lookups = meta?.lookups ?? {};
  const canEdit = can(Feature.EXCLUDE_EDIT);
  const size = useFixedPageSize({ overhead: OVERHEAD, rowHeight: TABLE_ROW_H });

  const [qText, setQText] = useState("");
  const [filters, setFilters] = useState<Record<string, string | number | undefined>>({});
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [toggle, setToggle] = useState<Row | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    setQText("");
    setFilters({});
    setEditing(null);
  }, [table]);

  const key = JSON.stringify(filters);
  const { error, track } = useLoadError();
  const fetcher = useCallback(
    (cursor: string | undefined, snap: number | undefined, n: number) => track(listRows(table, filters, cursor, snap, n)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, key],
  );
  const nav = usePagedNav<Row>({ fetcher, size, deps: [table, key, reloadKey] });

  const hasEnable = info?.columns.some((col) => col.name === "enable") ?? false;
  const columns = useMemo<TableColumn<Row>[]>(() => {
    const cols: TableColumn<Row>[] = (info?.columns ?? []).map((col) => ({
      key: col.name,
      label: col.label,
      width: columnWidth(col, info?.pk ?? "id"),
      align: isNumberColumn(col) ? "right" : undefined,
      cellStyle: col.kind === "md5" ? { fontFamily: MONO } : undefined,
      render: (r: Row) =>
        col.name === "enable" ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontFamily: MONO, lineHeight: 1, color: c.textSecondary }}>
            {canEdit && (
              <input
                type="checkbox"
                aria-label={`id ${r.id} enable`}
                checked={r.enable === 1}
                onClick={(e) => e.stopPropagation()}
                onChange={() => setToggle(r)}
                style={{ width: 16, height: 16, margin: 0, cursor: "pointer", accentColor: c.primary }}
              />
            )}
            {r.enable === null ? "NULL" : r.enable}
          </span>
        ) : r[col.name] === null ? (
          <span style={{ color: c.textMuted }}>NULL</span>
        ) : col.kind === "str" ? (
          <span title={String(r[col.name])}>{cellText(col, r[col.name], lookups)}</span>
        ) : (
          cellText(col, r[col.name], lookups)
        ),
    }));
    if (canEdit) {
      cols.push({
        key: "_edit",
        label: "",
        width: "72px",
        align: "right",
        render: () => (
          <span className="sample-edit" style={{ color: c.primarySoftText, fontSize: theme.fontSize.sm }}>
            고치기
          </span>
        ),
      });
    }
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, meta, canEdit, theme]);

  const applyQ = () => setFilters((f) => ({ ...f, q: qText.trim() || undefined }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    applyQ();
  };
  const narrowed = Object.values(filters).some((v) => v !== undefined);

  const toolbar = (
    <>
      <form
        role="search"
        data-guide="table-filter"
        onSubmit={onSubmit}
        style={{ flex: `0 0 ${LAYOUT.SEARCHBAR_H}px`, display: "flex", alignItems: "center", gap: "8px", padding: "0 16px", boxSizing: "border-box", borderBottom: `1px solid ${c.border}`, minWidth: 0 }}
      >
        <SearchInput aria-label="찾기" placeholder="글자 칸 찾기" value={qText} onChange={(e) => setQText(e.target.value)} onBlur={applyQ} style={{ width: 240 }} />
        {hasEnable && (
          <SearchSelect
            aria-label="enable"
            value={filters.enable ?? ""}
            onChange={(e) => setFilters({ ...filters, enable: e.target.value === "" ? undefined : Number(e.target.value) })}
            style={{ width: 140 }}
          >
            <option value="">enable 전체</option>
            <option value="1">enable 1</option>
            <option value="0">enable 0</option>
          </SearchSelect>
        )}
        <span style={{ flex: 1 }} />
        <Button type="button" variant="ghost" size="sm" icon="update" onClick={() => void nav.refresh()} disabled={nav.loading}>
          새로고침
        </Button>
        {canEdit && (
          <Button type="button" icon="plus" onClick={() => setEditing("new")} disabled={!info}>
            추가
          </Button>
        )}
      </form>
      <StripRow guide="table-name">
        <span style={{ fontFamily: MONO, color: c.text, whiteSpace: "nowrap" }}>photon-db.{table}</span>
        {info && info.unique.length > 0 && (
          <span style={{ whiteSpace: "nowrap" }}>
            겹치면 안 되는 칸 <span style={{ fontFamily: MONO, color: c.text }}>{info.unique.join(" + ")}</span>
          </span>
        )}
        {info?.note && <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{info.note}</span>}
      </StripRow>
    </>
  );

  return (
    <>
      {canEdit && <style>{EDIT_HINT_CSS}</style>}
      <PagedTable
        nav={nav}
        columns={columns}
        rowKey={(r) => String(r.id)}
        onRowClick={canEdit ? (r) => setEditing(r) : undefined}
        toolbar={toolbar}
        empty={narrowed ? "조건에 맞는 행이 없습니다." : "행이 없습니다."}
        emptyHint={narrowed ? "찾을 글자를 줄이거나 지우세요." : canEdit ? "오른쪽 위 '추가'로 첫 행을 넣을 수 있습니다." : undefined}
        error={metaError ?? error}
        onRetry={() => void nav.refresh()}
        guide="table-rows"
      />
      {info && editing && (
        <RowModal
          key={editing === "new" ? "new" : String(editing.id)}
          info={info}
          label={label}
          row={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            if (editing === "new") setReloadKey((k) => k + 1);
            else void nav.refresh();
          }}
        />
      )}
      {info && (
        <ConfirmModal
          isOpen={toggle !== null}
          title="enable 바꾸기"
          confirmLabel="바꾸기"
          busyLabel="바꾸는 중…"
          onClose={() => setToggle(null)}
          onConfirm={async () => {
            if (!toggle) return;
            await updateRow(info.name, Number(toggle.id), { enable: toggle.enable === 1 ? 0 : 1 });
            await nav.refresh();
          }}
        >
          {toggle && (
            <>
              <span style={{ fontFamily: MONO, color: c.text }}>{info.name}</span> id {toggle.id} 의 <span style={{ fontFamily: MONO, color: c.text }}>enable</span> 을{" "}
              <b style={{ fontFamily: MONO, color: c.text }}>
                {toggle.enable} → {toggle.enable === 1 ? 0 : 1}
              </b>{" "}
              으로 바꿉니다. 데몬은 다음 처리 건부터 이 값을 씁니다.
            </>
          )}
        </ConfirmModal>
      )}
    </>
  );
}
