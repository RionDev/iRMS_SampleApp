import { useThemeStore } from "@common/stores/themeStore";
import type { ReactNode } from "react";
import type { TableInfo } from "../types/exclude";

/** 화면 맨 위 한 줄 — 어느 표를 보고 있는지(photon-db 표 이름)와 표의 주의 사항, 오른쪽에 버튼. */
export function TableHeader({ table, name, children }: { table: TableInfo | undefined; name: string; children?: ReactNode }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div data-guide="table-name" style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", flexShrink: 0 }}>
      <span style={{ fontFamily: "monospace", fontSize: theme.fontSize.lg, fontWeight: 700, color: c.text }}>photon-db.{name}</span>
      {table?.unique.length ? (
        <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted }}>겹치면 안 되는 칸: {table.unique.join(" + ")}</span>
      ) : null}
      {table?.note && <span style={{ fontSize: theme.fontSize.sm, color: c.textMuted }}>{table.note}</span>}
      <span style={{ marginLeft: "auto", display: "inline-flex", gap: "8px", alignItems: "center" }}>{children}</span>
    </div>
  );
}
