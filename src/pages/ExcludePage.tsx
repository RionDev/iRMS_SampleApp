import { AppCenterMessage } from "@common/components/AppCenterMessage";
import type { TableColumn } from "@common/components/BaseTable";
import { Button } from "@common/components/Button";
import type { GuideConfig } from "@common/components/GuideTour";
import { Input } from "@common/components/Input";
import { Modal } from "@common/components/Modal";
import { SearchSelect } from "@common/components/SearchSelect";
import { useAppAccess } from "@common/hooks/useAuth";
import { useFeatures } from "@common/hooks/useFeatures";
import { usePagedNav } from "@common/hooks/usePagedNav";
import { useThemeStore } from "@common/stores/themeStore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { ConfirmModal } from "../components/ConfirmModal";
import { PagedTable } from "../components/PagedTable";
import { SampleLayout } from "../components/SampleLayout";
import { TableHeader } from "../components/TableHeader";
import { EXCLUDE_MENU } from "../excludeTables";
import { Feature, SAMPLE_APP } from "../features";
import { useExcludeMeta } from "../hooks/useExcludeMeta";
import { useLoadError } from "../hooks/useLoadError";
import { createRow, deleteRow, listRows, updateRow } from "../services/policyService";
import type { ColumnInfo, LookupItem, Row, TableInfo } from "../types/exclude";
import { errorMessage, InputError } from "../utils/error";
import { cellText, editableColumns, formErrors, toBody, toForm } from "../utils/row";

const PAGE_SIZE = 20;

/** 위협정보 앱 정책 · 룰셋 표 화면 안내 그대로 (수집 제외 표에는 벤더 칸이 없어 그 말만 뺐다) */
const GUIDE: GuideConfig = {
  id: "sample/exclude",
  steps: [
    { target: "table-name", title: "보고 있는 표", body: "photon-db 의 이 표를 그대로 보여 주고 고칩니다. 데몬이 건마다 이 표를 읽으므로 고치면 다음 처리 건부터 바로 적용됩니다." },
    { target: "table-filter", title: "찾기", body: "글자 칸은 일부만 넣어도 찾습니다. enable 로 좁힐 수 있습니다." },
    { target: "table-rows", title: "행", body: "권한이 있으면 행을 눌러 고치거나 지웁니다. enable 칸의 체크로 1 / 0 을 바로 바꿉니다. 새 행은 오른쪽 위 '추가'." },
  ],
};

