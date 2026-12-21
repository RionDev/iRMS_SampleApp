import { describe, expect, it } from "vitest";
import type { ColumnInfo } from "../types/exclude";
import { cellText, checkCell, columnWidth, fieldHint, formErrors, isNumberColumn, toBody, toForm } from "./row";

const col = (over: Partial<ColumnInfo>): ColumnInfo => ({
  name: "x", kind: "str", label: "x", max_length: null, max: null, nullable: false, lookup: null, readonly: false, default: null, ...over,
});
const COLS: ColumnInfo[] = [
  col({ name: "id", kind: "uint", readonly: true }),
  col({ name: "format", kind: "uint", max: 4294967295, nullable: true, lookup: "format" }),
  col({ name: "overlay", kind: "uint", max: 4294967295, nullable: true }),
  col({ name: "enable", kind: "bool", default: 1 }),
  col({ name: "desc", kind: "str", max_length: 5, nullable: true }),
];

describe("row", () => {
  it("추가 창은 기본값으로 시작하고 DB 가 채우는 칸은 없다", () => {
    expect(toForm(COLS)).toEqual({ format: "", overlay: "", enable: "1", desc: "" });
  });

  it("빈칸은 NULL, 0 은 실제 값 0", () => {
    expect(toBody(COLS, { format: "2", overlay: "0", enable: "1", desc: "" })).toEqual({ format: 2, overlay: 0, enable: 1, desc: null });
  });

  it("수정은 바뀐 칸만 보낸다", () => {
    const row = { id: 7, format: 2, overlay: null, enable: 1, desc: "a" };
    expect(toBody(COLS, { ...toForm(COLS, row), enable: "0" }, row)).toEqual({ enable: 0 });
    expect(toBody(COLS, { ...toForm(COLS, row), overlay: "0" }, row)).toEqual({ overlay: 0 });
    expect(toBody(COLS, toForm(COLS, row), row)).toEqual({});
  });

  it("표가 받는 형식만 본다", () => {
    expect(checkCell(col({ kind: "uint", max: 255 }), "256")).toMatch("0~255");
    expect(checkCell(col({ kind: "uint", max: 255 }), "1a")).toMatch("숫자");
    expect(checkCell(col({ kind: "md5" }), "0123456789abcdef0123456789ABCDEF")).toBeNull();
    expect(checkCell(col({ kind: "md5" }), "0123")).toMatch("32자리");
    expect(checkCell(col({ kind: "str", max_length: 5 }), "123456")).toMatch("5자");
    expect(checkCell(col({}), "")).toMatch("값을");
    expect(formErrors(COLS, { format: "", overlay: "", enable: "2", desc: "toolong" })).toEqual({ enable: "0 또는 1", desc: "5자 이하로 넣어 주세요" });
  });

  it("번호 칸은 이름을 같이, NULL 은 NULL 로", () => {
    const lookups = { format: [{ id: 2, name: "PE64" }] };
    expect(cellText(COLS[1], 2, lookups)).toBe("2 PE64");
    expect(cellText(COLS[1], 9, lookups)).toBe("9");
    expect(cellText(COLS[1], null, lookups)).toBe("NULL");
    expect(cellText(COLS[2], 0, lookups)).toBe("0");
  });

  it("칸 폭 · 정렬 · 입력 안내", () => {
    expect(columnWidth(COLS[0], "id")).toBe("80px");
    expect(columnWidth(col({ kind: "md5" }), "id")).toBe("300px");
    expect(columnWidth(COLS[3], "id")).toBe("100px");
    expect(columnWidth(COLS[4], "id")).toBeUndefined();
    expect(isNumberColumn(COLS[0])).toBe(true);
    expect(isNumberColumn(COLS[1])).toBe(false);
    expect(fieldHint(col({ kind: "md5" }))).toBe("32자리 hex");
    expect(fieldHint(COLS[4])).toBe("5자 이하 · 빈칸 = NULL");
  });
});
