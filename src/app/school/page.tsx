"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FilePen,
  FileSpreadsheet,
  GraduationCap,
  IndianRupee,
  Layers,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { Alert, Card, CardHeader, CountUp, Delta, EmptyState, ErrorBanner, Input, LinkButton, ProgressBar, Sparkline, StatCard } from "@/components/ui";
import { ClassSectionFilters } from "@/components/school/ClassSectionFilters";
import { DeliveryTrend } from "@/components/school/DeliveryTrend";
import { SetupChecklist, type SetupStep } from "@/components/school/SetupChecklist";
import { useSession } from "@/components/layout/Session";
import { useApi, useLocalFlag } from "@/lib/hooks";
import { qs } from "@/lib/api";
import { cn, fmtDate, fmtRupees, fmtWeekday } from "@/lib/format";
import type { Lookups } from "@/lib/types";

interface SectionTile {
  sectionId: string;
  classId: string;
  className: string;
  sectionName: string;
  classTeacherName: string | null;
  students: number;
  posted: boolean;
}

interface Dashboard {
  date: string;
  totals: { students: number; classes: number; sections: number; teachers: number; classTeachersAssigned: number };
  missingSections: Array<{ sectionId: string; className: string; sectionName: string; classTeacherName: string | null }>;
  sectionBoard?: SectionTile[];
  today: {
    publishedAssignments: number;
    notificationsSent: number;
    notificationsDelivered: number;
    notificationsFailed: number;
    notificationsPending: number;
    notificationsSkipped: number;
  };
  drafts: number;
  recentWork: Array<{ _id: string; date: string; className: string; sectionNames: string[]; subjects: string[]; createdByName?: string; publishedAt?: string }>;
  trend: Array<{ date: string; sent: number; failed: number; pending: number }>;
}

type Range = 7 | 14 | 30;
const EMPTY_FILTERS = { date: "", classId: "", sectionId: "", subjectId: "" };

