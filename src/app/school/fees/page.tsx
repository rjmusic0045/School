"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, CircleCheck, Clock, IndianRupee, Search, TrendingUp } from "lucide-react";
import { Badge, Card, CountUp, EmptyState, ErrorBanner, Input, LinkButton, LoadingBlock, PageHeader, Pagination, ProgressBar, Select, StatCard, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ClassSectionFilters } from "@/components/school/ClassSectionFilters";
import { FeeStatusBadge, type FeeStatus } from "@/components/school/FeeStatusBadge";
import { qs } from "@/lib/api";
import { cn, fmtRupees } from "@/lib/format";
import { useApi, useDebounced, type Paged } from "@/lib/hooks";
import type { Lookups } from "@/lib/types";

interface FeeRow {
  _id: string;
  name: string;
  admissionNo: string;
  className?: string;
  sectionName?: string;
  status: string;
  total: number;
  paid: number;
  pending: number;
  activities: string[];
  feeStatus: FeeStatus;
}
type FeeList = Paged<FeeRow> & { summary: { total: number; paid: number; pending: number; studentsPending: number } };

const STATUS_TABS: Array<{ id: string; label: string; dot: string }> = [
  { id: "", label: "All", dot: "bg-slate-400" },
  { id: "pending", label: "Any pending", dot: "bg-amber-500" },
  { id: "unpaid", label: "Not paid", dot: "bg-rose-500" },
  { id: "partial", label: "Partly paid", dot: "bg-amber-400" },
  { id: "paid", label: "Fully paid", dot: "bg-emerald-500" },
];

const VALID_STATUSES = [...STATUS_TABS.map((t) => t.id), "not_set"];

