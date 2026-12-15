import type { ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "success" | "warning" | "error"; title?: string; children?: ReactNode }) {
  const styles = {
    info: "border-mission bg-mission-100 text-charcoal",
    success: "border-mission bg-mission-100 text-charcoal",
    warning: "border-signal bg-[#fdebd6] text-charcoal",
    error: "border-danger bg-[#f6ddd6] text-charcoal",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("border-l-4 px-4 py-3 text-sm", styles)}>
      {title && <p className="font-bold">{title}</p>}
      {children && <div className={title ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-2 border-dashed border-stone-200 px-6 py-10 text-center">
      <p className="font-display text-2xl text-mission">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-stone-700">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value, label, tone = "signal", className }: { value: number | null; label: string; tone?: "signal" | "mission"; className?: string }) {
  const pct = value == null ? 0 : Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-3.5 w-full overflow-hidden rounded-[2px] bg-stone-200"
      >
        <div className={cx("h-full", tone === "signal" ? "bg-signal" : "bg-mission")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function StatTile({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className={cx("px-4 py-3", accent ? "bg-mission text-white" : "panel")}>
      <p className={cx("eyebrow !text-[0.68rem]", accent ? "text-bone/85" : "text-stone-700")}>{label}</p>
      <p className="font-display mt-1 text-3xl">{value}</p>
      {sub && <p className={cx("mt-0.5 text-xs", accent ? "text-bone/85" : "text-stone-700")}>{sub}</p>}
    </div>
  );
}

export function SectionHeading({ eyebrow, title, children, light }: { eyebrow?: string; title: string; children?: ReactNode; light?: boolean }) {
  return (
    <div className="mb-6">
      {eyebrow && <p className={cx("font-display text-lg sm:text-xl", light ? "text-signal" : "text-mission")}>{eyebrow}</p>}
      <h2 className={cx("font-display mt-1 text-4xl sm:text-5xl", light ? "text-bone" : "text-charcoal")}><span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.16em]">{title}</span></h2>
      {children && <div className={cx("mt-2 max-w-2xl", light ? "text-bone/85" : "text-stone-700")}>{children}</div>}
    </div>
  );
}

export function Badge({ children, tone = "stone" }: { children: ReactNode; tone?: "stone" | "green" | "orange" | "dark" | "red" }) {
  const t = {
    stone: "bg-stone-200 text-charcoal",
    green: "bg-mission text-white",
    orange: "bg-signal text-charcoal",
    dark: "bg-charcoal text-bone",
    red: "bg-danger text-white",
  }[tone];
  return <span className={cx("inline-block rounded-[2px] px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider", t)}>{children}</span>;
}

export function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <p className="hint" id={htmlFor ? `${htmlFor}-hint` : undefined}>{hint}</p>}
      {error && <p className="error-text" id={htmlFor ? `${htmlFor}-error` : undefined}>{error}</p>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-stone-700">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone border-t-mission" aria-hidden />
      {label}
    </span>
  );
}
