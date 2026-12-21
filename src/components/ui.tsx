import { Button } from "@common/components/Button";
import { Icon } from "@common/components/Icon";
import { useThemeStore } from "@common/stores/themeStore";
import { useId, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";

/** 샘플 앱 화면 공용 조각 (관리자 · 패턴 앱 ui.tsx 와 같은 모양) — 숫자 칸 · 서랍 틀 · 이름-값 목록 · 알림 상자 · 시각 표기 */

export const MONO = "ui-monospace, Menlo, Consolas, monospace";

/** ISO · "YYYY-MM-DD HH:MM:SS" → "2026-12-03 18:08" (현지 시각). 없으면 null */
export function fmtTime(v: string | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v.slice(0, 16);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 빈 값 — 흐린 "-" */
export function None() {
  const { theme } = useThemeStore();
  return <span style={{ color: theme.colors.textMuted }}>-</span>;
}

/** 자물쇠 (바꿀 수 없음) */
export function LockMark({ title }: { title: string }) {
  const { theme } = useThemeStore();
  return (
    <span role="img" aria-label={title} title={title} style={{ display: "inline-flex", color: theme.colors.textMuted, marginLeft: "6px", verticalAlign: "middle" }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    </span>
  );
}

/** 표 위 숫자 칸 한 줄 — 이름 · 큰 숫자 · 흐린 설명 */
export function NumberTiles({ tiles, guide }: { tiles: { label: string; value: number | null; hint?: string; tone?: "warning" | "danger" }[]; guide?: string }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div data-guide={guide} style={{ display: "grid", gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`, gap: "12px", flex: "none" }}>
      {tiles.map((t) => (
        <div key={t.label} style={{ padding: "12px 16px", background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radius.lg, minWidth: 0 }}>
          <div style={{ fontSize: theme.fontSize.sm, color: c.textSecondary }}>{t.label}</div>
          <div style={{ fontSize: "22px", fontWeight: 600, lineHeight: 1.3, fontVariantNumeric: "tabular-nums", color: t.value && t.tone ? (t.tone === "danger" ? c.dangerSoftText : c.warningSoftText) : c.text }}>
            {t.value == null ? "-" : t.value.toLocaleString()}
          </div>
          {t.hint && <div style={{ fontSize: theme.fontSize.sm, color: c.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.hint}</div>}
        </div>
      ))}
    </div>
  );
}

/** 표 카드 안 40px 띠 (상태 칩 · 안내 한 줄) */
export function StripRow({ children, guide }: { children: ReactNode; guide?: string }) {
  const { theme } = useThemeStore();
  return (
    <div data-guide={guide} style={{ flex: "0 0 40px", display: "flex", alignItems: "center", gap: "10px", padding: "0 16px", borderBottom: `1px solid ${theme.colors.border}`, fontSize: theme.fontSize.sm, color: theme.colors.textMuted, minWidth: 0 }}>
      {children}
    </div>
  );
}

/** 보기 서랍 틀 — 머리 64px(제목 · 배지 · ×) / 내용(스크롤) / 아래 단추 줄 */
export function DrawerShell({ title, badge, onClose, children, footer }: { title: ReactNode; badge?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", color: c.text, fontSize: theme.fontSize.base }}>
      <div style={{ flex: "0 0 64px", display: "flex", alignItems: "center", gap: "10px", padding: "0 24px", borderBottom: `1px solid ${c.border}`, minWidth: 0 }}>
        <h2 style={{ margin: 0, fontSize: theme.fontSize.lg, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{title}</h2>
        {badge}
        <Button type="button" variant="ghost" size="sm" aria-label="닫기" onClick={onClose} style={{ marginLeft: "auto" }}>
          <Icon name="x" size={16} />
        </Button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: "auto", padding: "16px 24px 24px" }}>{children}</div>
      {footer && (
        <div style={{ flex: "none", display: "flex", alignItems: "center", gap: "8px", padding: "12px 24px", borderTop: `1px solid ${c.border}` }}>{footer}</div>
      )}
    </div>
  );
}

/** 이름-값 목록 */
export function KV({ rows, labelWidth = 88, style }: { rows: [string, ReactNode][]; labelWidth?: number; style?: CSSProperties }) {
  const { theme } = useThemeStore();
  return (
    <dl style={{ margin: "0 0 20px", display: "grid", gridTemplateColumns: `${labelWidth}px minmax(0, 1fr)`, gap: "10px 12px", ...style }}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "contents" }}>
          <dt style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.sm, paddingTop: "1px" }}>{k}</dt>
          <dd style={{ margin: 0, overflowWrap: "anywhere" }}>{v ?? <None />}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 알림 상자 — info 파랑 · danger 빨강 · warning 노랑 */
export function Note({ tone = "info", children, style }: { tone?: "info" | "danger" | "warning"; children: ReactNode; style?: CSSProperties }) {
  const { theme } = useThemeStore();
  const c = theme.colors;
  const bg = tone === "danger" ? c.dangerSoft : tone === "warning" ? c.warningSoft : c.primarySoft;
  const fg = tone === "danger" ? c.dangerSoftText : tone === "warning" ? c.warningSoftText : c.primarySoftText;
  return (
    <div role={tone === "danger" ? "alert" : undefined} style={{ padding: "10px 12px", borderRadius: theme.radius.md, background: bg, color: fg, fontSize: theme.fontSize.sm, lineHeight: 1.6, ...style }}>
      {children}
    </div>
  );
}

/** 구획 제목 — 굵은 이름 + 흐린 설명 */
export function SectionTitle({ title, hint }: { title: string; hint?: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "8px", margin: "0 0 8px" }}>
      <b style={{ fontSize: theme.fontSize.base, fontWeight: 600 }}>{title}</b>
      {hint && <span style={{ fontSize: theme.fontSize.sm, color: theme.colors.textMuted }}>{hint}</span>}
    </div>
  );
}

/** 창 아래 단추 줄 왼쪽의 빨간 글자 지우기 */
export function DangerLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  const { theme } = useThemeStore();
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ marginRight: "auto", border: "none", background: "none", padding: 0, color: theme.colors.dangerSoftText, fontFamily: theme.fontFamily, fontSize: theme.fontSize.sm, cursor: "pointer" }}
    >
      {children}
    </button>
  );
}

/** 입력 칸 묶음 (이름 + 흐린 설명 + 내용) */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const { theme } = useThemeStore();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
      <label style={{ fontSize: theme.fontSize.sm, color: theme.colors.textSecondary }}>
        {label}
        {hint && <span style={{ color: theme.colors.textMuted, marginLeft: "6px" }}>{hint}</span>}
      </label>
      {children}
    </div>
  );
}

/** 창 안 select · input · textarea 모양 */
export function useControlStyle(): CSSProperties {
  const { theme } = useThemeStore();
  return {
    width: "100%",
    height: "36px",
    padding: "0 10px",
    borderRadius: theme.radius.sm,
    border: `1px solid ${theme.colors.border}`,
    fontFamily: theme.fontFamily,
    fontSize: theme.fontSize.base,
    color: theme.colors.text,
    backgroundColor: theme.colors.surface,
    boxSizing: "border-box",
  };
}

/** 창 안 글자 칸 — Field 와 같은 이름 · 설명 모양, 바깥 여백 없음 (공통 Input 은 아래 12px 여백이 붙어 창 간격이 어긋남) */
export function TextField({ label, hint, style, ...rest }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const { theme } = useThemeStore();
  const control = useControlStyle();
  const id = useId();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
      <label htmlFor={id} style={{ fontSize: theme.fontSize.sm, color: theme.colors.textSecondary }}>
        {label}
        {hint && <span style={{ color: theme.colors.textMuted, marginLeft: "6px" }}>{hint}</span>}
      </label>
      <input id={id} {...rest} style={{ ...control, ...(rest.disabled ? { backgroundColor: theme.colors.surfaceMuted, color: theme.colors.textMuted } : null), ...style }} />
    </div>
  );
}

/** 라디오 한 줄 */
export function RadioRow<V extends string>({ name, value, options, onChange, disabled }: { name: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; disabled?: boolean }) {
  const { theme } = useThemeStore();
  return (
    <div role="radiogroup" style={{ display: "flex", gap: "18px", alignItems: "center", minHeight: "28px" }}>
      {options.map((o) => (
        <label key={o.value} style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: disabled ? "default" : "pointer", color: theme.colors.text, fontSize: theme.fontSize.base }}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} disabled={disabled} />
          {o.label}
        </label>
      ))}
    </div>
  );
}
