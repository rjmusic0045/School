"use client";

import { useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { fmtDate } from "@/lib/format";

type Day = { date: string; sent: number; failed: number; pending: number };

/** Status palette (reserved for state; always paired with icon + label). */
const SERIES = [
  { key: "sent", label: "Delivered / sent", color: "#10b981", Icon: CheckCircle2 },
  { key: "pending", label: "Pending", color: "#f59e0b", Icon: Clock },
  { key: "failed", label: "Failed", color: "#f43f5e", Icon: XCircle },
] as const;

const H = 160; // plot height in px

function niceMax(v: number) {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
}

/** 7-day stacked columns of parent notifications by delivery status. */
export function DeliveryTrend({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.map((d) => d.sent + d.failed + d.pending), 0));
  const ticks = [0, max / 2, max];

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-4 text-xs text-slate-600" aria-hidden>
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            <s.Icon className="h-3.5 w-3.5 text-slate-400" />
            {s.label}
          </span>
        ))}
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
          <div className="relative flex items-end gap-2 border-b border-slate-200" style={{ height: H }}>
            {days.map((d, i) => {
              const total = d.sent + d.pending + d.failed;
              return (
                <div
                  key={d.date}
                  className="relative flex h-full flex-1 cursor-default items-end justify-center"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  {hover === i && <div className="absolute inset-0 rounded-md bg-slate-100/70" />}
                  <div className="relative flex w-full max-w-10 flex-col-reverse gap-[2px] transition-transform duration-200 group-hover:scale-y-100">
                    {SERIES.map((s) => {
                      const v = d[s.key];
                      if (!v) return null;
                      return <div key={s.key} style={{ height: Math.max(2, (v / max) * H - 2), background: s.color }} className="w-full rounded-[3px] last:rounded-t-md" />;
                    })}
                  </div>
                  {hover === i && (
                    <div className="animate-scale-in absolute bottom-full left-1/2 z-10 mb-2 w-44 -translate-x-1/2 rounded-xl bg-white p-3 text-xs shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_12px_28px_-8px_rgb(15_23_42/0.25)]">
                      <p className="mb-1.5 font-medium text-slate-800">{fmtDate(d.date)}</p>
                      {SERIES.map((s) => (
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
          <div className="mt-1.5 flex gap-2">
            {days.map((d) => (
              <span key={d.date} className="flex-1 text-center text-[11px] text-slate-400">
                {new Date(`${d.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" })}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="sr-only">
      <table>
        <caption>Parent notifications by delivery status, last 7 days</caption>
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
