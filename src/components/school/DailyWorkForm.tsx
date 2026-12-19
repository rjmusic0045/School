"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, MessageCircle, MessageSquareText, Plus, Save, Send, Trash2, Users } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, Modal, Select, Textarea, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { AttachmentPicker } from "./AttachmentPicker";
import { apiSend } from "@/lib/api";
import { cn, fmtDate } from "@/lib/format";
import type { Attachment, DailyWork, Lookups } from "@/lib/types";

interface Line {
  uid: number;
  subjectId: string;
  workType: "homework" | "classwork";
  description: string;
  attachments: Attachment[];
}
interface Preview {
  messages: Record<string, string>;
  channels: string[];
  students: number;
  guardians: number;
  consentingGuardians: number;
  smsSegments: number;
}

let uid = 1;
const newLine = (subjectId = ""): Line => ({ uid: uid++, subjectId, workType: "homework", description: "", attachments: [] });

/**
 * `initial` edits that draft; with `duplicate`, it only prefills a new entry dated today.
 * `preset` pre-selects a class/section for a new entry (e.g. from the dashboard), when the user can post there.
 */
export function DailyWorkForm({ lookups, initial, duplicate, preset }: { lookups: Lookups; initial?: DailyWork; duplicate?: boolean; preset?: { classId?: string; sectionId?: string; date?: string } }) {
  const router = useRouter();
  const toast = useToast();
  const editing = duplicate ? undefined : initial;
  const presetClass = !initial && preset?.classId ? lookups.classes.find((c) => c._id === preset.classId) : undefined;
  const presetSection = presetClass?.sections.find((s) => s._id === preset?.sectionId);
  const [date, setDate] = useState(editing?.date ?? (!initial && preset?.date && /^\d{4}-\d{2}-\d{2}$/.test(preset.date) ? preset.date : lookups.today));
  const [classId, setClassId] = useState(initial?.classId ?? presetClass?._id ?? (lookups.classes.length === 1 ? lookups.classes[0]._id : ""));
  const [sectionIds, setSectionIds] = useState<string[]>(initial?.sectionIds ?? (presetSection ? [presetSection._id] : []));
  const [lines, setLines] = useState<Line[]>(
    initial?.subjects.map((s) => ({ uid: uid++, subjectId: s.subjectId, workType: s.workType, description: s.description, attachments: s.attachments })) ?? [newLine()],
  );
  const [attachments, setAttachments] = useState<Attachment[]>(initial?.attachments ?? []);
  const availableChannels = (["sms", "whatsapp"] as const).filter((c) => lookups.channels[c]);
  const [channels, setChannels] = useState<Array<"sms" | "whatsapp">>(
    initial?.channels?.filter((c) => lookups.channels[c]) ?? availableChannels.slice(0, availableChannels.length > 1 ? 2 : 1),
  );
  const [busy, setBusy] = useState<"draft" | "preview" | "publish" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);

  const cls = lookups.classes.find((c) => c._id === classId);

  // Teachers only see subjects they are assigned to for every selected section.
  const allowedSubjects = useMemo(() => {
    const scope = lookups.teacherScope;
    if (!scope) return lookups.subjects;
    const secs = sectionIds.length ? sectionIds : (cls?.sections.map((s) => s._id) ?? []);
    if (!secs.length) return lookups.subjects;
    return lookups.subjects.filter((sub) =>
      secs.every((sec) => scope.some((r) => r.classId === classId && r.sectionId === sec && (r.subjectId === null || r.subjectId === sub._id))),
    );
  }, [lookups, sectionIds, classId, cls]);

  const payload = () => ({
    date,
    classId,
    sectionIds,
    channels,
    attachments,
    subjects: lines
      .filter((l) => l.subjectId || l.description.trim())
      .map((l) => ({ subjectId: l.subjectId, workType: l.workType, description: l.description.trim(), attachments: l.attachments })),
  });

  const validate = (): string | null => {
    if (!date) return "Select a date";
    if (!classId) return "Select a class";
    if (!sectionIds.length) return "Select at least one section";
    const p = payload();
    if (!p.subjects.length) return "Add at least one subject with work";
    if (p.subjects.some((s) => !s.subjectId)) return "Select a subject for every row";
    if (p.subjects.some((s) => s.description.length < 2)) return "Enter the work description for every subject";
    const ids = p.subjects.map((s) => `${s.subjectId}:${s.workType}`);
    if (new Set(ids).size !== ids.length) return "The same subject is added twice. Combine the work into one row.";
    return null;
  };

  const run = async (kind: "draft" | "preview" | "publish") => {
    const v = validate();
    if (v) {
      setError(v);
      return;
    }
    setError(null);
    setBusy(kind);
    try {
      if (kind === "preview") {
        setPreview(await apiSend<Preview>("/api/daily-work/preview", "POST", payload()));
      } else if (editing) {
        await apiSend(`/api/daily-work/${editing._id}`, "PUT", payload());
        if (kind === "publish") await apiSend(`/api/daily-work/${editing._id}/publish`, "POST");
        toast.success(kind === "publish" ? "Published. Parents are being notified." : "Draft saved");
        router.push(`/school/daily-work/${editing._id}`);
      } else {
        const res = await apiSend<{ assignment: { _id: string } }>("/api/daily-work", "POST", { ...payload(), publish: kind === "publish" });
        toast.success(kind === "publish" ? "Published. Parents are being notified." : "Draft saved");
        router.push(`/school/daily-work/${res.assignment._id}`);
      }
    } catch (e) {
      setError((e as Error).message);
      if (kind === "publish") setPreview(null);
    } finally {
      setBusy(null);
    }
  };

  const updateLine = (u: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.uid === u ? { ...l, ...patch } : l)));
  const toggleSection = (id: string) => setSectionIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader title="1. Class & date" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Date" required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Class" required>
              <Select
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSectionIds([]);
                }}
              >
                <option value="">Select class</option>
                {lookups.classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-sm font-medium text-slate-700">
                Sections<span className="ml-0.5 text-rose-500">*</span>
              </p>
              {!cls ? (
                <p className="text-sm text-slate-400">Select a class first</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {cls.sections.map((s) => {
                    const on = sectionIds.includes(s._id);
                    return (
                      <button
                        key={s._id}
                        type="button"
                        onClick={() => toggleSection(s._id)}
                        className={cn(
                          "rounded-xl border px-4 py-2 text-sm font-medium transition",
                          on ? "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                        )}
                      >
                        Section {s.name}
                        <span className="ml-1.5 text-xs font-normal text-slate-400">{s.studentCount ?? 0} students</span>
                      </button>
                    );
                  })}
                  {cls.sections.length > 1 && (
                    <button type="button" className="px-2 text-sm text-brand-600 hover:underline" onClick={() => setSectionIds(sectionIds.length === cls.sections.length ? [] : cls.sections.map((s) => s._id))}>
                      {sectionIds.length === cls.sections.length ? "Clear" : "Select all"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="2. Work for each subject" description="Add one row per subject. Parents receive all rows in a single message." />
          <div className="divide-y divide-slate-100">
            {lines.map((l, i) => (
              <div key={l.uid} className="grid gap-3 p-5 sm:grid-cols-[200px_1fr_auto]">
                <div className="space-y-2">
                  <Select value={l.subjectId} onChange={(e) => updateLine(l.uid, { subjectId: e.target.value })} aria-label={`Subject ${i + 1}`}>
                    <option value="">Select subject</option>
                    {allowedSubjects.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                  <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
                    {(["homework", "classwork"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => updateLine(l.uid, { workType: t })}
                        className={cn("flex-1 rounded-md px-2 py-1 capitalize", l.workType === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Textarea
                    rows={2}
                    value={l.description}
                    onChange={(e) => updateLine(l.uid, { description: e.target.value })}
                    placeholder="e.g. Write letters from అ to అః, 2 times"
                    maxLength={1000}
                    aria-label={`Work description ${i + 1}`}
                  />
                  <AttachmentPicker value={l.attachments} onChange={(a) => updateLine(l.uid, { attachments: a })} max={3} />
                </div>
                <div>
                  <Button type="button" variant="ghost" size="sm" disabled={lines.length === 1} onClick={() => setLines(lines.filter((x) => x.uid !== l.uid))} icon={<Trash2 className="h-4 w-4" />} aria-label="Remove subject" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">
            <Button type="button" variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setLines([...lines, newLine()])}>
              Add subject
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Common attachments" description="Optional: circulars, worksheets or images for the whole class (PDF, image, Word · max 10 MB)" />
          <div className="p-5">
            <AttachmentPicker value={attachments} onChange={setAttachments} />
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="lg:sticky lg:top-24">
          <CardHeader title="3. Notify parents" />
          <div className="space-y-4 p-5">
            {availableChannels.length === 0 ? (
              <Alert tone="amber" icon={<AlertTriangle className="h-4 w-4" />}>
                SMS and WhatsApp are turned off for your school, so no messages will be sent. An admin can enable them in Settings.
              </Alert>
            ) : (
              (["sms", "whatsapp"] as const).map((c) => (
                <div key={c} className={cn("flex items-center justify-between gap-3", !lookups.channels[c] && "opacity-50")}>
                  <div className="flex items-center gap-3">
                    <div className={cn("flex h-9 w-9 items-center justify-center rounded-lg", c === "sms" ? "bg-sky-50 text-sky-600" : "bg-emerald-50 text-emerald-600")}>
                      {c === "sms" ? <MessageSquareText className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-800">{c === "sms" ? "SMS" : "WhatsApp"}</p>
                      <p className="text-xs text-slate-500">{lookups.channels[c] ? "Parents who opted in" : "Not enabled for school"}</p>
                    </div>
                  </div>
                  <Toggle
                    label={c}
                    disabled={!lookups.channels[c]}
                    checked={channels.includes(c)}
                    onChange={(on) => setChannels(on ? [...channels, c] : channels.filter((x) => x !== c))}
                  />
                </div>
              ))
            )}
            {lookups.providers.mode === "mock" && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">Test mode: messages are simulated and not actually delivered.</p>
            )}
            {error && <Alert tone="red">{error}</Alert>}
            <div className="space-y-2 pt-1">
              <Button className="w-full" size="lg" icon={<Eye className="h-4 w-4" />} loading={busy === "preview"} onClick={() => run("preview")}>
                Preview &amp; publish
              </Button>
              <Button className="w-full" variant="secondary" icon={<Save className="h-4 w-4" />} loading={busy === "draft"} onClick={() => run("draft")}>
                Save as draft
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Preview before sending"
        description={`${cls?.name ?? ""} · ${cls?.sections.filter((s) => sectionIds.includes(s._id)).map((s) => `Section ${s.name}`).join(", ")} · ${fmtDate(date)}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreview(null)}>
              Back to edit
            </Button>
            <Button variant="success" icon={<Send className="h-4 w-4" />} loading={busy === "publish"} onClick={() => run("publish")}>
              Publish &amp; Send Notifications
            </Button>
          </>
        }
      >
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <Mini label="Students" value={preview.students} />
              <Mini label="Parents" value={preview.guardians} />
              <Mini label="With consent" value={preview.consentingGuardians} />
            </div>
            {preview.consentingGuardians < preview.guardians && (
              <Alert tone="amber" icon={<Users className="h-4 w-4" />}>
                {preview.guardians - preview.consentingGuardians} parent(s) have not given consent or opted out and will not be messaged.
              </Alert>
            )}
            {preview.channels.length === 0 && <Alert tone="amber">No channel selected — the work will be published without messaging parents.</Alert>}
            {Object.entries(preview.messages).map(([ch, msg]) => (
              <div key={ch}>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
                  {ch === "sms" ? `SMS${preview.smsSegments > 1 ? ` · ${preview.smsSegments} parts` : ""}` : "WhatsApp"}
                </p>
                <div className={cn("whitespace-pre-wrap rounded-2xl p-4 text-sm leading-relaxed", ch === "whatsapp" ? "bg-[#e7ffdb] text-slate-800" : "bg-slate-100 text-slate-800")}>{msg}</div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xl font-semibold tabular-nums text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
