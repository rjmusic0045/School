"use client";

import { useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, GraduationCap, Plus, Search } from "lucide-react";
import { Card, EmptyState, ErrorBanner, Input, LinkButton, LoadingBlock, PageHeader, Pagination, Select, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ClassSectionFilters } from "@/components/school/ClassSectionFilters";
import { useSession } from "@/components/layout/Session";
import { useApi, useDebounced, type Paged } from "@/lib/hooks";
import { qs } from "@/lib/api";
import { studentEditableClasses, type Lookups } from "@/lib/types";

interface StudentRow {
  _id: string;
  name: string;
  admissionNo: string;
  rollNo?: string;
  className?: string;
  sectionName?: string;
  status: string;
  guardianCount: number;
  primaryGuardian: { name: string; relation: string; phone: string; consentStatus: string } | null;
}

export default function StudentsPage() {
  const { me } = useSession();
  const lookups = useApi<Lookups>("/api/lookups");
  const canAdd = Boolean(lookups.data && studentEditableClasses(lookups.data, me).length);
  const [q, setQ] = useState("");
  const [f, setF] = useState({ classId: "", sectionId: "", status: "", consent: "" });
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const list = useApi<Paged<StudentRow>>(lookups.data?.currentYear ? `/api/students${qs({ q: dq, ...f, page, limit: 25 })}` : null);
  const upd = (p: Partial<typeof f>) => {
    setF({ ...f, ...p });
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Students"
        description={lookups.data?.currentYear ? `Academic year ${lookups.data.currentYear.name}` : undefined}
        actions={
          canAdd && (
            <>
              <LinkButton href="/school/students/import" variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />}>
                Import from Excel
              </LinkButton>
              <LinkButton href="/school/students/new" icon={<Plus className="h-4 w-4" />}>
                Add student
              </LinkButton>
            </>
          )
        }
      />
      {lookups.data && !lookups.data.currentYear ? (
        <Card>
          <EmptyState title="Set up the academic year first" description="Students are registered for the current academic year." action={<LinkButton href="/school/academics">Go to setup</LinkButton>} />
        </Card>
      ) : (
        <Card>
          <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 sm:flex sm:flex-wrap">
            <div className="relative col-span-2 flex-1 sm:min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Search name, admission no. or parent mobile"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {lookups.data && <ClassSectionFilters classes={lookups.data.classes} classId={f.classId} sectionId={f.sectionId} onChange={(v) => upd({ classId: v.classId, sectionId: v.sectionId })} className="w-full sm:w-40" />}
            <Select className="w-full sm:w-40" value={f.consent} onChange={(e) => upd({ consent: e.target.value })} aria-label="Consent">
              <option value="">Any consent</option>
              <option value="granted">Consent given</option>
              <option value="pending">Consent pending</option>
              <option value="withdrawn">Opted out</option>
            </Select>
            <Select className="w-full sm:w-36" value={f.status} onChange={(e) => upd({ status: e.target.value })} aria-label="Status">
              <option value="">Active</option>
              <option value="inactive">Inactive</option>
              <option value="transferred">Transferred</option>
              <option value="alumni">Alumni</option>
            </Select>
          </div>
          {list.error && (
            <div className="p-4">
              <ErrorBanner message={list.error} onRetry={list.reload} />
            </div>
          )}
          {(list.loading && !list.data) || !lookups.data ? (
            <LoadingBlock />
          ) : !list.data?.items.length ? (
            <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="No students found" description={dq || f.classId ? "Try changing the filters." : "Add students one by one or import from Excel."} />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Student</Th>
                    <Th>Adm. No</Th>
                    <Th>Class</Th>
                    <Th>Parent / Guardian</Th>
                    <Th>Mobile</Th>
                    <Th>Messages</Th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((s) => (
                    <tr key={s._id} className="hover:bg-slate-50/70">
                      <Td>
                        <Link href={`/school/students/${s._id}`} className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                            {s.name
                              .split(" ")
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join("")}
                          </span>
                          <span>
                            <span className="block font-medium text-slate-900 hover:text-brand-600">{s.name}</span>
                            {s.rollNo && <span className="text-xs text-slate-500">Roll {s.rollNo}</span>}
                          </span>
                        </Link>
                      </Td>
                      <Td className="font-mono text-xs">{s.admissionNo}</Td>
                      <Td className="whitespace-nowrap">
                        {s.className} - {s.sectionName}
                      </Td>
                      <Td>
                        {s.primaryGuardian?.name ?? "—"}
                        {s.guardianCount > 1 && <span className="ml-1 text-xs text-slate-400">+{s.guardianCount - 1}</span>}
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-xs">{s.primaryGuardian?.phone}</Td>
                      <Td>{s.primaryGuardian && <StatusBadge status={s.primaryGuardian.consentStatus} label={s.primaryGuardian.consentStatus === "pending" ? "Consent pending" : undefined} />}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />
            </>
          )}
        </Card>
      )}
    </>
  );
}
