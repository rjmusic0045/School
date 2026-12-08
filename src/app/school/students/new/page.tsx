"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, LoadingBlock, PageHeader, Select, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { emptyGuardian, GuardianFields, guardianPayload, type GuardianDraft } from "@/components/school/GuardianFields";
import { emptyFees, FeeFields, feePayload } from "@/components/school/FeeFields";
import { useApi } from "@/lib/hooks";
import { apiSend } from "@/lib/api";
import { studentEditableClasses, type Lookups } from "@/lib/types";
import { useSession } from "@/components/layout/Session";

export default function NewStudentPage() {
  const router = useRouter();
  const toast = useToast();
  const lookups = useApi<Lookups>("/api/lookups");
  const [s, setS] = useState({ name: "", admissionNo: "", rollNo: "", classId: "", sectionId: "", dateOfBirth: "", gender: "", address: "" });
  const [guardians, setGuardians] = useState<GuardianDraft[]>([emptyGuardian()]);
  const [fees, setFees] = useState(emptyFees);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { me } = useSession();
  const isAdmin = me?.role === "school_admin";
  const classes = lookups.data ? studentEditableClasses(lookups.data, me) : [];
  const cls = classes.find((c) => c._id === s.classId);

  const submit = async (e: React.FormEvent, addAnother = false) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await apiSend<{ _id: string }>("/api/students", "POST", {
        ...s,
        rollNo: s.rollNo || undefined,
        address: s.address || undefined,
        guardians: guardians.map((g, i) => guardianPayload(g, i === 0)),
        fees: feePayload(fees),
      });
      toast.success(`${s.name} added`);
      if (addAnother) {
        setS({ ...s, name: "", admissionNo: "", rollNo: "", dateOfBirth: "", gender: "", address: "" });
        setGuardians([emptyGuardian()]);
        setFees({ ...fees, activities: [], discount: "" }); // school fees are usually the same for the next student
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        router.push(`/school/students/${created._id}`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!lookups.data) return <LoadingBlock />;

  return (
    <>
      <PageHeader title="Add student" description={`Academic year ${lookups.data.currentYear?.name ?? "—"}`} back="/school/students" />
      <form onSubmit={(e) => submit(e)} className="mx-auto max-w-3xl space-y-6">
        {error && <Alert tone="red">{error}</Alert>}
        <Card>
          <CardHeader title="Student details" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Student name" required className="sm:col-span-2">
              <Input required value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} autoFocus />
            </Field>
            <Field label="Admission number" required>
              <Input required value={s.admissionNo} onChange={(e) => setS({ ...s, admissionNo: e.target.value })} />
            </Field>
            <Field label="Roll number">
              <Input value={s.rollNo} onChange={(e) => setS({ ...s, rollNo: e.target.value })} />
            </Field>
            <Field label="Class" required>
              <Select required value={s.classId} onChange={(e) => setS({ ...s, classId: e.target.value, sectionId: "" })}>
                <option value="">Select class</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Section" required>
              <Select required value={s.sectionId} disabled={!cls} onChange={(e) => setS({ ...s, sectionId: e.target.value })}>
                <option value="">Select section</option>
                {cls?.sections.map((x) => (
                  <option key={x._id} value={x._id}>
                    Section {x.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date of birth">
              <Input type="date" value={s.dateOfBirth} onChange={(e) => setS({ ...s, dateOfBirth: e.target.value })} max={lookups.data.today} />
            </Field>
            <Field label="Gender">
              <Select value={s.gender} onChange={(e) => setS({ ...s, gender: e.target.value })}>
                <option value="">—</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Textarea rows={2} value={s.address} onChange={(e) => setS({ ...s, address: e.target.value })} />
            </Field>
          </div>
        </Card>

        {guardians.map((g, i) => (
          <Card key={i}>
            <CardHeader
              title={i === 0 ? "Primary parent / guardian" : `Parent / guardian ${i + 1}`}
              actions={
                i > 0 && (
                  <Button type="button" variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setGuardians(guardians.filter((_, j) => j !== i))}>
                    Remove
                  </Button>
                )
              }
            />
            <div className="p-5">
              <GuardianFields value={g} onChange={(v) => setGuardians(guardians.map((x, j) => (j === i ? v : x)))} />
            </div>
          </Card>
        ))}
        {guardians.length < 4 && (
          <Button type="button" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setGuardians([...guardians, emptyGuardian(guardians.length === 1 ? "mother" : "guardian")])}>
            Add another parent / guardian
          </Button>
        )}

        <Card>
          <CardHeader title={isAdmin ? "Fees & extra activities" : "Extra activities"} description={isAdmin ? "Optional. You can change this later" : "Optional. The school admin sets the fee for each activity"} />
          <div className="p-5">
            <FeeFields value={fees} onChange={setFees} showAmounts={isAdmin} />
          </div>
        </Card>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-6">
          <Button type="button" variant="secondary" loading={busy} onClick={(e) => {
              const form = e.currentTarget.form;
              if (form && !form.reportValidity()) return;
              void submit(e as unknown as React.FormEvent, true);
            }}>
            Save &amp; add another
          </Button>
          <Button type="submit" loading={busy}>
            Save student
          </Button>
        </div>
      </form>
    </>
  );
}