/** 입력 칸 하나 — 번호 칸은 lookup 이름을 목록으로 보여 주되 아무 번호나 넣을 수 있다. 빈칸은 NULL. */
function Field({ col, value, error, lookups, onChange }: { col: ColumnInfo; value: string; error?: string; lookups: Record<string, LookupItem[]>; onChange: (v: string) => void }) {
  const { theme } = useThemeStore();
  const id = `field-${col.name}`;
  const options = col.lookup ? (lookups[col.lookup] ?? []) : [];
  const name = options.find((l) => String(l.id) === value)?.name;
  const hint = [col.kind === "md5" ? "32자리 hex" : null, col.max_length && col.kind === "str" ? `${col.max_length}자 이하` : null, col.nullable ? "빈칸 = NULL" : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <div>
      <label htmlFor={id} style={{ display: "flex", gap: "8px", alignItems: "baseline", marginBottom: "4px", fontSize: theme.fontSize.base, color: theme.colors.text }}>
        <span style={{ fontFamily: "monospace", fontWeight: 600 }}>{col.name}</span>
        {hint && <span style={{ fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>{hint}</span>}
        {name && <span style={{ fontSize: theme.fontSize.sm, color: theme.colors.primary }}>{name}</span>}
      </label>
      {col.kind === "bool" ? (
        <SearchSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} style={{ width: "100%" }}>
          <option value="1">1</option>
          <option value="0">0</option>
        </SearchSelect>
      ) : (
        <>
          <Input
            id={id}
            value={value}
            error={error}
            list={options.length ? `${id}-list` : undefined}
            inputMode={col.kind === "uint" ? "numeric" : undefined}
            maxLength={col.kind === "md5" ? 32 : (col.max_length ?? undefined)}
            onChange={(e) => onChange(e.target.value)}
            style={col.kind === "md5" ? { fontFamily: "monospace" } : undefined}
          />
          {options.length > 0 && (
            <datalist id={`${id}-list`}>
              {options.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </datalist>
          )}
        </>
      )}
      {error && col.kind === "bool" && <p role="alert" style={{ color: theme.colors.danger, fontSize: theme.fontSize.sm, margin: "4px 0 0" }}>{error}</p>}
    </div>
  );
}

/** 추가 · 수정 창. row 가 있으면 수정(바뀐 칸만 보냄) + 삭제. */
function RowModal({ info, row, lookups, onClose, onSaved }: { info: TableInfo; row: Row | null; lookups: Record<string, LookupItem[]>; onClose: () => void; onSaved: () => void }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const [form, setForm] = useState(() => toForm(info.columns, row ?? undefined));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const errors = formErrors(info.columns, form);
  const body = toBody(info.columns, form, row ?? undefined);
  const nothing = row !== null && Object.keys(body).length === 0;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (Object.keys(errors).length > 0) throw new InputError("빨간 칸을 먼저 고쳐 주세요");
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
    <Modal isOpen onClose={onClose} title={row ? `${info.name} id ${row.id} 수정` : `${info.name} 행 추가`} maxWidth={560}>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {editableColumns(info.columns).map((col) => (
          <Field key={col.name} col={col} value={form[col.name] ?? ""} error={errors[col.name]} lookups={lookups} onChange={(v) => setForm((f) => ({ ...f, [col.name]: v }))} />
        ))}
      </div>
      {error && (
        <p role="alert" style={{ color: c.danger, fontSize: theme.fontSize.sm, margin: "12px 0 0", whiteSpace: "pre-line" }}>
          {error}
        </p>
      )}
      <div style={{ display: "flex", gap: "8px", marginTop: "20px", alignItems: "center" }}>
        {row && (
          <Button type="button" variant="secondary" onClick={() => setConfirmDelete(true)} disabled={busy} style={{ color: c.danger }}>
            이 행 삭제
          </Button>
        )}
        <span style={{ flex: 1 }} />
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
          취소
        </Button>
        <Button type="button" onClick={save} disabled={busy || nothing}>
          {busy ? "처리 중..." : row ? "저장" : "추가"}
        </Button>
      </div>
      {row && (
        <ConfirmModal
          isOpen={confirmDelete}
          title="행 삭제"
          confirmLabel="삭제"
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await deleteRow(info.name, Number(row.id));
            onSaved();
          }}
        >
          <span style={{ fontFamily: "monospace" }}>{info.name}</span> 의 id {row.id} 행을 지웁니다. 데몬은 다음 처리 건부터 이 행을 보지 않습니다.
        </ConfirmModal>
      )}
    </Modal>
  );
}

/** 수집 제외 표 하나 — 조회 · 추가 · 수정 · 삭제. 칸은 BE meta 대로 그린다.
 *  2026-12-15 위협정보 앱 정책 표 화면(TablePage)을 그대로 옮김 (API 만 /api/sample). 보기 exclude_view, 고치기 exclude_edit. */
export function ExcludePage() {
  useAppAccess(SAMPLE_APP);
  const { table = "" } = useParams();
  const { can, loaded } = useFeatures(SAMPLE_APP);
  const label = EXCLUDE_MENU.find((t) => t.name === table)?.label ?? table;
  return (
    <SampleLayout title={label} guide={GUIDE}>
      <div style={{ display: "flex", flexDirection: "column", gap: "12px", flex: 1, minHeight: 0 }}>
        {loaded && (can(Feature.EXCLUDE_VIEW) ? <ExcludeContent /> : <AppCenterMessage>수집 제외 표를 볼 권한이 없습니다</AppCenterMessage>)}
      </div>
    </SampleLayout>
  );
}

