"use client";

import { useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { cn, fmtDate } from "@/lib/format";

type Day = { date: string; sent: number; failed: number; pending: number };

/** Status palette (reserved for state; always paired with icon + label). */
const SERIES = [
  { key: "sent", label: "Delivered / sent", color: "#10b981", Icon: CheckCircle2 },
  { key: "pending", label: "Pending", color: "#f59e0b", Icon: Clock },
  { key: "failed", label: "Failed", color: "#f43f5e", Icon: XCircle },
] as const;
type Key = (typeof SERIES)[number]["key"];

const H = 180; // plot height in px

function niceMax(v: number) {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
}

/** Stacked columns of parent notifications by delivery status; legend items toggle series. */
export function DeliveryTrend({ days, selected }: { days: Day[]; selected?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<Key>>(new Set());
  const shown = SERIES.filter((s) => !hidden.has(s.key));
  const max = niceMax(Math.max(...days.map((d) => shown.reduce((n, s) => n + d[s.key], 0)), 0));
  const ticks = [0, max / 2, max];
  const many = days.length > 7;
  const labelEvery = days.length > 14 ? 5 : days.length > 7 ? 2 : 1;
  const totals = SERIES.map((s) => days.reduce((n, d) => n + d[s.key], 0));

  const toggle = (k: Key) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else if (n.size < SERIES.length - 1) n.add(k);
      return n;
    });

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2 text-xs">
        {SERIES.map((s, i) => {
          const off = hidden.has(s.key);
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggle(s.key)}
              aria-pressed={!off}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset transition",
                off ? "text-slate-400 ring-slate-200 hover:text-slate-600" : "bg-white text-slate-700 shadow-[0_1px_2px_rgb(15_23_42/0.05)] ring-slate-200 hover:ring-slate-300",
              )}
              title={off ? `Show ${s.label}` : `Hide ${s.label}`}
            >
              <span className={cn("h-2 w-2 rounded-full transition", off && "opacity-30")} style={{ background: s.color }} />
              <s.Icon className={cn("h-3.5 w-3.5", off ? "text-slate-300" : "text-slate-400")} />
              {s.label}
              <span className={cn("tabular-nums", off ? "text-slate-300" : "text-slate-900")}>{totals[i].toLocaleString("en-IN")}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2" aria-hidden>
        <div className="relative w-8 shrink-0 text-right text-[11px] tabular-nums text-slate-400" style={{ height: H }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / max) * H }}>
              {t.toLocaleString("en-IN")}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.slice(1).map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ top: H - (t / max) * H }} />
          ))}
          <div className={cn("relative flex items-end border-b border-slate-200", many ? "gap-1" : "gap-2")} style={{ height: H }}>
            {days.map((d, i) => {
              const total = shown.reduce((n, s) => n + d[s.key], 0);
              const isSel = d.date === selected;
              return (
                <div
                  key={d.date}
                  className="relative flex h-full flex-1 cursor-default items-end justify-center"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  {(hover === i || isSel) && <div className={cn("absolute inset-0 rounded-md", hover === i ? "bg-slate-100/80" : "bg-brand-50/60")} />}
                  <div
                    className="relative flex w-full max-w-10 origin-bottom animate-[grow-y_0.6s_cubic-bezier(0.22,1,0.36,1)_both] flex-col-reverse gap-[2px]"
                    style={{ animationDelay: `${i * (many ? 15 : 40)}ms` }}
                  >
                    {shown.map((s) => {
                      const v = d[s.key];
                      if (!v) return null;
                      return <div key={s.key} style={{ height: Math.max(2, (v / max) * H - 2), background: s.color }} className={cn("w-full rounded-[3px] transition-opacity last:rounded-t-md", hover !== null && hover !== i && "opacity-50")} />;
                    })}
                  </div>
                  {hover === i && (
                    <div
                      className={cn(
                        "animate-scale-in absolute bottom-full z-10 mb-2 w-44 rounded-xl bg-white p-3 text-xs shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_12px_28px_-8px_rgb(15_23_42/0.25)]",
                        i < 2 ? "left-0" : i > days.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2",
                      )}
                    >
                      <p className="mb-1.5 font-medium text-slate-800">{fmtDate(d.date)}</p>
                      {shown.map((s) => (
                        <p key={s.key} className="flex items-center justify-between gap-2 text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                            {s.label}
                          </span>
                          <span className="tabular-nums text-slate-900">{d[s.key]}</span>
                        </p>
                      ))}
                      <p className="mt-1 flex justify-between border-t border-slate-100 pt-1 text-slate-500">
                        Total <span className="tabular-nums">{total}</span>
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className={cn("mt-1.5 flex", many ? "gap-1" : "gap-2")}>
            {days.map((d, i) => {
              const dt = new Date(`${d.date}T00:00:00`);
              const show = (days.length - 1 - i) % labelEvery === 0;
              return (
                <span key={d.date} className={cn("flex-1 text-center text-[11px]", d.date === selected ? "font-medium text-brand-600" : "text-slate-400")}>
                  {show ? (many ? dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : dt.toLocaleDateString("en-IN", { weekday: "short" })) : ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="sr-only">
        <table>
          <caption>Parent notifications by delivery status, last {days.length} days</caption>
          <thead>
            <tr>
              <th>Date</th>
              {SERIES.map((s) => (
                <th key={s.key}>{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>{d.date}</td>
                <td>{d.sent}</td>
                <td>{d.pending}</td>
                <td>{d.failed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
