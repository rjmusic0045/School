"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Copy, MessageCircle, MessageSquareText, Pencil, RefreshCw, Send, Trash2, User } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LinkButton,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  Table,
  Tabs,
  Td,
  Th,
} from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { AttachmentChip } from "@/components/school/AttachmentPicker";
import { DeliverySummary } from "@/components/school/DeliverySummary";
import { useSession } from "@/components/layout/Session";
import { useApi } from "@/lib/hooks";
import { apiSend } from "@/lib/api";
import { fmtDate, fmtDateTime } from "@/lib/format";
import type { DailyWork, NotificationRow } from "@/lib/types";

type Filter = "" | "sent" | "failed" | "pending" | "skipped";

export default function DailyWorkDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { me } = useSession();
  const work = useApi<DailyWork>(`/api/daily-work/${id}`);
  const [filter, setFilter] = useState<Filter>("");
  const rows = useApi<NotificationRow[]>(work.data?.status === "published" ? `/api/daily-work/${id}/notifications${filter ? `?status=${filter}` : ""}` : null);
  const [confirm, setConfirm] = useState<"publish" | "delete" | "resend" | null>(null);
  const [busy, setBusy] = useState(false);

  const s = work.data?.notificationSummary ?? {};
  const pending = (s.pending ?? 0) + (s.processing ?? 0);

  // Live-refresh while messages are still being sent. Each refresh waits for the
  // previous one to finish: a fixed interval would cancel slow requests (>3 s)
  // and leave the delivery list stuck on "Loading…".
  useEffect(() => {
    if (!pending) return;
    let stopped = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      await Promise.all([work.reload(), rows.reload()]);
      if (!stopped) t = setTimeout(tick, 3000);
    };
    t = setTimeout(tick, 3000);
    return () => {
      stopped = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const act = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm === "publish") {
        const r = await apiSend<{ queue: { queued: number; skipped: number } }>(`/api/daily-work/${id}/publish`, "POST");
        toast.success(`Published. ${r.queue.queued} message(s) queued.`);
      } else if (confirm === "delete") {
        await apiSend(`/api/daily-work/${id}`, "DELETE");
        toast.success("Draft deleted");
        router.replace("/school/daily-work");
        return;
      } else {
        const r = await apiSend<{ requeued: number }>("/api/notifications/resend", "POST", { assignmentId: id });
        toast.success(`${r.requeued} failed message(s) queued again`);
      }
      setConfirm(null);
      await work.reload();
      await rows.reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (work.error) return <ErrorBanner message={work.error} onRetry={work.reload} />;
  if (!work.data) return <LoadingBlock />;
  const w = work.data;
  const sent = (s.sent ?? 0) + (s.delivered ?? 0) + (s.read ?? 0);

  return (
    <>
      <PageHeader
        back="/school/daily-work"
        title={`${w.className} · Section ${w.sectionNames?.join(", ")}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4" /> {fmtDate(w.date)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <User className="h-4 w-4" /> {w.createdByName}
            </span>
            <StatusBadge status={w.status} />
          </span>
        }
        actions={
          w.status === "draft" && w.canEdit ? (
            <>
              <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm("delete")}>
                Delete
              </Button>
              <LinkButton href={`/school/daily-work/${id}/edit`} variant="secondary" icon={<Pencil className="h-4 w-4" />}>
                Edit
              </LinkButton>
              <Button variant="success" icon={<Send className="h-4 w-4" />} onClick={() => setConfirm("publish")}>
                Publish &amp; Send Notifications
              </Button>
            </>
          ) : (
            <LinkButton href={`/school/daily-work/new?from=${id}`} variant="secondary" icon={<Copy className="h-4 w-4" />}>
              Duplicate as new
            </LinkButton>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Work" />
          <Table>
            <thead>
              <tr>
                <Th className="w-48">Subject</Th>
                <Th>Work description</Th>
              </tr>
            </thead>
            <tbody>
              {w.subjects.map((sub) => (
                <tr key={sub._id ?? sub.subjectId}>
                  <Td className="align-top">
                    <p className="font-medium text-slate-900">{sub.subjectName}</p>
                    <Badge tone={sub.workType === "homework" ? "brand" : "blue"} className="mt-1 capitalize">
                      {sub.workType}
                    </Badge>
                  </Td>
                  <Td className="align-top">
                    <p className="whitespace-pre-wrap">{sub.description}</p>
                    {sub.attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {sub.attachments.map((a) => (
                          <AttachmentChip key={a.key} a={a} />
                        ))}
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {w.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 p-4">
              {w.attachments.map((a) => (
                <AttachmentChip key={a.key} a={a} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Parent notifications" />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              {w.channels.length === 0 && <span className="text-sm text-slate-500">No channel selected</span>}
              {w.channels.map((c) => (
                <Badge key={c} tone={c === "sms" ? "blue" : "green"}>
                  {c === "sms" ? <MessageSquareText className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
                  {c === "sms" ? "SMS" : "WhatsApp"}
                </Badge>
              ))}
            </div>
            {w.status === "draft" ? (
              <Alert tone="brand">Not sent yet. Parents will be notified when this work is published.</Alert>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Num label="Sent" value={sent} tone="text-emerald-600" />
                  <Num label="Failed" value={s.failed ?? 0} tone="text-rose-600" />
                  <Num label="Pending" value={pending} tone="text-amber-600" />
                  <Num label="Not sent" value={s.skipped ?? 0} tone="text-slate-500" />
                </div>
                <DeliverySummary s={s} />
                <p className="text-xs text-slate-500">Published {fmtDateTime(w.publishedAt)}</p>
                {(s.failed ?? 0) > 0 && me?.role === "school_admin" && (
                  <Button variant="secondary" className="w-full" icon={<RefreshCw className="h-4 w-4" />} onClick={() => setConfirm("resend")}>
                    Resend {s.failed} failed
                  </Button>
                )}
              </>
            )}
          </div>
        </Card>
      </div>

      {w.status === "published" && (
        <Card className="mt-6">
          <CardHeader
            title="Delivery status by student"
            description={pending ? "Updating live while messages are being sent…" : undefined}
            actions={
              <Tabs
                value={filter}
                onChange={setFilter}
                tabs={[
                  { id: "", label: "All" },
                  { id: "sent", label: "Sent", count: sent },
                  { id: "failed", label: "Failed", count: s.failed ?? 0 },
                  { id: "pending", label: "Pending", count: s.pending ?? 0 },
                  { id: "skipped", label: "Not sent", count: s.skipped ?? 0 },
                ]}
              />
            }
          />
          {rows.loading && !rows.data ? (
            <LoadingBlock />
          ) : !rows.data?.length ? (
            <EmptyState title="Nothing here" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Student</Th>
                  <Th>Parent</Th>
                  <Th>Mobile</Th>
                  <Th>Channel</Th>
                  <Th>Status</Th>
                  <Th>Details</Th>
                </tr>
              </thead>
              <tbody>
                {rows.data.map((r) => (
                  <tr key={r._id}>
                    <Td>
                      <p className="font-medium text-slate-900">{r.studentName}</p>
                      <p className="text-xs text-slate-500">Section {r.sectionName}</p>
                    </Td>
                    <Td>{r.guardianName ?? "—"}</Td>
                    <Td className="font-mono text-xs">{r.recipient || "—"}</Td>
                    <Td>{r.channel === "sms" ? "SMS" : "WhatsApp"}</Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td className="max-w-xs text-xs text-slate-500">
                      {r.failureReason || r.skipReason || (r.deliveredAt ? `Delivered ${fmtDateTime(r.deliveredAt)}` : r.sentAt ? `Sent ${fmtDateTime(r.sentAt)}` : "")}
                      {r.attempts > 1 && <span className="ml-1">({r.attempts} attempts)</span>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={confirm === "publish"}
        title="Publish & send notifications?"
        message="All parents of the selected sections who have given consent will receive this work by SMS / WhatsApp. Published work cannot be edited."
        confirmLabel="Publish & send"
        loading={busy}
        onConfirm={act}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog open={confirm === "delete"} title="Delete draft?" message="This draft will be permanently deleted." confirmLabel="Delete" danger loading={busy} onConfirm={act} onClose={() => setConfirm(null)} />
      <ConfirmDialog
        open={confirm === "resend"}
        title="Resend failed messages?"
        message="Only messages that failed will be sent again. Parents who already received this work will not get a duplicate."
        confirmLabel="Resend"
        loading={busy}
        onConfirm={act}
        onClose={() => setConfirm(null)}
      />
    </>
  );
}

function Num({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className={`text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