function ExcludeContent() {
  const { table = "" } = useParams();
  const { theme } = useThemeStore();
  const c = theme.colors;
  const { can } = useFeatures(SAMPLE_APP);
  const { meta, error: metaError } = useExcludeMeta();
  const info = meta?.tables.find((t) => t.name === table);
  const lookups = meta?.lookups ?? {};
  const canEdit = can(Feature.EXCLUDE_EDIT);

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
    (cursor: string | undefined, snap: number | undefined, size: number) => track(listRows(table, filters, cursor, snap, size)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, key],
  );
  const nav = usePagedNav<Row>({ fetcher, size: PAGE_SIZE, deps: [table, key, reloadKey] });

  const venderCol = info?.columns.find((col) => col.lookup === "vender");
  const hasEnable = info?.columns.some((col) => col.name === "enable") ?? false;
  const columns = useMemo<TableColumn<Row>[]>(
    () =>
      (info?.columns ?? []).map((col) => ({
        key: col.name,
        label: col.label,
        cellStyle: col.kind === "md5" ? { fontFamily: "monospace" } : undefined,
        render: (r: Row) =>
          col.name === "enable" && canEdit ? (
            <input
              type="checkbox"
              aria-label={`id ${r.id} enable`}
              checked={r.enable === 1}
              onClick={(e) => e.stopPropagation()}
              onChange={() => setToggle(r)}
            />
          ) : r[col.name] === null ? (
            <span style={{ color: c.textMuted }}>NULL</span>
          ) : (
            cellText(col, r[col.name], lookups)
          ),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [info, meta, canEdit, c.textMuted],
  );
  const applyQ = () => setFilters((f) => ({ ...f, q: qText.trim() || undefined }));

  return (
    <>
      <TableHeader table={info} name={table}>
        {canEdit && (
          <Button type="button" onClick={() => setEditing("new")}>
            추가
          </Button>
        )}
      </TableHeader>
      <div data-guide="table-filter" style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", flexShrink: 0 }}>
        <Input id="table-q" aria-label="찾기" placeholder="글자 칸 찾기 (Enter)" value={qText} onChange={(e) => setQText(e.target.value)} onBlur={applyQ} onKeyDown={(e) => e.key === "Enter" && applyQ()} />
        {venderCol && (
          <SearchSelect aria-label={venderCol.name} value={filters[venderCol.name] ?? ""} onChange={(e) => setFilters({ ...filters, [venderCol.name]: e.target.value === "" ? undefined : Number(e.target.value) })}>
            <option value="">{venderCol.name} 전체</option>
            {(lookups.vender ?? []).map((l) => (
              <option key={l.id} value={l.id}>{l.id} {l.name}</option>
            ))}
          </SearchSelect>
        )}
        {hasEnable && (
          <SearchSelect aria-label="enable" value={filters.enable ?? ""} onChange={(e) => setFilters({ ...filters, enable: e.target.value === "" ? undefined : Number(e.target.value) })}>
            <option value="">enable 전체</option>
            <option value="1">enable 1</option>
            <option value="0">enable 0</option>
          </SearchSelect>
        )}
      </div>
      <PagedTable
        nav={nav}
        columns={columns}
        rowKey={(r) => String(r.id)}
        onRowClick={canEdit ? (r) => setEditing(r) : undefined}
        empty="행이 없습니다."
        error={metaError ?? error}
        guide="table-rows"
      />
      {info && editing && (
        <RowModal
          key={editing === "new" ? "new" : String(editing.id)}
          info={info}
          row={editing === "new" ? null : editing}
          lookups={lookups}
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
          onClose={() => setToggle(null)}
          onConfirm={async () => {
            if (!toggle) return;
            await updateRow(info.name, Number(toggle.id), { enable: toggle.enable === 1 ? 0 : 1 });
            await nav.refresh();
          }}
        >
          {toggle && (
            <span style={{ fontFamily: "monospace" }}>
              {info.name} id {toggle.id}: enable {toggle.enable} → <b>{toggle.enable === 1 ? 0 : 1}</b>
            </span>
          )}
        </ConfirmModal>
      )}
    </>
  );
}
