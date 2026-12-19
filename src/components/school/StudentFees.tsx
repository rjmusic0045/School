"use client";

import { useEffect, useRef, useState } from "react";
import { IndianRupee, Pencil } from "lucide-react";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorBanner, Field, Input, LoadingBlock, Modal, Select, Table, Td, Th } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { FeeFields, feePayload, toFeeDraft, type FeeDraft, type FeeItem } from "@/components/school/FeeFields";
import { FeeStatusBadge, type FeeStatus } from "@/components/school/FeeStatusBadge";
import { apiSend } from "@/lib/api";
import { cn, fmtDate, fmtRupees } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Payment {
  _id: string;
  amount: number;
  date: string;
  method: string;
  reference?: string;
  note?: string;
  recordedByName?: string;
  cancelledAt?: string;
  cancelledByName?: string;
  cancelReason?: string;
}
interface Fees {
  items: FeeItem[];
  discount: number;
  total: number;
  paid: number;
  pending: number;
  status: FeeStatus;
  today: string;
  payments: Payment[];
}

const METHODS: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque" };

/** Fee summary, breakdown and payment history for one student (school admins only). */
export function StudentFees({ studentId, onChanged }: { studentId: string; onChanged: () => void }) {
  const toast = useToast();
  const fees = useApi<Fees>(`/api/students/${studentId}/fees`);
  const [plan, setPlan] = useState<FeeDraft | null>(null);
  const [pay, setPay] = useState<{ amount: string; date: string; method: string; reference: string; note: string } | null>(null);
  const [cancel, setCancel] = useState<{ payment: Payment; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const loaded = !!fees.data;

  // Arriving from the Fees list (…#fees): scroll here once loaded and flash the card.
  useEffect(() => {
    if (!loaded || window.location.hash !== "#fees" || !anchor.current) return;
    anchor.current.scrollIntoView({ behavior: "smooth", block: "start" });
    const on = setTimeout(() => setFlash(true), 300);
    const off = setTimeout(() => setFlash(false), 2300);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [loaded]);

  const closeAll = () => {
    setPlan(null);
    setPay(null);
    setCancel(null);
    setError(null);
  };
  const save = async (path: string, method: "PUT" | "POST", body: unknown, ok: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiSend(`/api/students/${studentId}/fees${path}`, method, body);
      toast.success(ok);
      closeAll();
      onChanged();
      await fees.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (fees.error) return <ErrorBanner message={fees.error} onRetry={fees.reload} />;
  if (!fees.data) return <LoadingBlock />;
  const f = fees.data;

  return (
    <div id="fees" ref={anchor} className={cn("scroll-mt-24 rounded-2xl transition-shadow duration-700", flash && "shadow-[0_0_0_3px_rgb(99_102_241/0.45)]")}>
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            Fees <FeeStatusBadge status={f.status} />
          </span>
        }
        actions={
          <>
            <Button size="sm" variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setPlan(toFeeDraft(f.items, f.discount))}>
              {f.items.length ? "Edit fees" : "Set fees"}
            </Button>
            {f.pending > 0 && (
              <Button size="sm" icon={<IndianRupee className="h-4 w-4" />} onClick={() => setPay({ amount: "", date: f.today, method: "cash", reference: "", note: "" })}>
                Record payment
              </Button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100">
        <Figure label="Total fee" value={f.total} />
        <Figure label="Paid" value={f.paid} className="text-emerald-700" />
        <Figure label="Pending" value={f.pending} className={f.pending > 0 ? "text-rose-700" : undefined} />
      </div>

      <div className="grid lg:grid-cols-3">
        <div className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">Fee details</h4>
          {f.items.length === 0 ? (
            <p className="text-sm text-slate-500">No fees set for this student yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {f.items.map((i) => (
                <li key={`${i.kind}:${i.name}`} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 flex-wrap items-center gap-2 text-slate-700">
                    {i.name} {i.kind === "activity" && <Badge tone="brand">Activity</Badge>}
                  </span>
                  <span className="tabular-nums text-slate-900">{fmtRupees(i.amount)}</span>
                </li>
              ))}
              {f.discount > 0 && (
                <li className="flex justify-between gap-3 text-emerald-700">
                  <span>Discount</span>
                  <span className="tabular-nums">−{fmtRupees(f.discount)}</span>
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="min-w-0 lg:col-span-2">
          <h4 className="px-5 pb-3 pt-5 text-sm font-semibold text-slate-900">Payment history</h4>
          {f.payments.length === 0 ? (
            <EmptyState title="No payments yet" icon={<IndianRupee className="h-6 w-6" />} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Amount</Th>
                  <Th>Method</Th>
                  <Th>Recorded by</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {f.payments.map((p) => (
                  <tr key={p._id}>
                    <Td className="whitespace-nowrap">{fmtDate(p.date)}</Td>
                    <Td className={cn("font-medium tabular-nums text-slate-900", p.cancelledAt && "text-slate-400 line-through")}>{fmtRupees(p.amount)}</Td>
                    <Td>
                      {METHODS[p.method] ?? p.method}
                      {(p.reference || p.note) && <span className="block text-xs text-slate-500">{[p.reference, p.note].filter(Boolean).join(" · ")}</span>}
                    </Td>
                    <Td>{p.recordedByName}</Td>
                    <Td className="text-right">
                      {p.cancelledAt ? (
                        <>
                          <Badge tone="red">Cancelled</Badge>
                          <span className="mt-1 block text-xs text-slate-500">
                            {p.cancelReason} ({p.cancelledByName})
                          </span>
                        </>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => setCancel({ payment: p, reason: "" })}>
                          Cancel
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(plan)}
        onClose={closeAll}
        title="Fees & activities"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeAll}>
              Close
            </Button>
            <Button loading={busy} onClick={() => plan && save("", "PUT", feePayload(plan), "Fees saved")}>
              Save fees
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <Alert tone="red">{error}</Alert>}
          {plan && <FeeFields value={plan} onChange={setPlan} />}
        </div>
      </Modal>

      <Modal
        open={Boolean(pay)}
        onClose={closeAll}
        title="Record payment"
        description={`Pending: ${fmtRupees(f.pending)}`}
        footer={
          <>
            <Button variant="secondary" onClick={closeAll}>
              Close
            </Button>
            <Button type="submit" form="fee-payment" loading={busy}>
              Save payment
            </Button>
          </>
        }
      >
        {pay && (
          <form
            id="fee-payment"
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void save("/payments", "POST", { ...pay, amount: Number(pay.amount), reference: pay.reference || undefined, note: pay.note || undefined }, "Payment recorded");
            }}
          >
            {error && (
              <div className="sm:col-span-2">
                <Alert tone="red">{error}</Alert>
              </div>
            )}
            <Field label="Amount (₹)" required>
              <Input type="number" inputMode="numeric" required autoFocus min={1} max={f.pending} step={1} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
            </Field>
            <Field label="Date received" required>
              <Input type="date" required max={f.today} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} />
            </Field>
            <Field label="Method">
              <Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                {Object.entries(METHODS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Receipt / transaction no.">
              <Input maxLength={60} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
            </Field>
            <Field label="Note" className="sm:col-span-2">
              <Input maxLength={200} placeholder="e.g. Term 1" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
            </Field>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(cancel)}
        onClose={closeAll}
        title="Cancel this payment?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeAll}>
              Keep payment
            </Button>
            <Button variant="danger" loading={busy} disabled={(cancel?.reason.trim().length ?? 0) < 3} onClick={() => cancel && save(`/payments/${cancel.payment._id}/cancel`, "POST", { reason: cancel.reason }, "Payment cancelled")}>
              Cancel payment
            </Button>
          </>
        }
      >
        {cancel && (
          <div className="space-y-4">
            {error && <Alert tone="red">{error}</Alert>}
            <p className="text-sm text-slate-600">
              {fmtRupees(cancel.payment.amount)} received on {fmtDate(cancel.payment.date)} will be added back to the pending fee. It stays in the history as cancelled.
            </p>
            <Field label="Reason" required>
              <Input autoFocus maxLength={200} placeholder="e.g. Wrong amount entered" value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </Card>
    </div>
  );
}

function Figure({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="px-3 py-4 sm:px-5">
      <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
      <p className={cn("mt-1 text-lg font-semibold tabular-nums text-slate-950 sm:text-2xl", className)}>{fmtRupees(value)}</p>
    </div>
  );
}