/** Short Indian-style amount for compact labels: ₹9.2L, ₹45K. */
const shortRupees = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${Math.round(n / 1e3)}K` : `₹${n}`);

export default function FeesPage() {
  return (
    <Suspense>
      <Fees />
    </Suspense>
  );
}

function Fees() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialStatus = sp.get("status") ?? "";
  const lookups = useApi<Lookups>("/api/lookups");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ classId: "", sectionId: "", status: VALID_STATUSES.includes(initialStatus) ? initialStatus : "" });
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const list = useApi<FeeList>(lookups.data?.currentYear ? `/api/fees${qs({ q: dq, ...f, page, limit: 25 })}` : null);
  const upd = (p: Partial<typeof f>) => {
    setF({ ...f, ...p });
    setPage(1);
    // Keep the status in the URL so a refresh or shared link shows the same list.
    if (p.status !== undefined && p.status !== f.status) {
      window.history.replaceState(null, "", p.status ? `?status=${p.status}` : window.location.pathname);
    }
  };
  const sum = list.data?.summary;
  const pct = sum && sum.total ? (sum.paid / sum.total) * 100 : 0;
  const toggle = (status: string) => upd({ status: f.status === status ? "" : status });

  if (lookups.error) return <ErrorBanner message={lookups.error} onRetry={lookups.reload} />;
  if (!lookups.data) return <LoadingBlock />;

  return (
    <>
      <PageHeader title="Fees" description={lookups.data.currentYear ? `Academic year ${lookups.data.currentYear.name}` : undefined} />
      {!lookups.data.currentYear ? (
        <Card>
          <EmptyState title="Set up the academic year first" description="Fees are recorded for the current academic year." action={<LinkButton href="/school/academics">Go to setup</LinkButton>} />
        </Card>
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <StatCard label="Total fees" value={sum ? <CountUp value={sum.total} format={fmtRupees} /> : "—"} icon={<IndianRupee />} onClick={() => upd({ status: "" })} active={!f.status} actionLabels={["Show all", "Showing all"]} hint={!sum ? undefined : f.status ? `${list.data?.total ?? 0} students match this filter` : `${list.data?.total ?? 0} students`} />
            <StatCard label="Collected" tone="green" value={sum ? <CountUp value={sum.paid} format={fmtRupees} /> : "—"} icon={<CircleCheck />} onClick={() => toggle("paid")} active={f.status === "paid"} hint={sum ? `${pct.toFixed(1)}% of the year's fees` : undefined} />
            <StatCard label="Pending" tone="amber" value={sum ? <CountUp value={sum.pending} format={fmtRupees} /> : "—"} icon={<Clock />} onClick={() => toggle("pending")} active={f.status === "pending"} hint={sum ? `${sum.studentsPending} student${sum.studentsPending === 1 ? "" : "s"} still to pay` : undefined} />
          </div>
          {sum && sum.total > 0 && (
            <Card className="animate-fade-up mb-6 p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-500">
                    <TrendingUp className="h-4 w-4 text-emerald-500" /> Collection progress
                  </p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
                    <CountUp value={Math.round(pct * 10)} format={(n) => `${(n / 10).toFixed(1)}%`} />
                    <span className="ml-2 text-sm font-normal text-slate-500">
                      {shortRupees(sum.paid)} of {shortRupees(sum.total)} collected
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by fee status">
                  {STATUS_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={f.status === t.id}
                      onClick={() => upd({ status: t.id })}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition active:scale-95",
                        f.status === t.id ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 hover:ring-slate-300",
                      )}
                    >
                      <span className={cn("h-1.5 w-1.5 rounded-full", t.dot)} />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <ProgressBar
                className="mt-4 h-3"
                label="Fees collected"
                segments={[
                  { value: pct, className: "bg-gradient-to-r from-emerald-500 to-teal-400" },
                  { value: 100 - pct, className: "bg-amber-200/70" },
                ]}
              />
              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Collected {fmtRupees(sum.paid)}</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-300" /> Pending {fmtRupees(sum.pending)}</span>
              </div>
            </Card>
          )}
          <Card>
            <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 sm:flex sm:flex-wrap">
              <div className="relative col-span-2 flex-1 sm:min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="Search name or admission no."
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <ClassSectionFilters classes={lookups.data.classes} classId={f.classId} sectionId={f.sectionId} onChange={(v) => upd({ classId: v.classId, sectionId: v.sectionId })} className="w-full sm:w-40" />
              <Select className="col-span-2 w-full sm:w-44" value={f.status} onChange={(e) => upd({ status: e.target.value })} aria-label="Fee status">
                <option value="">All students</option>
                <option value="pending">Any fee pending</option>
                <option value="unpaid">Not paid</option>
                <option value="partial">Partly paid</option>
                <option value="paid">Fully paid</option>
                <option value="not_set">Fee not set</option>
              </Select>
            </div>
            {list.error && (
              <div className="p-4">
                <ErrorBanner message={list.error} onRetry={list.reload} />
              </div>
            )}
            {!list.data ? (
              !list.error && <LoadingBlock />
            ) : !list.data.items.length ? (
              <EmptyState icon={<IndianRupee className="h-6 w-6" />} title="No students found" description={dq || f.classId || f.status ? "Try changing the filters." : "Add students to start recording fees."} />
            ) : (
              <>
                <Table>
                  <thead>
                    <tr>
                      <Th>Student</Th>
                      <Th>Class</Th>
                      <Th>Activities</Th>
                      <Th className="text-right">Total</Th>
                      <Th className="text-right">Paid</Th>
                      <Th className="text-right">Pending</Th>
                      <Th>Status</Th>
                      <Th className="relative w-8"><span className="sr-only">Open</span></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.items.map((s) => (
                      <tr
                        key={s._id}
                        className="group cursor-pointer transition-colors hover:bg-brand-50/40"
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("a,button")) return;
                          router.push(`/school/students/${s._id}#fees`);
                        }}
                      >
                        <Td>
                          <Link href={`/school/students/${s._id}#fees`} className="block font-medium text-slate-900 hover:text-brand-600">
                            {s.name}
                          </Link>
                          <span className="font-mono text-xs text-slate-500">{s.admissionNo}</span>
                          {s.status !== "active" && (
                            <span className="ml-2">
                              <StatusBadge status={s.status} />
                            </span>
                          )}
                        </Td>
                        <Td className="whitespace-nowrap">
                          {s.className} - {s.sectionName}
                        </Td>
                        <Td>
                          <span className="flex flex-wrap gap-1">
                            {s.activities.length
                              ? s.activities.map((a) => (
                                  <Badge key={a} tone="brand">
                                    {a}
                                  </Badge>
                                ))
                              : "—"}
                          </span>
                        </Td>
                        <Td className="text-right tabular-nums">{fmtRupees(s.total)}</Td>
                        <Td className="text-right tabular-nums">{fmtRupees(s.paid)}</Td>
                        <Td className="text-right font-medium tabular-nums text-slate-900">
                          {fmtRupees(s.pending)}
                          {s.total > 0 && (
                            <div className="ml-auto mt-1.5 w-20" title={`${Math.round((s.paid / s.total) * 100)}% paid`}>
                              <ProgressBar
                                className="h-1"
                                label={`${s.name}: share paid`}
                                segments={[{ value: (s.paid / s.total) * 100, className: s.paid >= s.total ? "bg-emerald-500" : "bg-amber-400" }]}
                              />
                            </div>
                          )}
                        </Td>
                        <Td>
                          <FeeStatusBadge status={s.feeStatus} />
                        </Td>
                        <Td className="pr-4">
                          <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />
              </>
            )}
          </Card>
        </>
      )}
    </>
  );
}
