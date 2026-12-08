"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Field, Input } from "@/components/ui";
import { fmtRupees } from "@/lib/format";

export interface FeeItem {
  kind: "school" | "activity";
  name: string;
  amount: number;
}
type Line = { name: string; amount: string };
export interface FeeDraft {
  fees: Line[];
  activities: Line[];
  discount: string;
}

const COMMON_ACTIVITIES = ["Dance", "Singing", "Swimming", "Music", "Karate", "Drawing", "Yoga", "Chess"];

export const emptyFees = (): FeeDraft => ({ fees: [{ name: "Tuition fee", amount: "" }], activities: [], discount: "" });

export function toFeeDraft(items: FeeItem[], discount: number): FeeDraft {
  const lines = (kind: FeeItem["kind"]) => items.filter((i) => i.kind === kind).map((i) => ({ name: i.name, amount: String(i.amount) }));
  const fees = lines("school");
  return { fees: fees.length ? fees : emptyFees().fees, activities: lines("activity"), discount: discount ? String(discount) : "" };
}

/** Fee rows without an amount are ignored; an activity may be free. */
export function feePayload(d: FeeDraft): { items: FeeItem[]; discount: number } {
  return {
    items: [
      ...d.fees.filter((f) => f.amount !== "").map((f) => ({ kind: "school" as const, name: f.name, amount: Number(f.amount) })),
      ...d.activities.map((a) => ({ kind: "activity" as const, name: a.name, amount: Number(a.amount) })),
    ],
    discount: Number(d.discount),
  };
}

function Amount({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <span className="relative block w-36 shrink-0">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
      <Input type="number" inputMode="numeric" min={0} step={1} placeholder="0" className="pl-7 tabular-nums" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** School fees, extra activities and discount. `showAmounts={false}` (teachers) offers only the activity choice. */
export function FeeFields({ value, onChange, showAmounts = true }: { value: FeeDraft; onChange: (v: FeeDraft) => void; showAmounts?: boolean }) {
  const [custom, setCustom] = useState("");
  const { items, discount } = feePayload(value);
  const total = items.reduce((n, i) => n + i.amount, 0) - discount;

  const options = [...COMMON_ACTIVITIES, ...value.activities.map((a) => a.name).filter((n) => !COMMON_ACTIVITIES.some((c) => same(c, n)))];
  const setFee = (i: number, p: Partial<Line>) => onChange({ ...value, fees: value.fees.map((f, j) => (j === i ? { ...f, ...p } : f)) });
  const toggle = (name: string, on: boolean) =>
    onChange({ ...value, activities: on ? [...value.activities, { name, amount: "" }] : value.activities.filter((a) => !same(a.name, name)) });
  const addCustom = () => {
    const typed = custom.trim();
    if (!typed) return;
    const name = options.find((o) => same(o, typed)) ?? typed;
    if (!value.activities.some((a) => same(a.name, name))) toggle(name, true);
    setCustom("");
  };

  return (
    <div className="space-y-6">
      {showAmounts && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-700">School fees</p>
          {value.fees.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input aria-label="Fee name" maxLength={60} placeholder="e.g. Tuition, Bus, Books" value={f.name} onChange={(e) => setFee(i, { name: e.target.value })} />
              <Amount label={`Amount for ${f.name || "fee"}`} value={f.amount} onChange={(amount) => setFee(i, { amount })} />
              <Button type="button" variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} aria-label={`Remove ${f.name || "fee"}`} onClick={() => onChange({ ...value, fees: value.fees.filter((_, j) => j !== i) })} />
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => onChange({ ...value, fees: [...value.fees, { name: "", amount: "" }] })}>
            Add another fee
          </Button>
        </div>
      )}

      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-700">Extra activities</p>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {options.map((name) => {
            const index = value.activities.findIndex((a) => same(a.name, name));
            return (
              <div key={name} className="flex min-h-10 items-center justify-between gap-3">
                <Checkbox label={name} checked={index >= 0} onChange={(on) => toggle(name, on)} />
                {showAmounts && index >= 0 && (
                  <Amount label={`Amount for ${name}`} value={value.activities[index].amount} onChange={(amount) => onChange({ ...value, activities: value.activities.map((a, j) => (j === index ? { ...a, amount } : a)) })} />
                )}
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="Other activity"
            maxLength={60}
            placeholder="Other activity"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // don't submit the student form
              addCustom();
            }}
          />
          <Button type="button" variant="secondary" className="shrink-0" icon={<Plus className="h-4 w-4" />} disabled={!custom.trim()} onClick={addCustom}>
            Add activity
          </Button>
        </div>
      </div>

      {showAmounts && (
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4">
          <Field label="Discount">
            <Amount label="Discount" value={value.discount} onChange={(d) => onChange({ ...value, discount: d })} />
          </Field>
          <p className="text-right">
            <span className="block text-sm text-slate-500">Total fee</span>
            <span className="text-2xl font-semibold tabular-nums text-slate-950">{fmtRupees(total)}</span>
          </p>
        </div>
      )}
    </div>
  );
}
