"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, MessageSquareText, Pencil, Phone, Plus, ShieldCheck, Star, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Table,
  Td,
  Textarea,
  Th,
} from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { emptyGuardian, GuardianFields, guardianPayload, type GuardianDraft } from "@/components/school/GuardianFields";
import { StudentFees } from "@/components/school/StudentFees";
import { useSession } from "@/components/layout/Session";
import { useApi } from "@/lib/hooks";
import { apiSend } from "@/lib/api";
import { fmtDate, fmtDateTime } from "@/lib/format";
import type { Lookups } from "@/lib/types";

interface Pref {
  consentStatus: "pending" | "granted" | "withdrawn";
  consentSource?: string;
  consentAt?: string;
  withdrawnAt?: string;
  channels: { sms: boolean; whatsapp: boolean };
  includeAlternatePhone?: boolean;
}
interface Guardian {
  _id: string;
  name: string;
  relation: GuardianDraft["relation"];
  phone: string;
  alternatePhone?: string;
  email?: string;
  isPrimary: boolean;
  preference: Pref | null;
}
interface StudentDetail {
  _id: string;
  name: string;
  admissionNo: string;
  rollNo?: string;
  classId: string;
  sectionId: string;
  className?: string;
  sectionName?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  status: string;
  activities: string[];
  guardians: Guardian[];
  recentNotifications: Array<{ _id: string; workDate: string; channel: string; recipient: string; status: string; skipReason?: string; failureReason?: string; createdAt: string }>;
}

const toDraft = (g: Guardian): GuardianDraft => ({
  name: g.name,
  relation: g.relation,
  phone: g.phone.replace(/^\+91/, ""),
  alternatePhone: g.alternatePhone?.replace(/^\+91/, "") ?? "",
  email: g.email ?? "",
  consent: g.preference?.consentStatus === "granted",
  sms: g.preference?.channels.sms ?? true,
  whatsapp: g.preference?.channels.whatsapp ?? true,
});

