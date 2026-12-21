import type { Cell, ColumnInfo, LookupItem, Row } from "../types/exclude";

/**
 * 표 행 입력 · 표시 도우미 — BE sample_service exclude.py 와 같은 규칙(표가 받는 형식만 본다).
 * FE 는 입력 칸에서 먼저 알려 주는 것뿐이고, 실제로 막는 건 BE(400 · 409) 다.
 */

/** 추가 · 수정 창에 나오는 칸 (DB 가 채우는 칸 제외) */
export function editableColumns(columns: ColumnInfo[]): ColumnInfo[] {
  return columns.filter((c) => !c.readonly);
}

/** 행 값을 입력 칸 문자열로. NULL 은 빈칸. */
export function toForm(columns: ColumnInfo[], row?: Row): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of editableColumns(columns)) {
    const v = row ? row[c.name] : c.default;
    out[c.name] = v === null || v === undefined ? "" : String(v);
  }
  return out;
}

/** 칸 하나 검사. 문제 없으면 null. */
export function checkCell(col: ColumnInfo, raw: string): string | null {
  if (raw === "") return col.nullable ? null : "값을 넣어 주세요";
  if (col.kind === "str") return col.max_length && raw.length > col.max_length ? `${col.max_length}자 이하로 넣어 주세요` : null;
  if (col.kind === "md5") return /^[0-9a-fA-F]{32}$/.test(raw) ? null : "32자리 hex 를 넣어 주세요";
  if (col.kind === "bool") return raw === "0" || raw === "1" ? null : "0 또는 1";
  if (col.kind === "uint") {
    if (!/^[0-9]+$/.test(raw)) return "숫자만 넣어 주세요";
    return col.max !== null && Number(raw) > col.max ? `0~${col.max} 사이로 넣어 주세요` : null;
  }
  return null;
}

export function formErrors(columns: ColumnInfo[], form: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of editableColumns(columns)) {
    const msg = checkCell(c, form[c.name] ?? "");
    if (msg) out[c.name] = msg;
  }
  return out;
}

function toValue(col: ColumnInfo, raw: string): Cell {
  if (raw === "") return null;
  if (col.kind === "uint" || col.kind === "bool") return Number(raw);
  if (col.kind === "md5") return raw.toLowerCase();
  return raw;
}

/** 보낼 본문. original 이 있으면(수정) 바뀐 칸만. */
export function toBody(columns: ColumnInfo[], form: Record<string, string>, original?: Row): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  for (const c of editableColumns(columns)) {
    const v = toValue(c, form[c.name] ?? "");
    if (original && original[c.name] === v) continue;
    out[c.name] = v;
  }
  return out;
}

/** 번호 칸을 "번호 이름" 으로. lookup 에 없으면 번호만, NULL 은 "NULL". */
export function cellText(col: ColumnInfo, value: Cell, lookups: Record<string, LookupItem[]>): string {
  if (value === null || value === undefined) return "NULL";
  if (col.lookup) {
    const name = lookups[col.lookup]?.find((l) => l.id === value)?.name;
    return name ? `${value} ${name}` : String(value);
  }
  return String(value);
}

/** 표 칸 폭 — 번호(pk · uint) 80, md5 300, enable(bool) 100, 글자 칸은 남는 폭 */
export function columnWidth(col: ColumnInfo, pk: string): string | undefined {
  if (col.kind === "md5") return "300px";
  if (col.kind === "bool") return "100px";
  if (col.name === pk || col.kind === "uint") return "80px";
  return undefined;
}

/** 번호 칸은 오른쪽 정렬 */
export function isNumberColumn(col: ColumnInfo): boolean {
  return col.kind === "uint" && !col.lookup;
}

/** 칸 입력 안내 — md5 는 32자리 hex, 글자 칸은 길이, NULL 이 되는 칸은 빈칸 = NULL */
export function fieldHint(col: ColumnInfo): string {
  return [col.kind === "md5" ? "32자리 hex" : null, col.max_length && col.kind === "str" ? `${col.max_length}자 이하` : null, col.nullable ? "빈칸 = NULL" : null]
    .filter(Boolean)
    .join(" · ");
}
