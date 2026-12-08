"use client";

import { useState } from "react";
import { History } from "lucide-react";
import { Card, EmptyState, LoadingBlock, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { useApi, type Paged } from "@/lib/hooks";
import { qs } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";

interface Log {
  _id: string;
  createdAt: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
}

const LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "assignment.create": "Created daily work",
  "assignment.update": "Edited daily work",
  "assignment.delete": "Deleted draft",
  "assignment.publish": "Published & notified parents",
  "student.create": "Added student",
  "student.update": "Edited student",
  "student.delete": "Deleted student",
  "student.bulk_import": "Imported students",
  "fee.update": "Updated student fees",
  "fee.payment": "Recorded fee payment",
  "fee.payment_cancel": "Cancelled fee payment",
  "guardian.create": "Added guardian",
  "guardian.update": "Edited guardian",
  "guardian.delete": "Removed guardian",
  "consent.granted": "Recorded parent consent",
  "consent.withdrawn": "Recorded parent opt-out",
  "consent.pending": "Set consent to pending",
  "notification.resend": "Resent failed messages",
  "notification.export": "Exported message history",
  "teacher.create": "Added teacher",
  "teacher.update": "Edited teacher",
  "teacher.reset_password": "Reset teacher password",
  "teacher.assign": "Assigned teacher",
  "school.update": "Updated school settings",
};

function summarize(m?: Record<string, unknown>): string {
  if (!m) return "";
  return Object.entries(m)
    .filter(([, v]) => v !== undefined && v !== null && typeof v !== "object")
    .map(([k, v]) => `${k}: ${v}`)
    .concat(
      Object.entries(m)
        .filter(([, v]) => Array.isArray(v))
        .map(([k, v]) => `${k}: ${(v as unknown[]).join(", ")}`),
    )
    .join(" · ");
}

export default function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const list = useApi<Paged<Log>>(`/api/audit-logs${qs({ page, limit: 30, action })}`);

  return (
    <>
      <PageHeader title="Activity log" description="Important actions taken by staff in your school" />
      <Card>
        <div className="border-b border-slate-100 p-4">
          <Select
            className="w-56"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            aria-label="Action type"
          >
            <option value="">All activity</option>
            <option value="assignment">Daily work</option>
            <option value="student">Students</option>
            <option value="fee">Fees</option>
            <option value="guardian">Guardians</option>
            <option value="consent">Consent</option>
            <option value="notification">Messages</option>
            <option value="teacher">Teachers</option>
            <option value="auth">Sign-ins</option>
          </Select>
        </div>
        {!list.data ? (
          <LoadingBlock />
        ) : !list.data.items.length ? (
          <EmptyState icon={<History className="h-6 w-6" />} title="No activity yet" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Who</Th>
                  <Th>Action</Th>
                  <Th>Details</Th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((l) => (
                  <tr key={l._id}>
                    <Td className="whitespace-nowrap text-xs">{fmtDateTime(l.createdAt)}</Td>
                    <Td>
                      <p className="text-sm">{l.actorName ?? "System"}</p>
                      <p className="text-xs capitalize text-slate-400">{l.actorRole?.replace("_", " ")}</p>
                    </Td>
                    <Td className="font-medium text-slate-800">{LABELS[l.action] ?? l.action}</Td>
                    <Td className="max-w-md truncate text-xs text-slate-500" title={summarize(l.metadata)}>
                      {summarize(l.metadata)}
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
  );
}
