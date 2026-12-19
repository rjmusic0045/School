"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BookOpenCheck, CheckCircle2, ClipboardList, Clock, FilePen, GraduationCap, IndianRupee, Layers, Plus, Send, Users, XCircle } from "lucide-react";
import { Alert, Card, CardHeader, CountUp, EmptyState, ErrorBanner, Input, LinkButton, LoadingBlock, ProgressBar, StatCard } from "@/components/ui";
import { ClassSectionFilters } from "@/components/school/ClassSectionFilters";
import { DeliveryTrend } from "@/components/school/DeliveryTrend";
import { SetupChecklist, type SetupStep } from "@/components/school/SetupChecklist";
import { useSession } from "@/components/layout/Session";
import { useApi, useLocalFlag } from "@/lib/hooks";
import { qs } from "@/lib/api";
import { cn, fmtDate, fmtRupees, fmtWeekday } from "@/lib/format";
import type { Lookups } from "@/lib/types";

interface Dashboard {
  date: string;
  totals: { students: number; classes: number; sections: number; teachers: number; classTeachersAssigned: number };
  missingSections: Array<{ sectionId: string; className: string; sectionName: string; classTeacherName: string | null }>;
  today: {
    publishedAssignments: number;
    notificationsSent: number;
    notificationsDelivered: number;
    notificationsFailed: number;
    notificationsPending: number;
    notificationsSkipped: number;
  };
  drafts: number;
  recentWork: Array<{ _id: string; date: string; className: string; sectionNames: string[]; subjects: string[]; createdByName?: string }>;
  trend: Array<{ date: string; sent: number; failed: number; pending: number }>;
}

