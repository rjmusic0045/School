"use client";

import { forwardRef, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight, Loader2, X, Inbox } from "lucide-react";
import { cn } from "@/lib/format";

/* ---------------- Button ---------------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";
const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(67_56_202/0.35),0_4px_12px_-4px_rgb(79_70_229/0.55)] hover:to-brand-700",
  secondary:
    "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 shadow-[0_1px_2px_rgb(15_23_42/0.05)] hover:bg-slate-50 hover:text-slate-900 hover:ring-slate-300",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  danger:
    "bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(190_18_60/0.3),0_4px_12px_-4px_rgb(225_29_72/0.5)] hover:to-rose-700",
  success:
    "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(4_120_87/0.3),0_4px_12px_-4px_rgb(5_150_105/0.5)] hover:to-emerald-700",
};
const sizes = { sm: "h-8 px-3 text-xs gap-1.5 rounded-lg", md: "h-10 px-4 text-sm gap-2 rounded-[10px]", lg: "h-12 px-5 text-base gap-2 rounded-xl" };
const buttonBase =
  "inline-flex items-center justify-center font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: keyof typeof sizes;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        buttonBase,
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  icon,
  children,
  className,
}: {
  href: string;
  variant?: Variant;
  size?: keyof typeof sizes;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={cn(buttonBase, variants[variant], sizes[size], className)}>
      {icon}
      {children}
    </Link>
  );
}

/* ---------------- Form controls ---------------- */

const control =
  "w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-[0_1px_2px_rgb(15_23_42/0.04)] placeholder:text-slate-400 transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(control, "h-10", className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(control, "min-h-[80px] py-2 leading-relaxed", className)} {...p} />;
});

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return (
    <select ref={ref} className={cn(control, "ui-select h-10 cursor-pointer pr-9", className)} {...p}>
      {children}
    </select>
  );
});

export function Field({ label, hint, error, required, children, className }: { label: string; hint?: string; error?: string; required?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Checkbox({ label, checked, onChange, disabled, description }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; description?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5", disabled && "cursor-not-allowed opacity-60")}>
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600 focus:ring-brand-500"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="text-sm text-slate-700">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
}

export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:opacity-50", checked ? "bg-gradient-to-r from-brand-500 to-violet-500 shadow-[inset_0_1px_2px_rgb(0_0_0/0.1)]" : "bg-slate-200 shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]")}
    >
      <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.2)] transition-transform duration-200", checked ? "translate-x-5" : "translate-x-0.5")} />
    </button>
  );
}

/* ---------------- Layout pieces ---------------- */

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-2xl bg-white shadow-[0_0_0_1px_rgb(15_23_42/0.06),0_1px_2px_rgb(15_23_42/0.04),0_4px_16px_-6px_rgb(15_23_42/0.06)]", className)} {...p}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h3 className="text-[15px] font-semibold tracking-tight text-slate-900">{title}</h3>
        {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, back }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; back?: string }) {
  return (
    <div className="animate-fade-up mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && (
          <Link href={back} className="mb-3 inline-flex items-center gap-1 rounded-lg py-1 pr-2 text-sm font-medium text-slate-500 transition hover:text-slate-800">
            <ChevronLeft className="h-4 w-4" /> Back
          </Link>
        )}
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const statTones = {
  brand: { tile: "from-brand-500 to-violet-500 shadow-brand-500/30", glow: "bg-brand-400/20" },
  green: { tile: "from-emerald-500 to-teal-500 shadow-emerald-500/30", glow: "bg-emerald-400/20" },
  red: { tile: "from-rose-500 to-pink-500 shadow-rose-500/30", glow: "bg-rose-400/20" },
  amber: { tile: "from-amber-400 to-orange-500 shadow-amber-500/30", glow: "bg-amber-400/20" },
  slate: { tile: "from-slate-600 to-slate-800 shadow-slate-500/30", glow: "bg-slate-400/20" },
  sky: { tile: "from-sky-500 to-cyan-500 shadow-sky-500/30", glow: "bg-sky-400/20" },
};

/**
 * Animates a number from its previous value to `value` (ease-out, ~0.8s).
 * Respects reduced-motion; `format` renders each frame (e.g. rupees).
 */
