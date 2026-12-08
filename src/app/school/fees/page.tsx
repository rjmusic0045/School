"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheck, Clock, IndianRupee, Search } from "lucide-react";
import { Badge, Card, EmptyState, ErrorBanner, Input, LinkButton, LoadingBlock, PageHeader, Pagination, Select, StatCard, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ClassSectionFilters } from "@/components/school/ClassSectionFilters";
import { FeeStatusBadge, type FeeStatus } from "@/components/school/FeeStatusBadge";
import { qs } from "@/lib/api";
import { fmtRupees } from "@/lib/format";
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

export default function FeesPage() {
  const lookups = useApi<Lookups>("/api/lookups");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ classId: "", sectionId: "", status: "" });
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const list = useApi<FeeList>(lookups.data?.currentYear ? `/api/fees${qs({ q: dq, ...f, page, limit: 25 })}` : null);
  const upd = (p: Partial<typeof f>) => {
    setF({ ...f, ...p });
    setPage(1);
  };
  const sum = list.data?.summary;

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
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Total fees" value={sum ? fmtRupees(sum.total) : "—"} icon={<IndianRupee />} />
            <StatCard label="Paid" tone="green" value={sum ? fmtRupees(sum.paid) : "—"} icon={<CircleCheck />} />
            <StatCard label="Pending" tone="amber" value={sum ? fmtRupees(sum.pending) : "—"} icon={<Clock />} hint={sum ? `${sum.studentsPending} student${sum.studentsPending === 1 ? "" : "s"}` : undefined} />
          </div>
          <Card>
            <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
              <div className="relative min-w-[220px] flex-1">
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
              <ClassSectionFilters classes={lookups.data.classes} classId={f.classId} sectionId={f.sectionId} onChange={(v) => upd({ classId: v.classId, sectionId: v.sectionId })} />
              <Select className="w-44" value={f.status} onChange={(e) => upd({ status: e.target.value })} aria-label="Fee status">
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
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.items.map((s) => (
                      <tr key={s._id}>
                        <Td>
                          <Link href={`/school/students/${s._id}`} className="block font-medium text-slate-900 hover:text-brand-600">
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
                        <Td className="text-right font-medium tabular-nums text-slate-900">{fmtRupees(s.pending)}</Td>
                        <Td>
                          <FeeStatusBadge status={s.feeStatus} />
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