export default function SchoolDashboard() {
  const { me } = useSession();
  const lookups = useApi<Lookups>("/api/lookups");
  const [f, setF] = useState({ date: "", classId: "", sectionId: "", subjectId: "" });
  const dash = useApi<Dashboard>(`/api/dashboard${qs(f)}`);
  const d = dash.data;
  const isAdmin = me?.role === "school_admin";
  const notifQs = (status: string) => `/school/notifications${qs({ status, from: d?.date, to: d?.date })}`;

  const [checklistHidden, setChecklistHidden] = useLocalFlag("setup-checklist-hidden");
  const l = lookups.data;
  const setupSteps: SetupStep[] =
    l && d
      ? [
          { label: "Set the academic year", description: "Add the current year, e.g. 2026-2027.", href: "/school/academics", done: !!l.currentYear },
          { label: "Add classes & subjects", description: "Use Quick setup for Nursery to 10th.", href: "/school/academics", done: l.classes.length > 0 && l.subjects.length > 0 },
          { label: "Add your teachers", description: "Each teacher gets their own sign-in.", href: "/school/teachers", done: d.totals.teachers > 0 },
          {
            label: "Assign class teachers",
            description: `One per section${d.totals.sections ? ` (${d.totals.classTeachersAssigned}/${d.totals.sections} done)` : ""}.`,
            href: "/school/academics?tab=class-teachers",
            done: d.totals.sections > 0 && d.totals.classTeachersAssigned >= d.totals.sections,
          },
          { label: "Class teachers add students", description: "Or import the whole school from Excel.", href: "/school/students", done: d.totals.students > 0 },
          { label: "Turn on parent messaging", description: "Enable SMS or WhatsApp in Settings.", href: "/school/settings", done: l.channels.sms || l.channels.whatsapp },
          { label: "Publish your first work", description: "Parents get it on their phone instantly.", href: "/school/daily-work/new", done: d.recentWork.length > 0 },
        ]
      : [];
  const showChecklist = isAdmin && !checklistHidden && setupSteps.some((s) => !s.done);
  const attempted = d ? d.today.notificationsSent + d.today.notificationsFailed : 0;
  const deliveryRate = d && attempted ? Math.round((d.today.notificationsSent / attempted) * 100) : null;

  const covered = d ? Math.max(d.totals.sections - d.missingSections.length, 0) : 0;
  const coverPct = d && d.totals.sections ? Math.round((covered / d.totals.sections) * 100) : 0;

  return (
    <>
      <WelcomeBanner
        name={me?.name?.split(" ")[0] ?? ""}
        dateLabel={d ? `${fmtWeekday(d.date)}, ${fmtDate(d.date)}` : ""}
        schoolName={me?.school?.name ?? ""}
        covered={covered}
        sections={d?.totals.sections ?? 0}
        pct={coverPct}
        sent={d?.today.notificationsSent ?? 0}
        rate={deliveryRate}
        loaded={!!d}
      />

      {showChecklist && <SetupChecklist steps={setupSteps} onDismiss={() => setChecklistHidden(true)} />}
      {!showChecklist && lookups.data && !lookups.data.currentYear && isAdmin && (
        <div className="mb-6">
          <Alert tone="amber" icon={<AlertTriangle className="h-5 w-5" />} title="Finish setting up your school">
            Add the current academic year, classes and subjects in <Link className="font-medium underline" href="/school/academics">Classes &amp; Subjects</Link>, then add teachers and students.
          </Alert>
        </div>
      )}
      {!showChecklist && lookups.data && !lookups.data.channels.sms && !lookups.data.channels.whatsapp && isAdmin && (
        <div className="mb-6">
          <Alert tone="amber" icon={<AlertTriangle className="h-5 w-5" />} title="Parent messaging is turned off">
            Enable SMS or WhatsApp in <Link className="font-medium underline" href="/school/settings">Settings</Link> so published work reaches parents.
          </Alert>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Input type="date" className="w-44" value={f.date || d?.date || ""} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label="Date" />
        {lookups.data && (
          <ClassSectionFilters
            classes={lookups.data.classes}
            subjects={lookups.data.subjects}
            classId={f.classId}
            sectionId={f.sectionId}
            subjectId={f.subjectId}
            onChange={(v) => setF({ ...f, classId: v.classId, sectionId: v.sectionId, subjectId: v.subjectId ?? "" })}
          />
        )}
        {(f.date || f.classId || f.subjectId) && (
          <button className="text-sm text-brand-600 hover:underline" onClick={() => setF({ date: "", classId: "", sectionId: "", subjectId: "" })}>
            Clear filters
          </button>
        )}
      </div>

      {dash.error && <ErrorBanner message={dash.error} onRetry={dash.reload} />}
      {!d ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Students" value={d.totals.students} icon={<GraduationCap className="h-5 w-5" />} href="/school/students" />
            <StatCard label="Classes" value={d.totals.classes} icon={<ClipboardList className="h-5 w-5" />} tone="sky" href={isAdmin ? "/school/academics" : undefined} />
            <StatCard label="Sections" value={d.totals.sections} icon={<Layers className="h-5 w-5" />} tone="slate" />
            <StatCard label="Teachers" value={d.totals.teachers} icon={<Users className="h-5 w-5" />} tone="amber" href={isAdmin ? "/school/teachers" : undefined} />
          </div>

          <h2 className="mb-3 mt-9 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-brand-500 to-violet-500" />{f.date ? fmtDate(d.date) : "Today"}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Published work" value={d.today.publishedAssignments} icon={<BookOpenCheck className="h-5 w-5" />} href={`/school/daily-work${qs({ date: d.date })}`} hint={d.drafts ? `${d.drafts} draft(s) waiting` : undefined} />
            <StatCard label="Notifications sent" value={d.today.notificationsSent} icon={<CheckCircle2 className="h-5 w-5" />} tone="green" hint={`${d.today.notificationsDelivered} delivered${deliveryRate !== null ? ` · ${deliveryRate}% success` : ""}`} href={isAdmin ? notifQs("sent_any") : undefined} />
            <StatCard label="Failed" value={d.today.notificationsFailed} icon={<XCircle className="h-5 w-5" />} tone="red" href={isAdmin ? notifQs("failed") : undefined} />
            <StatCard label="Pending" value={d.today.notificationsPending} icon={<Clock className="h-5 w-5" />} tone="amber" hint={d.today.notificationsSkipped ? `${d.today.notificationsSkipped} not sent (no consent etc.)` : undefined} />
          </div>

          {isAdmin && <FeeSnapshot />}

          {d.totals.sections > 0 && <MissingWork d={d} isAdmin={isAdmin} />}

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader title="Parent notifications" description="Last 7 days, by delivery status" />
              <div className="p-5">
                <DeliveryTrend days={d.trend} />
              </div>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title="Recently published" actions={<LinkButton href="/school/daily-work" variant="ghost" size="sm">View all</LinkButton>} />
              {d.recentWork.length === 0 ? (
                <EmptyState title="No work published yet" description="Publish today's homework to notify parents." icon={<Send className="h-6 w-6" />} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {d.recentWork.map((w) => (
                    <li key={w._id}>
                      <Link href={`/school/daily-work/${w._id}`} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-slate-50/80">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-violet-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                          <FilePen className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {w.className} · {w.sectionNames.map((s) => `Sec ${s}`).join(", ")}
                          </p>
                          <p className="truncate text-xs text-slate-500">{w.subjects.join(", ")}</p>
                        </div>
                        <span className="shrink-0 text-xs text-slate-400">{fmtDate(w.date)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

function WelcomeBanner(p: { name: string; dateLabel: string; schoolName: string; covered: number; sections: number; pct: number; sent: number; rate: number | null; loaded: boolean }) {
  // Only after data loads (client-side), so the pre-rendered HTML never disagrees with the browser clock.
  const hour = p.loaded ? new Date().getHours() : -1;
  const greet = hour < 0 ? "Welcome" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <div className="animate-fade-up relative mb-7 overflow-hidden rounded-3xl bg-[#0b0c18] p-6 text-white shadow-[0_20px_50px_-20px_rgb(49_46_129/0.6)] sm:p-8">
      <div className="pointer-events-none absolute -left-16 -top-24 h-72 w-72 rounded-full bg-brand-600/50 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 right-10 h-72 w-72 rounded-full bg-violet-600/40 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.07)_1px,transparent_0)] [background-size:20px_20px] [mask-image:linear-gradient(to_right,transparent,black_60%)]" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          <p className="text-sm font-medium text-brand-200">
            {p.dateLabel || " "}
            {p.schoolName && <span className="text-white/40"> · {p.schoolName}</span>}
          </p>
          <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">
            {greet}, {p.name}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {!p.loaded
              ? " "
              : p.sections === 0
                ? "Set up your classes to start sending daily work to parents."
                : p.covered === p.sections
                  ? "Every section has today's work. Parents are up to date."
                  : `${p.sections - p.covered} of ${p.sections} sections are still waiting for today's work.`}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link
              href="/school/daily-work/new"
              className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-white px-4 text-sm font-semibold text-slate-900 shadow-lg shadow-black/20 transition hover:bg-brand-50 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" /> Add today&apos;s work
            </Link>
            <Link
              href="/school/daily-work"
              className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-inset ring-white/15 backdrop-blur transition hover:bg-white/15"
            >
              <BookOpenCheck className="h-4 w-4" /> View daily work
            </Link>
          </div>
        </div>
        {p.loaded && p.sections > 0 && (
          <div className="flex items-center gap-6 rounded-2xl bg-white/[0.06] p-4 pr-6 ring-1 ring-inset ring-white/10 backdrop-blur">
            <div className="relative h-20 w-20">
              <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
                <defs>
                  <linearGradient id="cover-ring" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#a5b4fc" />
                    <stop offset="1" stopColor="#c084fc" />
                  </linearGradient>
                </defs>
                <circle cx="40" cy="40" r={R} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="8" />
                <circle cx="40" cy="40" r={R} fill="none" stroke="url(#cover-ring)" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p.pct / 100)} className="transition-[stroke-dashoffset] duration-700" />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">{p.pct}%</span>
            </div>
            <div className="space-y-2 text-sm">
              <div>
                <p className="text-xs text-slate-400">Sections covered</p>
                <p className="font-semibold tabular-nums">
                  {p.covered} <span className="font-normal text-slate-400">/ {p.sections}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Parents notified today</p>
                <p className="font-semibold tabular-nums">
                  {p.sent.toLocaleString("en-IN")}
                  {p.rate !== null && <span className="ml-1.5 text-xs font-medium text-emerald-300">{p.rate}% success</span>}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Which sections have not received any published work for the selected day. */
function MissingWork({ d, isAdmin }: { d: Dashboard; isAdmin: boolean }) {
  const missing = d.missingSections;
  const total = d.totals.sections;
  const done = Math.max(total - missing.length, 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <Card className="mt-6">
      <CardHeader
        title={missing.length ? "Sections waiting for today's work" : "Every section is covered"}
        description={`${done} of ${total} section${total === 1 ? "" : "s"} have work published for ${fmtDate(d.date)}`}
        actions={
          <div className="flex items-center gap-3">
            <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Sections covered">
              <div className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-brand-500 to-violet-500")} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-sm font-semibold tabular-nums text-slate-700">{pct}%</span>
          </div>
        }
      />
      {missing.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-4 text-sm text-emerald-700">
          <CheckCircle2 className="h-5 w-5" /> All sections have received their daily work.
        </div>
      ) : (
        <ul className="grid sm:grid-cols-2 xl:grid-cols-3">
          {missing.slice(0, 12).map((m) => (
            <li key={m.sectionId} className="flex items-center gap-3 border-b border-slate-100 px-5 py-3 last:border-b-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/20">{m.sectionName}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">
                  {m.className} · Section {m.sectionName}
                </p>
                <p className={cn("truncate text-xs", m.classTeacherName ? "text-slate-500" : "text-rose-600")}>
                  {m.classTeacherName ?? (isAdmin ? "No class teacher assigned" : "No class teacher")}
                </p>
              </div>
              {!isAdmin ? (
                <Link href="/school/daily-work/new" className="text-xs font-medium text-brand-600 hover:underline">
                  Post now
                </Link>
              ) : !m.classTeacherName ? (
                <Link href="/school/academics?tab=class-teachers" className="text-xs font-medium text-brand-600 hover:underline">
                  Assign
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {missing.length > 12 && <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">And {missing.length - 12} more sections.</p>}
    </Card>
  );
}

/** Year-to-date fee collection for admins, linking into the Fees page filters. */
function FeeSnapshot() {
  const fees = useApi<{ total: number; summary: { total: number; paid: number; pending: number; studentsPending: number } }>("/api/fees?limit=1");
  const s = fees.data?.summary;
  if (!s || !s.total) return null;
  const pct = (s.paid / s.total) * 100;
  return (
    <Card className="animate-fade-up mt-6 overflow-hidden">
      <div className="grid gap-0 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-brand-500 text-white shadow-md shadow-brand-500/30">
              <IndianRupee className="h-4 w-4" />
            </span>
            <p className="text-sm font-semibold text-slate-900">Fee collection</p>
            <span className="text-xs text-slate-400">this academic year</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">
            <CountUp value={Math.round(pct * 10)} format={(n) => `${(n / 10).toFixed(1)}%`} />
            <span className="ml-2 text-sm font-normal text-slate-500">collected</span>
          </p>
          <ProgressBar
            className="mt-3 h-2.5"
            label="Fees collected"
            segments={[
              { value: pct, className: "bg-gradient-to-r from-emerald-500 to-teal-400" },
              { value: 100 - pct, className: "bg-amber-200/70" },
            ]}
          />
        </div>
        <Link href="/school/fees?status=paid" className="group border-t border-slate-100 p-5 transition hover:bg-emerald-50/40 md:border-l md:border-t-0">
          <p className="text-xs font-medium text-slate-500">Collected</p>
          <p className="mt-1 text-xl font-semibold text-emerald-600 tabular-nums">
            <CountUp value={s.paid} format={fmtRupees} />
          </p>
          <p className="mt-1 text-xs text-slate-400">of {fmtRupees(s.total)}</p>
        </Link>
        <Link href="/school/fees?status=pending" className="group border-t border-slate-100 p-5 transition hover:bg-amber-50/50 md:border-l md:border-t-0">
          <p className="flex items-center justify-between text-xs font-medium text-slate-500">
            Pending
            <ArrowRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-amber-600" />
          </p>
          <p className="mt-1 text-xl font-semibold text-amber-600 tabular-nums">
            <CountUp value={s.pending} format={fmtRupees} />
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {s.studentsPending} student{s.studentsPending === 1 ? "" : "s"} still to pay
          </p>
        </Link>
      </div>
    </Card>
  );
}