export function CountUp({ value, format = (n) => n.toLocaleString("en-IN"), duration = 800 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (start === value || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) {
      from.current = value;
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min((t - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const n = Math.round(start + (value - start) * eased);
      from.current = n;
      setShown(n);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(shown)}</>;
}

/**
 * Number tile. `href` makes it a link; `onClick` makes it a toggle button
 * (e.g. a filter) and `active` highlights the selected one. Plain numbers
 * count up when they change.
 */
export function StatCard({ label, value, icon, tone = "brand", hint, href, onClick, active, footer, actionLabels = ["Filter", "Filtered"] }: { label: string; value: React.ReactNode; icon: React.ReactNode; tone?: keyof typeof statTones; hint?: React.ReactNode; href?: string; onClick?: () => void; active?: boolean; footer?: React.ReactNode; /** [idle, active] text for clickable filter cards. */ actionLabels?: [string, string] }) {
  const t = statTones[tone];
  const interactive = !!(href || onClick);
  const body = (
    <Card
      className={cn(
        "group relative h-full overflow-hidden p-5 text-left",
        interactive && "transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_12px_32px_-12px_rgb(15_23_42/0.18)] active:translate-y-0 active:scale-[0.99]",
        active && "ring-2 ring-brand-500 ring-offset-2 ring-offset-[#f7f8fc]",
      )}
    >
      <div className={cn("pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-60 blur-2xl transition-opacity", t.glow, (interactive || active) && "group-hover:opacity-100", active && "opacity-100")} />
      <div className="relative flex items-start justify-between gap-3">
        <p className="truncate text-sm font-medium text-slate-500">{label}</p>
        <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg transition-transform duration-300 [&_svg]:h-[18px] [&_svg]:w-[18px]", t.tile, interactive && "group-hover:rotate-6 group-hover:scale-110")}>{icon}</div>
      </div>
      <p className="relative mt-1 text-[32px] font-semibold leading-none tracking-tight text-slate-950 tabular-nums">{typeof value === "number" ? <CountUp value={value} /> : value}</p>
      {footer && <div className="relative mt-3">{footer}</div>}
      <div className="relative mt-3 flex min-h-[18px] items-center justify-between gap-2">
        <p className="truncate text-xs text-slate-500">{hint}</p>
        {href && <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-slate-600" />}
        {onClick && <span className={cn("shrink-0 text-[11px] font-medium transition", active ? "text-brand-600" : "text-slate-300 group-hover:text-slate-500")}>{active ? actionLabels[1] : actionLabels[0]}</span>}
      </div>
    </Card>
  );
  if (href)
    return (
      <Link href={href} className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} aria-pressed={!!active} className="block h-full w-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
        {body}
      </button>
    );
  return body;
}

/** Tiny trend line (no axes) for stat cards. The last point is marked. */
export function Sparkline({ values, color = "#6366f1", className, label }: { values: number[]; color?: string; className?: string; label?: string }) {
  const id = `spark${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (values.length < 2) return null;
  const W = 120;
  const H = 32;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 3 - (v / max) * (H - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn("h-8 w-full overflow-visible", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={!label}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pathLength={300} className="animate-draw" />
      <circle cx={lx} cy={ly} r="2.75" fill="white" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Small "+12% vs yesterday" chip. `goodWhenUp` flips the colouring for metrics like failures. */
export function Delta({ now, prev, goodWhenUp = true, suffix = "vs yesterday" }: { now: number; prev: number; goodWhenUp?: boolean; suffix?: string }) {
  if (!prev && !now) return <span className="text-xs text-slate-400">No activity {suffix.replace("vs ", "")}</span>;
  const diff = now - prev;
  const pct = prev ? Math.round((diff / prev) * 100) : null;
  const good = diff === 0 ? null : diff > 0 === goodWhenUp;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
      <span className={cn("inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold tabular-nums", good === null ? "bg-slate-100 text-slate-600" : good ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
        {diff > 0 ? "↑" : diff < 0 ? "↓" : "→"} {pct === null ? `+${diff.toLocaleString("en-IN")}` : `${Math.abs(pct)}%`}
      </span>
      {suffix}
    </span>
  );
}

/** Horizontal progress bar; segments are shares of 100. */
export function ProgressBar({ segments, className, label }: { segments: Array<{ value: number; className: string }>; className?: string; label?: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(r);
  }, []);
  const total = segments.reduce((n, s) => n + s.value, 0);
  return (
    <div className={cn("flex h-2 overflow-hidden rounded-full bg-slate-100", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(total)}>
      {segments.map((s, i) => (
        <div key={i} className={cn("h-full transition-[width] duration-700 ease-out first:rounded-l-full last:rounded-r-full", s.className)} style={{ width: mounted ? `${Math.max(0, Math.min(100, s.value))}%` : "0%" }} />
      ))}
    </div>
  );
}

/* ---------------- Badges ---------------- */

const badgeTones = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
  brand: "bg-brand-50 text-brand-700 ring-brand-600/20",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
};
export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = "slate", children, className, dot }: { tone?: BadgeTone; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", badgeTones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const statusMap: Record<string, { tone: BadgeTone; label: string }> = {
  pending: { tone: "amber", label: "Pending" },
  processing: { tone: "amber", label: "Sending" },
  sent: { tone: "blue", label: "Sent" },
  delivered: { tone: "green", label: "Delivered" },
  read: { tone: "green", label: "Read" },
  failed: { tone: "red", label: "Failed" },
  skipped: { tone: "slate", label: "Not sent" },
  draft: { tone: "slate", label: "Draft" },
  published: { tone: "green", label: "Published" },
  active: { tone: "green", label: "Active" },
  inactive: { tone: "slate", label: "Inactive" },
  suspended: { tone: "red", label: "Suspended" },
  rejected: { tone: "red", label: "Rejected" },
  deactivated: { tone: "slate", label: "Deactivated" },
  granted: { tone: "green", label: "Consent given" },
  withdrawn: { tone: "red", label: "Opted out" },
  transferred: { tone: "slate", label: "Transferred" },
  alumni: { tone: "slate", label: "Alumni" },
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const s = statusMap[status] ?? { tone: "slate" as const, label: status };
  return (
    <Badge tone={s.tone} dot>
      {label ?? s.label}
    </Badge>
  );
}

/* ---------------- Table ---------------- */

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-[640px] text-left text-sm [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-slate-50/80 [&_tbody_tr:last-child_td]:border-b-0">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn("border-b border-slate-200/70 bg-slate-50/80 px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 first:pl-5 last:pr-5", className)}>{children}</th>;
}
export function Td({ children, className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={cn("border-b border-slate-100 px-4 py-3.5 align-middle text-slate-700 first:pl-5 last:pr-5", className)} {...p}>
      {children}
    </td>
  );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
      <span>
        {total.toLocaleString("en-IN")} record{total === 1 ? "" : "s"}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft className="h-4 w-4" />} aria-label="Previous page" />
        <span className="tabular-nums">
          Page {page} of {pages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} icon={<ChevronRight className="h-4 w-4" />} aria-label="Next page" />
      </div>
    </div>
  );
}

/* ---------------- Feedback ---------------- */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-brand-600", className)} />;
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-sm text-slate-500" role="status">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-[0_0_0_1px_rgb(15_23_42/0.06),0_4px_12px_-4px_rgb(15_23_42/0.1)]">
        <Spinner className="h-5 w-5" />
      </span>
      {label}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="relative mb-4">
        <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-brand-100/60 blur-xl" />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-white to-slate-50 text-brand-500 shadow-[0_0_0_1px_rgb(15_23_42/0.06),0_6px_16px_-6px_rgb(15_23_42/0.15)]">{icon ?? <Inbox className="h-6 w-6" />}</div>
      </div>
      <p className="font-semibold text-slate-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
      <span>{message}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Alert({ tone = "brand", title, children, icon }: { tone?: "brand" | "amber" | "green" | "red"; title?: string; children?: React.ReactNode; icon?: React.ReactNode }) {
  const t = {
    brand: "border-brand-200 bg-brand-50 text-brand-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900",
    red: "border-rose-200 bg-rose-50 text-rose-900",
  }[tone];
  return (
    <div className={cn("flex gap-3 rounded-xl border px-4 py-3.5 text-sm shadow-[0_1px_2px_rgb(15_23_42/0.04)]", t)}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
    </div>
  );
}

/* ---------------- Modal ---------------- */

export function Modal({ open, onClose, title, description, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }[size];
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn("animate-scale-in flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_24px_64px_-12px_rgb(15_23_42/0.35)] sm:rounded-2xl", w)}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", danger, loading, onConfirm, onClose }: { open: boolean; title: string; message: React.ReactNode; confirmLabel?: string; danger?: boolean; loading?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-slate-600">{message}</div>
    </Modal>
  );
}

/* ---------------- Tabs ---------------- */

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string; count?: number }>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1 ring-1 ring-inset ring-slate-200/60">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
            value === t.id ? "bg-white text-slate-900 shadow-[0_1px_3px_rgb(15_23_42/0.1),0_0_0_1px_rgb(15_23_42/0.04)]" : "text-slate-500 hover:text-slate-800",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded-full bg-slate-200/70 px-1.5 text-xs tabular-nums text-slate-600">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