/** "2026-12-19" shifted by n days, in local calendar terms. */
function shiftDay(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function SchoolDashboard() {
  const { me } = useSession();
  const lookups = useApi<Lookups>("/api/lookups");
  const [f, setF] = useState(EMPTY_FILTERS);
  const [range, setRange] = useState<Range>(7);
  const dash = useApi<Dashboard>(`/api/dashboard${qs({ ...f, days: range === 7 ? undefined : range })}`);
  const d = dash.data;
  const isAdmin = me?.role === "school_admin";
  const today = lookups.data?.today ?? d?.date ?? "";
  const viewingToday = !!d && d.date === today;
  const notifQs = (status: string) => `/school/notifications${qs({ status, from: d?.date, to: d?.date })}`;

  const setDate = (date: string) => setF((p) => ({ ...p, date: date === today ? "" : date }));
  const step = (n: number) => {
    if (!d) return;
    const next = shiftDay(d.date, n);
    if (today && next > today) return;
    setDate(next);
  };

  // Live: refresh today's numbers every minute while the tab is visible.
  const { reload } = dash;
  useEffect(() => {
    if (!viewingToday) return;
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 60_000);
    return () => clearInterval(t);
  }, [viewingToday, reload]);

  // ← / → move a day, T jumps to today (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
      else if (e.key.toLowerCase() === "t") setF((p) => ({ ...p, date: "" }));
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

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

  // The trend always ends on the selected day, so its last two points give "vs previous day".
  const series = d?.trend ?? [];
  const last7 = series.slice(-7);
  const prev = series.length > 1 ? series[series.length - 2] : undefined;
  const hasFilters = !!(f.date || f.classId || f.subjectId);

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
        isToday={viewingToday}
      />

      {showChecklist && <SetupChecklist steps={setupSteps} onDismiss={() => setChecklistHidden(true)} />}
      {!showChecklist && l && !l.currentYear && isAdmin && (
        <div className="mb-6">
          <Alert tone="amber" icon={<AlertTriangle className="h-5 w-5" />} title="Finish setting up your school">
            Add the current academic year, classes and subjects in <Link className="font-medium underline" href="/school/academics">Classes &amp; Subjects</Link>, then add teachers and students.
          </Alert>
        </div>
      )}
      {!showChecklist && l && !l.channels.sms && !l.channels.whatsapp && isAdmin && (
        <div className="mb-6">
          <Alert tone="amber" icon={<AlertTriangle className="h-5 w-5" />} title="Parent messaging is turned off">
            Enable SMS or WhatsApp in <Link className="font-medium underline" href="/school/settings">Settings</Link> so published work reaches parents.
          </Alert>
        </div>
      )}

      {/* Toolbar: day stepper, filters, live status */}
      <div className="animate-fade-up sticky top-16 z-10 -mx-4 mb-6 flex flex-wrap items-center gap-2.5 border-b border-transparent bg-[#f7f8fc]/80 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex items-center rounded-[10px] bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)] ring-1 ring-inset ring-slate-200">
          <button onClick={() => step(-1)} className="flex h-10 w-9 items-center justify-center rounded-l-[10px] text-slate-500 transition hover:bg-slate-50 hover:text-slate-800" aria-label="Previous day" title="Previous day (←)">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <Input type="date" max={today || undefined} className="h-10 w-40 rounded-none border-0 border-x border-slate-200 shadow-none focus:ring-0" value={f.date || d?.date || ""} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
          <button onClick={() => step(1)} disabled={viewingToday} className="flex h-10 w-9 items-center justify-center rounded-r-[10px] text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30" aria-label="Next day" title="Next day (→)">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {d && !viewingToday && (
          <button onClick={() => setF((p) => ({ ...p, date: "" }))} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-brand-50 px-3 text-sm font-medium text-brand-700 ring-1 ring-inset ring-brand-200 transition hover:bg-brand-100" title="Jump to today (T)">
            <CalendarDays className="h-4 w-4" /> Today
          </button>
        )}
        {l && (
          <ClassSectionFilters
            classes={l.classes}
            subjects={l.subjects}
            classId={f.classId}
            sectionId={f.sectionId}
            subjectId={f.subjectId}
            className="w-36"
            onChange={(v) => setF({ ...f, classId: v.classId, sectionId: v.sectionId, subjectId: v.subjectId ?? "" })}
          />
        )}
        {hasFilters && (
          <button className="h-10 rounded-[10px] px-2 text-sm font-medium text-slate-500 transition hover:text-brand-600" onClick={() => setF(EMPTY_FILTERS)}>
            Reset
          </button>
        )}
        <div className="flex-1" />
        <div className="flex items-center gap-2 text-xs text-slate-500">
          {viewingToday ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15" title="Numbers refresh every minute">
              <span className="animate-pulse-ring h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live
            </span>
          ) : d ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">Viewing {fmtDate(d.date)}</span>
          ) : null}
          <button onClick={() => reload()} className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white text-slate-500 shadow-[0_1px_2px_rgb(15_23_42/0.04)] ring-1 ring-inset ring-slate-200 transition hover:text-slate-800" aria-label="Refresh" title="Refresh">
            <RefreshCw className={cn("h-4 w-4", dash.loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {dash.error && (
        <div className="mb-6">
          <ErrorBanner message={dash.error} onRetry={reload} />
        </div>
      )}
      {!d ? (
        !dash.error && <DashboardSkeleton />
      ) : (
        <div className={cn("transition-opacity duration-200", dash.loading && "opacity-60")}>
          {/* Day KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Published work"
              value={d.today.publishedAssignments}
              icon={<BookOpenCheck className="h-5 w-5" />}
              href={`/school/daily-work${qs({ date: d.date })}`}
              hint={d.drafts ? `${d.drafts} draft${d.drafts === 1 ? "" : "s"} waiting to publish` : `${covered}/${d.totals.sections} sections covered`}
              footer={<ProgressBar label="Sections covered" segments={[{ value: coverPct, className: coverPct === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-brand-500 to-violet-500" }]} />}
            />
            <StatCard
              label="Parents notified"
              value={d.today.notificationsSent}
              icon={<CheckCircle2 className="h-5 w-5" />}
              tone="green"
              href={isAdmin ? notifQs("sent_any") : undefined}
              hint={prev ? <Delta now={d.today.notificationsSent} prev={prev.sent} suffix="vs previous day" /> : `${d.today.notificationsDelivered} delivered`}
              footer={<Sparkline values={last7.map((x) => x.sent)} color="#10b981" />}
            />
            <StatCard
              label="Failed"
              value={d.today.notificationsFailed}
              icon={<XCircle className="h-5 w-5" />}
              tone="red"
              href={isAdmin ? notifQs("failed") : undefined}
              hint={prev ? <Delta now={d.today.notificationsFailed} prev={prev.failed} goodWhenUp={false} suffix="vs previous day" /> : undefined}
              footer={<Sparkline values={last7.map((x) => x.failed)} color="#f43f5e" />}
            />
            <StatCard
              label="Pending"
              value={d.today.notificationsPending}
              icon={<Clock className="h-5 w-5" />}
              tone="amber"
              href={isAdmin ? notifQs("pending") : undefined}
              hint={d.today.notificationsSkipped ? `${d.today.notificationsSkipped} not sent (no consent etc.)` : "In the sending queue"}
              footer={<Sparkline values={last7.map((x) => x.pending)} color="#f59e0b" />}
            />
          </div>

          <QuickActions isAdmin={isAdmin} date={d.date} />

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Parent notifications"
                description={`Last ${range} days by delivery status · click the legend to show or hide`}
                actions={
                  <div className="flex rounded-lg bg-slate-100/80 p-0.5 ring-1 ring-inset ring-slate-200/60" role="group" aria-label="Range">
                    {([7, 14, 30] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => setRange(r)}
                        aria-pressed={range === r}
                        className={cn("rounded-md px-2.5 py-1 text-xs font-medium transition", range === r ? "bg-white text-slate-900 shadow-[0_1px_3px_rgb(15_23_42/0.1)]" : "text-slate-500 hover:text-slate-800")}
                      >
                        {r}d
                      </button>
                    ))}
                  </div>
                }
              />
              <div className="p-5">
                <DeliveryTrend days={d.trend} selected={d.date} />
              </div>
            </Card>
            <DeliveryDonut d={d} isAdmin={isAdmin} notifQs={notifQs} />
          </div>

          {d.totals.sections > 0 && <SectionBoard d={d} isAdmin={isAdmin} />}

          {isAdmin && <FeeSnapshot />}

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Recently published" description="Latest work sent to parents" actions={<LinkButton href="/school/daily-work" variant="ghost" size="sm">View all <ArrowRight className="h-3.5 w-3.5" /></LinkButton>} />
              {d.recentWork.length === 0 ? (
                <EmptyState title="No work published yet" description="Publish today's homework to notify parents." icon={<Send className="h-6 w-6" />} action={<LinkButton href="/school/daily-work/new" icon={<Plus className="h-4 w-4" />}>Add work</LinkButton>} />
              ) : (
                <ol className="relative px-5 py-4">
                  <span className="absolute bottom-6 left-[38px] top-6 w-px bg-gradient-to-b from-brand-200 via-slate-200 to-transparent" aria-hidden />
                  {d.recentWork.map((w, i) => (
                    <li key={w._id} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                      <Link href={`/school/daily-work/${w._id}`} className="group relative flex items-start gap-3 rounded-xl p-2 transition hover:bg-slate-50">
                        <div className="relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-[0_0_0_1px_rgb(15_23_42/0.06),0_2px_6px_-2px_rgb(15_23_42/0.1)] transition group-hover:scale-105">
                          <FilePen className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {w.className} · {w.sectionNames.map((s) => `Sec ${s}`).join(", ")}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {w.subjects.slice(0, 4).map((s) => (
                              <span key={s} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{s}</span>
                            ))}
                            {w.subjects.length > 4 && <span className="px-1 text-[11px] text-slate-400">+{w.subjects.length - 4}</span>}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-medium text-slate-500">{fmtDate(w.date)}</p>
                          {w.createdByName && <p className="mt-0.5 max-w-[120px] truncate text-[11px] text-slate-400">by {w.createdByName}</p>}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
            <SchoolGlance d={d} isAdmin={isAdmin} />
          </div>

          <p className="mt-8 text-center text-xs text-slate-400">
            Tip: press <kbd className="rounded border border-slate-200 bg-white px-1">←</kbd> <kbd className="rounded border border-slate-200 bg-white px-1">→</kbd> to change day, <kbd className="rounded border border-slate-200 bg-white px-1">T</kbd> for today,{" "}
            <kbd className="rounded border border-slate-200 bg-white px-1">Ctrl K</kbd> to search.
          </p>
        </div>
      )}
    </>
  );
}

/* ───────────────────────── Hero ───────────────────────── */

function WelcomeBanner(p: { name: string; dateLabel: string; schoolName: string; covered: number; sections: number; pct: number; sent: number; rate: number | null; loaded: boolean; isToday: boolean }) {
  // Only after data loads (client-side), so the pre-rendered HTML never disagrees with the browser clock.
  const hour = p.loaded ? new Date().getHours() : -1;
  const greet = hour < 0 ? "Welcome" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const R = 34;
  const C = 2 * Math.PI * R;
  const waiting = p.sections - p.covered;
  return (
    <div className="animate-fade-up relative mb-6 overflow-hidden rounded-3xl bg-[#0b0c18] p-6 text-white shadow-[0_20px_50px_-20px_rgb(49_46_129/0.6)] sm:p-8">
      <div className="pointer-events-none absolute -left-16 -top-24 h-72 w-72 rounded-full bg-brand-600/50 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 right-10 h-72 w-72 rounded-full bg-violet-600/40 blur-3xl" />
      <div className="pointer-events-none absolute right-1/3 top-0 h-40 w-40 rounded-full bg-sky-500/20 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.07)_1px,transparent_0)] [background-size:20px_20px] [mask-image:linear-gradient(to_right,transparent,black_60%)]" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-brand-100 ring-1 ring-inset ring-white/10">
            <CalendarDays className="h-3.5 w-3.5" />
            {p.dateLabel || " "}
            {p.schoolName && <span className="text-white/40">· {p.schoolName}</span>}
          </p>
          <h1 className="mt-3 bg-gradient-to-r from-white via-white to-brand-200 bg-clip-text text-[28px] font-semibold leading-tight tracking-tight text-transparent sm:text-[34px]">
            {greet}, {p.name}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {!p.loaded
              ? " "
              : p.sections === 0
                ? "Set up your classes to start sending daily work to parents."
                : waiting === 0
                  ? `Every section has ${p.isToday ? "today's" : "this day's"} work. Parents are up to date. 🎉`
                  : `${waiting} of ${p.sections} sections are still waiting for ${p.isToday ? "today's" : "this day's"} work.`}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/school/daily-work/new" className="group inline-flex h-10 items-center gap-2 rounded-[10px] bg-white px-4 text-sm font-semibold text-slate-900 shadow-lg shadow-black/20 transition hover:bg-brand-50 active:scale-[0.98]">
              <Plus className="h-4 w-4 transition group-hover:rotate-90" /> Add today&apos;s work
            </Link>
            <Link href="/school/daily-work" className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-inset ring-white/15 backdrop-blur transition hover:bg-white/15">
              <BookOpenCheck className="h-4 w-4" /> View daily work
            </Link>
          </div>
        </div>
        {p.loaded && p.sections > 0 && (
          <div className="flex items-center gap-6 rounded-2xl bg-white/[0.06] p-4 pr-6 ring-1 ring-inset ring-white/10 backdrop-blur">
            <div className="relative h-24 w-24">
              <svg viewBox="0 0 80 80" className="h-24 w-24 -rotate-90">
                <defs>
                  <linearGradient id="cover-ring" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor={p.pct === 100 ? "#6ee7b7" : "#a5b4fc"} />
                    <stop offset="1" stopColor={p.pct === 100 ? "#34d399" : "#c084fc"} />
                  </linearGradient>
                </defs>
                <circle cx="40" cy="40" r={R} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="7" />
                <circle cx="40" cy="40" r={R} fill="none" stroke="url(#cover-ring)" strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p.pct / 100)} className="transition-[stroke-dashoffset] duration-1000 ease-out" />
              </svg>
              <span className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-semibold tabular-nums">
                  <CountUp value={p.pct} />%
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">covered</span>
              </span>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-400">Sections covered</p>
                <p className="font-semibold tabular-nums">
                  {p.covered} <span className="font-normal text-slate-400">/ {p.sections}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Parents notified</p>
                <p className="font-semibold tabular-nums">
                  <CountUp value={p.sent} />
                  {p.rate !== null && <span className="ml-1.5 rounded-md bg-emerald-400/15 px-1.5 py-0.5 text-xs font-medium text-emerald-300">{p.rate}% success</span>}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Quick actions ───────────────────────── */

function QuickActions({ isAdmin, date }: { isAdmin: boolean; date: string }) {
  const actions = [
    { href: `/school/daily-work/new${qs({ date })}`, label: "Add daily work", sub: "Homework & classwork", icon: Plus, tone: "from-brand-500 to-violet-500 shadow-brand-500/30" },
    { href: "/school/students/new", label: "Add student", sub: "New admission", icon: UserPlus, tone: "from-sky-500 to-cyan-500 shadow-sky-500/30" },
    { href: "/school/students/import", label: "Import Excel", sub: "Bulk upload students", icon: FileSpreadsheet, tone: "from-emerald-500 to-teal-500 shadow-emerald-500/30" },
    ...(isAdmin
      ? [
          { href: "/school/fees", label: "Collect fees", sub: "Record a payment", icon: IndianRupee, tone: "from-amber-400 to-orange-500 shadow-amber-500/30" },
          { href: "/school/notifications", label: "Parent messages", sub: "Delivery & resend", icon: MessageSquareText, tone: "from-rose-500 to-pink-500 shadow-rose-500/30" },
          { href: "/school/teachers", label: "Teachers", sub: "Accounts & classes", icon: Users, tone: "from-slate-600 to-slate-800 shadow-slate-500/30" },
        ]
      : [{ href: "/school/daily-work", label: "Calendar", sub: "Everything you posted", icon: CalendarDays, tone: "from-amber-400 to-orange-500 shadow-amber-500/30" }]),
  ];
  return (
    <div className={cn("mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3", isAdmin ? "lg:grid-cols-6" : "lg:grid-cols-4")}>
      {actions.map((a, i) => (
        <Link
          key={a.label}
          href={a.href}
          className="animate-fade-up group flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_0_0_1px_rgb(15_23_42/0.06),0_1px_2px_rgb(15_23_42/0.04)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_10px_24px_-10px_rgb(15_23_42/0.2)] active:translate-y-0"
          style={{ animationDelay: `${i * 35}ms` }}
        >
          <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg transition duration-300 group-hover:scale-110 group-hover:-rotate-6", a.tone)}>
            <a.icon className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-800">{a.label}</span>
            <span className="block truncate text-xs text-slate-500">{a.sub}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/* ───────────────────────── Delivery donut ───────────────────────── */

function DeliveryDonut({ d, isAdmin, notifQs }: { d: Dashboard; isAdmin: boolean; notifQs: (s: string) => string }) {
  const router = useRouter();
  const [hover, setHover] = useState<number | null>(null);
  const segs = [
    { label: "Sent / delivered", value: d.today.notificationsSent, color: "#10b981", status: "sent_any" },
    { label: "Pending", value: d.today.notificationsPending, color: "#f59e0b", status: "pending" },
    { label: "Failed", value: d.today.notificationsFailed, color: "#f43f5e", status: "failed" },
    { label: "Not sent", value: d.today.notificationsSkipped, color: "#cbd5e1", status: "skipped" },
  ];
  const total = segs.reduce((n, s) => n + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  const GAP = total && segs.filter((s) => s.value).length > 1 ? 3 : 0;
  let acc = 0;
  const focus = hover !== null ? segs[hover] : null;

  return (
    <Card className="flex flex-col">
      <CardHeader title="Delivery breakdown" description={`All messages for ${fmtDate(d.date)}`} />
      {total === 0 ? (
        <EmptyState title="No messages yet" description="Messages appear here once work is published." icon={<MessageSquareText className="h-6 w-6" />} />
      ) : (
        <div className="flex flex-1 flex-col items-center gap-5 p-5 sm:flex-row lg:flex-col xl:flex-row">
          <div className="relative h-40 w-40 shrink-0">
            <svg viewBox="0 0 128 128" className="h-40 w-40 -rotate-90">
              <circle cx="64" cy="64" r={R} fill="none" stroke="#f1f5f9" strokeWidth="14" />
              {segs.map((s, i) => {
                if (!s.value) return null;
                const len = (s.value / total) * C;
                const off = acc;
                acc += len;
                return (
                  <circle
                    key={s.label}
                    cx="64"
                    cy="64"
                    r={R}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={hover === i ? 18 : 14}
                    strokeDasharray={`${Math.max(len - GAP, 0.5)} ${C}`}
                    strokeDashoffset={-off}
                    className={cn("transition-all duration-200", isAdmin && "cursor-pointer", hover !== null && hover !== i && "opacity-40")}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => isAdmin && router.push(notifQs(s.status))}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-semibold tabular-nums text-slate-950">{(focus?.value ?? total).toLocaleString("en-IN")}</span>
              <span className="max-w-[90px] text-[11px] leading-tight text-slate-500">{focus ? `${focus.label} · ${Math.round((focus.value / total) * 100)}%` : "messages"}</span>
            </div>
          </div>
          <ul className="w-full space-y-1">
            {segs.map((s, i) => {
              const pct = total ? Math.round((s.value / total) * 100) : 0;
              const inner = (
                <>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 truncate text-slate-600">{s.label}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{s.value.toLocaleString("en-IN")}</span>
                  <span className="w-9 text-right text-xs tabular-nums text-slate-400">{pct}%</span>
                </>
              );
              const cls = cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition", hover === i ? "bg-slate-100" : "hover:bg-slate-50");
              return (
                <li key={s.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  {isAdmin ? (
                    <Link href={notifQs(s.status)} className={cls}>
                      {inner}
                    </Link>
                  ) : (
                    <div className={cls}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}

/* ───────────────────────── Section board ───────────────────────── */

type BoardFilter = "all" | "waiting" | "done";

function SectionBoard({ d, isAdmin }: { d: Dashboard; isAdmin: boolean }) {
  const [filter, setFilter] = useState<BoardFilter>("all");
  const [q, setQ] = useState("");
  // Older API responses (before sectionBoard existed) fall back to the missing list.
  const board: SectionTile[] = useMemo(
    () => d.sectionBoard ?? d.missingSections.map((m) => ({ ...m, classId: "", students: 0, posted: false })),
    [d.sectionBoard, d.missingSections],
  );
  const counts = { all: board.length, waiting: board.filter((s) => !s.posted).length, done: board.filter((s) => s.posted).length };
  const needle = q.trim().toLowerCase();
  const visible = board.filter(
    (s) =>
      (filter === "all" || (filter === "done") === s.posted) &&
      (!needle || `${s.className} ${s.sectionName} ${s.classTeacherName ?? ""}`.toLowerCase().includes(needle)),
  );
  const byClass = visible.reduce<Array<{ className: string; tiles: SectionTile[] }>>((acc, s) => {
    const g = acc.find((x) => x.className === s.className);
    if (g) g.tiles.push(s);
    else acc.push({ className: s.className, tiles: [s] });
    return acc;
  }, []);
  const pct = counts.all ? Math.round((counts.done / counts.all) * 100) : 0;

  return (
    <Card className="mt-6">
      <CardHeader
        title={counts.waiting ? "Section coverage" : "Every section is covered 🎉"}
        description={`${counts.done} of ${counts.all} section${counts.all === 1 ? "" : "s"} have work for ${fmtDate(d.date)} · hover a section for details, click to act`}
        actions={
          <div className="flex items-center gap-3">
            <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Sections covered">
              <div className={cn("h-full rounded-full transition-all duration-700", pct === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-brand-500 to-violet-500")} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-sm font-semibold tabular-nums text-slate-700">{pct}%</span>
          </div>
        }
      />
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
        <div className="flex rounded-lg bg-slate-100/80 p-0.5 ring-1 ring-inset ring-slate-200/60" role="group" aria-label="Show">
          {(
            [
              ["all", "All"],
              ["waiting", "Waiting"],
              ["done", "Covered"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              aria-pressed={filter === id}
              className={cn("rounded-md px-3 py-1 text-xs font-medium transition", filter === id ? "bg-white text-slate-900 shadow-[0_1px_3px_rgb(15_23_42/0.1)]" : "text-slate-500 hover:text-slate-800")}
            >
              {label}
              <span className={cn("ml-1.5 rounded-full px-1.5 tabular-nums", filter === id ? (id === "waiting" ? "bg-amber-100 text-amber-700" : id === "done" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600") : "text-slate-400")}>{counts[id]}</span>
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find class, section or teacher" className="h-8 w-60 pl-8 text-xs" aria-label="Find section" />
        </div>
        <div className="ml-auto hidden items-center gap-3 text-[11px] text-slate-500 md:flex">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-emerald-500" /> Covered</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-amber-400" /> Waiting</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-rose-500" /> No class teacher</span>
        </div>
      </div>
      {byClass.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">{needle ? "No sections match your search." : filter === "waiting" ? "Nothing waiting. Every section is covered." : "No sections to show."}</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {byClass.map((g) => (
            <div key={g.className} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <p className="w-28 shrink-0 truncate text-sm font-medium text-slate-700" title={g.className}>{g.className}</p>
              <div className="flex flex-1 flex-wrap gap-2">
                {g.tiles.map((s) => (
                  <SectionChip key={s.sectionId} s={s} date={d.date} isAdmin={isAdmin} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function SectionChip({ s, date, isAdmin }: { s: SectionTile; date: string; isAdmin: boolean }) {
  const noTeacher = !s.classTeacherName;
  const href = s.posted
    ? `/school/daily-work${qs({ date })}`
    : isAdmin && noTeacher
      ? "/school/academics?tab=class-teachers"
      : `/school/daily-work/new${qs({ classId: s.classId || undefined, sectionId: s.classId ? s.sectionId : undefined, date })}`;
  const action = s.posted ? "View work" : isAdmin && noTeacher ? "Assign a class teacher" : "Post work now";
  return (
    <div className="group relative">
      <Link
        href={href}
        className={cn(
          "flex h-10 min-w-10 items-center justify-center gap-1 rounded-xl px-3 text-sm font-semibold ring-1 ring-inset transition duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
          s.posted
            ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 hover:bg-emerald-100"
            : noTeacher
              ? "bg-rose-50 text-rose-700 ring-rose-600/20 hover:bg-rose-100"
              : "bg-amber-50 text-amber-800 ring-amber-500/25 hover:bg-amber-100",
        )}
        aria-label={`${s.className} section ${s.sectionName}: ${s.posted ? "work published" : "waiting"}. ${action}`}
      >
        {s.posted ? <CheckCircle2 className="h-3.5 w-3.5" /> : noTeacher ? <AlertTriangle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
        {s.sectionName}
      </Link>
      {/* Hover card */}
      <div className="pointer-events-none invisible absolute bottom-full left-1/2 z-20 mb-2 w-56 -translate-x-1/2 translate-y-1 rounded-xl bg-slate-900 p-3 text-xs text-slate-200 opacity-0 shadow-xl transition duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <p className="font-semibold text-white">
          {s.className} · Section {s.sectionName}
        </p>
        <p className="mt-1.5 flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-slate-400" /> {s.classTeacherName ?? <span className="text-rose-300">No class teacher</span>}
        </p>
        {s.classId && (
          <p className="mt-1 flex items-center gap-1.5">
            <GraduationCap className="h-3.5 w-3.5 text-slate-400" /> {s.students} student{s.students === 1 ? "" : "s"}
          </p>
        )}
        <p className={cn("mt-2 border-t border-white/10 pt-2 font-medium", s.posted ? "text-emerald-300" : "text-amber-300")}>{s.posted ? "✓ Work published" : "Waiting for work"} → {action}</p>
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-slate-900" />
      </div>
    </div>
  );
}

/* ───────────────────────── School at a glance ───────────────────────── */

function SchoolGlance({ d, isAdmin }: { d: Dashboard; isAdmin: boolean }) {
  const rows = [
    { label: "Students", value: d.totals.students, icon: GraduationCap, href: "/school/students", tone: "text-brand-600 bg-brand-50" },
    { label: "Classes", value: d.totals.classes, icon: ClipboardList, href: isAdmin ? "/school/academics" : undefined, tone: "text-sky-600 bg-sky-50" },
    { label: "Sections", value: d.totals.sections, icon: Layers, href: isAdmin ? "/school/academics" : undefined, tone: "text-violet-600 bg-violet-50" },
    { label: "Teachers", value: d.totals.teachers, icon: Users, href: isAdmin ? "/school/teachers" : undefined, tone: "text-amber-600 bg-amber-50" },
  ];
  const assignedPct = d.totals.sections ? Math.round((d.totals.classTeachersAssigned / d.totals.sections) * 100) : 0;
  return (
    <Card>
      <CardHeader title="School at a glance" description="Current academic year" />
      <ul className="p-2">
        {rows.map((r) => {
          const inner = (
            <>
              <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", r.tone)}>
                <r.icon className="h-[18px] w-[18px]" />
              </span>
              <span className="flex-1 text-sm text-slate-600">{r.label}</span>
              <span className="text-lg font-semibold tabular-nums text-slate-900">
                <CountUp value={r.value} />
              </span>
              {r.href && <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />}
            </>
          );
          return (
            <li key={r.label}>
              {r.href ? (
                <Link href={r.href} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-50">
                  {inner}
                </Link>
              ) : (
                <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
      {isAdmin && d.totals.sections > 0 && (
        <div className="border-t border-slate-100 px-5 py-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">Class teachers assigned</span>
            <span className="tabular-nums text-slate-500">
              {d.totals.classTeachersAssigned}/{d.totals.sections}
            </span>
          </div>
          <ProgressBar label="Class teachers assigned" segments={[{ value: assignedPct, className: assignedPct === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-amber-400 to-orange-500" }]} />
          {assignedPct < 100 && (
            <Link href="/school/academics?tab=class-teachers" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
              Assign the rest <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}

/* ───────────────────────── Fees ───────────────────────── */

/** Year-to-date fee collection for admins, linking into the Fees page filters. */
function FeeSnapshot() {
  const fees = useApi<{ total: number; summary: { total: number; paid: number; pending: number; studentsPending: number } }>("/api/fees?limit=1");
  const s = fees.data?.summary;
  if (!s || !s.total) return null;
  const pct = (s.paid / s.total) * 100;
  const R = 26;
  const C = 2 * Math.PI * R;
  return (
    <Card className="animate-fade-up mt-6 overflow-hidden">
      <div className="grid gap-0 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex items-center gap-5 p-5">
          <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
              <circle cx="32" cy="32" r={R} fill="none" stroke="#fef3c7" strokeWidth="7" />
              <circle cx="32" cy="32" r={R} fill="none" stroke="url(#fee-ring)" strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-1000 ease-out" />
              <defs>
                <linearGradient id="fee-ring" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#10b981" />
                  <stop offset="1" stopColor="#2dd4bf" />
                </linearGradient>
              </defs>
            </svg>
            <IndianRupee className="absolute inset-0 m-auto h-5 w-5 text-emerald-600" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">
              Fee collection <span className="font-normal text-slate-400">· this academic year</span>
            </p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">
              <CountUp value={Math.round(pct * 10)} format={(n) => `${(n / 10).toFixed(1)}%`} />
              <span className="ml-2 text-sm font-normal text-slate-500">collected</span>
            </p>
            <ProgressBar
              className="mt-2 h-2"
              label="Fees collected"
              segments={[
                { value: pct, className: "bg-gradient-to-r from-emerald-500 to-teal-400" },
                { value: 100 - pct, className: "bg-amber-200/70" },
              ]}
            />
          </div>
        </div>
        <Link href="/school/fees?status=paid" className="group border-t border-slate-100 p-5 transition hover:bg-emerald-50/40 md:border-l md:border-t-0">
          <p className="flex items-center justify-between text-xs font-medium text-slate-500">
            Collected
            <ArrowRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
          </p>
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

/* ───────────────────────── Loading ───────────────────────── */

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Card key={i} className="p-5">
            <div className="flex justify-between">
              <div className="skeleton h-4 w-24 rounded" />
              <div className="skeleton h-9 w-9 rounded-xl" />
            </div>
            <div className="skeleton mt-2 h-8 w-16 rounded" />
            <div className="skeleton mt-4 h-8 w-full rounded" />
          </Card>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-16 rounded-2xl" />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="skeleton h-80 rounded-2xl lg:col-span-2" />
        <div className="skeleton h-80 rounded-2xl" />
      </div>
    </div>
  );
}