export default function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { me } = useSession();
  const isAdmin = me?.role === "school_admin";
  const st = useApi<StudentDetail>(`/api/students/${id}`);
  const lookups = useApi<Lookups>(isAdmin ? "/api/lookups" : null);

  const [editStudent, setEditStudent] = useState(false);
  const [guardianModal, setGuardianModal] = useState<{ id: string | null; draft: GuardianDraft } | null>(null);
  const [consentModal, setConsentModal] = useState<{ g: Guardian; pref: Pref & { consentSource: string } } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "student" } | { kind: "guardian"; g: Guardian } | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  const wrap = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      await st.reload();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (st.error) return <ErrorBanner message={st.error} onRetry={st.reload} />;
  if (!st.data) return <LoadingBlock />;
  const s = st.data;
  const cls = lookups.data?.classes.find((c) => c._id === (form.classId ?? s.classId));

  const openEdit = () => {
    setForm({
      name: s.name,
      admissionNo: s.admissionNo,
      rollNo: s.rollNo ?? "",
      classId: s.classId,
      sectionId: s.sectionId,
      dateOfBirth: s.dateOfBirth?.slice(0, 10) ?? "",
      gender: s.gender ?? "",
      address: s.address ?? "",
      status: s.status,
    });
    setEditStudent(true);
  };

  return (
    <>
      <PageHeader
        back="/school/students"
        title={s.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {s.className} - Section {s.sectionName} · Adm. No {s.admissionNo} <StatusBadge status={s.status} />
          </span>
        }
        actions={
          isAdmin && (
            <>
              <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm({ kind: "student" })}>
                Delete
              </Button>
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={openEdit}>
                Edit student
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Student" />
          <dl className="grid grid-cols-2 gap-4 p-5 text-sm">
            <Item label="Roll no" value={s.rollNo} />
            <Item label="Admission no" value={s.admissionNo} />
            <Item label="Date of birth" value={fmtDate(s.dateOfBirth)} />
            <Item label="Gender" value={s.gender} />
            <Item label="Address" value={s.address} wide />
            <Item label="Extra activities" value={s.activities.join(", ")} wide />
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Parents / guardians"
            description="Messages are sent only to parents who have given consent"
            actions={
              isAdmin &&
              s.guardians.length < 4 && (
                <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setGuardianModal({ id: null, draft: emptyGuardian("mother") })}>
                  Add
                </Button>
              )
            }
          />
          <ul className="divide-y divide-slate-100">
            {s.guardians.map((g) => (
              <li key={g._id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium text-slate-900">
                    {g.name}
                    <span className="text-xs font-normal capitalize text-slate-500">({g.relation})</span>
                    {g.isPrimary && (
                      <Badge tone="brand">
                        <Star className="h-3 w-3" /> Primary
                      </Badge>
                    )}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <Phone className="h-3.5 w-3.5" /> {g.phone}
                    </span>
                    {g.alternatePhone && <span className="font-mono text-xs text-slate-500">Alt: {g.alternatePhone}</span>}
                    {g.email && <span className="text-xs text-slate-500">{g.email}</span>}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge status={g.preference?.consentStatus ?? "pending"} label={!g.preference || g.preference.consentStatus === "pending" ? "Consent pending" : undefined} />
                    {g.preference?.consentStatus === "granted" && (
                      <>
                        <Badge tone={g.preference.channels.sms ? "blue" : "slate"}>
                          <MessageSquareText className="h-3 w-3" /> SMS {g.preference.channels.sms ? "on" : "off"}
                        </Badge>
                        <Badge tone={g.preference.channels.whatsapp ? "green" : "slate"}>
                          <MessageCircle className="h-3 w-3" /> WhatsApp {g.preference.channels.whatsapp ? "on" : "off"}
                        </Badge>
                        {g.preference.consentAt && <span className="text-xs text-slate-400">since {fmtDate(g.preference.consentAt)}</span>}
                      </>
                    )}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<ShieldCheck className="h-4 w-4" />}
                      onClick={() =>
                        setConsentModal({
                          g,
                          pref: {
                            consentStatus: g.preference?.consentStatus ?? "pending",
                            consentSource: g.preference?.consentSource ?? "written",
                            channels: g.preference?.channels ?? { sms: true, whatsapp: true },
                            includeAlternatePhone: g.preference?.includeAlternatePhone ?? false,
                          },
                        })
                      }
                    >
                      Consent
                    </Button>
                    <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setGuardianModal({ id: g._id, draft: toDraft(g) })} aria-label="Edit guardian" />
                    {s.guardians.length > 1 && <Button size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm({ kind: "guardian", g })} aria-label="Remove guardian" />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {isAdmin && (
        <div className="mt-6">
          <StudentFees studentId={id} onChanged={st.reload} />
        </div>
      )}

      <Card className="mt-6">
        <CardHeader title="Recent messages" />
        {s.recentNotifications.length === 0 ? (
          <EmptyState title="No messages yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Work date</Th>
                <Th>Channel</Th>
                <Th>Mobile</Th>
                <Th>Status</Th>
                <Th>Details</Th>
                <Th>Queued</Th>
              </tr>
            </thead>
            <tbody>
              {s.recentNotifications.map((n) => (
                <tr key={n._id}>
                  <Td>{fmtDate(n.workDate)}</Td>
                  <Td>{n.channel === "sms" ? "SMS" : "WhatsApp"}</Td>
                  <Td className="font-mono text-xs">{n.recipient}</Td>
                  <Td>
                    <StatusBadge status={n.status} />
                  </Td>
                  <Td className="text-xs text-slate-500">{n.failureReason || n.skipReason}</Td>
                  <Td className="text-xs text-slate-500">{fmtDateTime(n.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {/* Edit student */}
      <Modal
        open={editStudent}
        onClose={() => setEditStudent(false)}
        title="Edit student"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditStudent(false)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                const ok = await wrap(
                  () =>
                    apiSend(`/api/students/${id}`, "PATCH", {
                      ...form,
                      rollNo: form.rollNo || undefined,
                      dateOfBirth: form.dateOfBirth || undefined,
                      gender: form.gender || undefined,
                    }),
                  "Student updated",
                );
                if (ok) setEditStudent(false);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2">
            <Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Admission no">
            <Input value={form.admissionNo ?? ""} onChange={(e) => setForm({ ...form, admissionNo: e.target.value })} />
          </Field>
          <Field label="Roll no">
            <Input value={form.rollNo ?? ""} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} />
          </Field>
          <Field label="Class">
            <Select value={form.classId ?? ""} onChange={(e) => setForm({ ...form, classId: e.target.value, sectionId: "" })}>
              {lookups.data?.classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Section">
            <Select value={form.sectionId ?? ""} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
              <option value="">Select</option>
              {cls?.sections.map((x) => (
                <option key={x._id} value={x._id}>
                  Section {x.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={form.dateOfBirth ?? ""} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
          </Field>
          <Field label="Gender">
            <Select value={form.gender ?? ""} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="">—</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Status" hint="Only active students receive messages">
            <Select value={form.status ?? "active"} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="transferred">Transferred</option>
              <option value="alumni">Alumni</option>
            </Select>
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <Textarea rows={2} value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* Add / edit guardian */}
      <Modal
        open={Boolean(guardianModal)}
        onClose={() => setGuardianModal(null)}
        title={guardianModal?.id ? "Edit parent / guardian" : "Add parent / guardian"}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGuardianModal(null)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                if (!guardianModal) return;
                const { id: gid, draft } = guardianModal;
                const payload = guardianPayload(draft);
                const ok = await wrap(
                  () =>
                    gid
                      ? apiSend(`/api/guardians/${gid}`, "PATCH", { ...payload, preference: undefined, isPrimary: undefined })
                      : apiSend(`/api/students/${id}/guardians`, "POST", payload),
                  gid ? "Guardian updated" : "Guardian added",
                );
                if (ok) setGuardianModal(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {guardianModal && <GuardianFields value={guardianModal.draft} showConsent={!guardianModal.id} onChange={(d) => setGuardianModal({ ...guardianModal, draft: d })} />}
      </Modal>

      {/* Consent / preferences */}
      <Modal
        open={Boolean(consentModal)}
        onClose={() => setConsentModal(null)}
        title="Message consent & preferences"
        description={consentModal?.g.name}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConsentModal(null)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                if (!consentModal) return;
                const ok = await wrap(() => apiSend(`/api/guardians/${consentModal.g._id}/preference`, "PUT", consentModal.pref), "Preferences saved");
                if (ok) setConsentModal(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {consentModal && (
          <div className="space-y-4">
            <Field label="Consent status">
              <Select value={consentModal.pref.consentStatus} onChange={(e) => setConsentModal({ ...consentModal, pref: { ...consentModal.pref, consentStatus: e.target.value as Pref["consentStatus"] } })}>
                <option value="granted">Consent given — send messages</option>
                <option value="pending">Consent pending — do not send</option>
                <option value="withdrawn">Opted out — do not send</option>
              </Select>
            </Field>
            {consentModal.pref.consentStatus === "granted" && (
              <>
                <Field label="How was consent given?">
                  <Select value={consentModal.pref.consentSource} onChange={(e) => setConsentModal({ ...consentModal, pref: { ...consentModal.pref, consentSource: e.target.value } })}>
                    <option value="admission_form">Admission form</option>
                    <option value="written">Written letter / form</option>
                    <option value="verbal">Verbal (recorded by staff)</option>
                    <option value="sms_reply">SMS reply</option>
                    <option value="whatsapp_optin">WhatsApp opt-in</option>
                  </Select>
                </Field>
                <div className="space-y-3">
                  <Checkbox label="Send by SMS" checked={consentModal.pref.channels.sms} onChange={(v) => setConsentModal({ ...consentModal, pref: { ...consentModal.pref, channels: { ...consentModal.pref.channels, sms: v } } })} />
                  <Checkbox label="Send by WhatsApp" checked={consentModal.pref.channels.whatsapp} onChange={(v) => setConsentModal({ ...consentModal, pref: { ...consentModal.pref, channels: { ...consentModal.pref.channels, whatsapp: v } } })} />
                  <Checkbox
                    label="Also send to alternate mobile"
                    disabled={!consentModal.g.alternatePhone}
                    checked={Boolean(consentModal.pref.includeAlternatePhone)}
                    onChange={(v) => setConsentModal({ ...consentModal, pref: { ...consentModal.pref, includeAlternatePhone: v } })}
                  />
                </div>
              </>
            )}
            <p className="text-xs text-slate-500">Every change is recorded in the activity log with your name and time.</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirm?.kind === "student"}
        title="Delete student?"
        message={`${s.name} and their parent contacts will be removed. Message history is kept for records.`}
        confirmLabel="Delete"
        danger
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await apiSend(`/api/students/${id}`, "DELETE");
            toast.success("Student deleted");
            router.replace("/school/students");
          } catch (e) {
            toast.error((e as Error).message);
            setBusy(false);
          }
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === "guardian"}
        title="Remove guardian?"
        message={confirm?.kind === "guardian" ? `${confirm.g.name} will no longer receive messages for ${s.name}.` : ""}
        confirmLabel="Remove"
        danger
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (confirm?.kind !== "guardian") return;
          const ok = await wrap(() => apiSend(`/api/guardians/${confirm.g._id}`, "DELETE"), "Guardian removed");
          if (ok) setConfirm(null);
        }}
      />
    </>
  );
}

function Item({ label, value, wide }: { label: string; value?: string | null; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 capitalize text-slate-800">{value || "—"}</dd>
    </div>
  );
}
