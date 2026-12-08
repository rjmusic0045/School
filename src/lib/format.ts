import { twMerge } from "tailwind-merge";

/** "2026-12-01" -> "01 Dec 2026" */
export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function fmtWeekday(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long" });
}

/** 125000 -> "₹1,25,000" */
export function fmtRupees(n: number): string {
  return `₹${n.toLocaleString("en-IN")}`;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function sentCount(s?: Record<string, number>) {
  if (!s) return 0;
  return (s.sent ?? 0) + (s.delivered ?? 0) + (s.read ?? 0);
}

/** Joins class names; later Tailwind classes override earlier conflicting ones (e.g. w-full vs w-44). */
export function cn(...c: Array<string | false | null | undefined>): string {
  return twMerge(c.filter(Boolean).join(" "));
}
