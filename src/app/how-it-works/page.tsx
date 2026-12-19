import type { Metadata } from "next";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArchiveRestore,
  ArrowRight,
  BarChart3,
  Ban,
  BookOpenCheck,
  Building2,
  CalendarDays,
  Check,
  CheckCheck,
  CircleCheck,
  Clock,
  CloudUpload,
  DatabaseBackup,
  Download,
  Eye,
  FileLock2,
  FileSpreadsheet,
  GraduationCap,
  History,
  IndianRupee,
  KeyRound,
  Layers,
  Lock,
  Mail,
  MessageCircle,
  MousePointerClick,
  Paperclip,
  PenLine,
  Receipt,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Tag,
  Undo2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";

export const metadata: Metadata = {
  title: "How it works",
  description: "The complete SchoolConnect workflow: from registering a school to every parent receiving the day's homework, plus fee collection and automatic backups.",
};

/* ─── Roles: one colour per person, used everywhere on the page ─────────── */

type RoleKey = "platform" | "admin" | "teacher" | "parent" | "system";

const ROLES: Record<RoleKey, { label: string; icon: LucideIcon; chip: string; dot: string; soft: string; text: string }> = {
  platform: { label: "Platform team", icon: ShieldCheck, chip: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500", soft: "from-violet-500 to-fuchsia-500", text: "text-violet-600" },
  admin: { label: "School admin", icon: Building2, chip: "bg-brand-50 text-brand-700 ring-brand-200", dot: "bg-brand-500", soft: "from-brand-500 to-indigo-500", text: "text-brand-600" },
  teacher: { label: "Teacher", icon: GraduationCap, chip: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", soft: "from-sky-500 to-cyan-500", text: "text-sky-600" },
  parent: { label: "Parent", icon: Smartphone, chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", soft: "from-emerald-500 to-teal-500", text: "text-emerald-600" },
  system: { label: "Automatic", icon: RefreshCw, chip: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500", soft: "from-amber-500 to-orange-500", text: "text-amber-600" },
};

function RoleChip({ role }: { role: RoleKey }) {
  const r = ROLES[role];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${r.chip}`}>
      <r.icon className="h-3.5 w-3.5" />
      {r.label}
    </span>
  );
}

/* ─── Content ──────────────────────────────────────────────────────────── */

const overview: Array<{ role: RoleKey; icon: LucideIcon; title: string; text: string }> = [
  { role: "admin", icon: UserPlus, title: "Register", text: "The school signs up online" },
  { role: "platform", icon: UserCheck, title: "Approve", text: "We verify and switch it on" },
  { role: "admin", icon: Settings, title: "Set up", text: "Classes, teachers, students" },
  { role: "teacher", icon: PenLine, title: "Post work", text: "Today's homework, per subject" },
  { role: "parent", icon: MessageCircle, title: "Parents notified", text: "SMS or WhatsApp, instantly" },
];

type Step = { icon: LucideIcon; title: string; text: string };
type Phase = { id: string; nav: string; role: RoleKey; also?: RoleKey; title: string; lead: string; steps: Step[]; visual: React.ReactNode };

const phases: Phase[] = [
  {
    id: "onboarding",
    nav: "Join",
    role: "platform",
    also: "admin",
    title: "The school joins",
    lead: "A school registers in two minutes. Our team checks the details, switches the school on and creates the first admin account.",
    steps: [
      { icon: UserPlus, title: "School registers", text: "Name, contact and address on the Register page. The school is saved as Pending." },
      { icon: UserCheck, title: "Platform team approves", text: "We review the request and approve it, or reject it with a reason." },
      { icon: KeyRound, title: "Admin account created", text: "A one-time password is issued to the school admin." },
      { icon: Lock, title: "Admin sets own password", text: "On first sign-in the admin must choose a new password before anything else." },
    ],
    visual: <OnboardingVisual />,
  },
  {
    id: "setup",
    nav: "Set up",
    role: "admin",
    title: "The school is set up",
    lead: "A guided checklist walks the admin through everything once. Quick-setup buttons create standard classes and subjects in one click.",
    steps: [
      { icon: CalendarDays, title: "Academic year", text: "Add 2026-2027 and mark it as current." },
      { icon: Layers, title: "Classes, sections & subjects", text: "Nursery to 10th with sections A, B…, plus common subjects, in one click." },
      { icon: GraduationCap, title: "Teachers & what they teach", text: "Add each teacher and assign their classes, sections and subjects." },
      { icon: FileSpreadsheet, title: "Students & parents", text: "Add one by one or import an Excel sheet. Record each parent's consent." },
      { icon: Settings, title: "Messaging settings", text: "Turn on SMS and/or WhatsApp and add the approved sender details." },
    ],
    visual: <SetupVisual />,
  },
  {
    id: "daily-work",
    nav: "Post work",
    role: "teacher",
    title: "A teacher posts the day's work",
    lead: "One short form covers every subject. Teachers only see the classes and subjects they are assigned to.",
    steps: [
      { icon: CalendarDays, title: "Pick date, class & sections", text: "Post for one section or several at once." },
      { icon: PenLine, title: "Write work per subject", text: "Homework or classwork, in English, Telugu or Hindi." },
      { icon: Paperclip, title: "Attach worksheets", text: "PDFs, photos or Word files, up to 10 MB each." },
      { icon: Eye, title: "Preview the exact message", text: "See the SMS/WhatsApp text, how many parents get it, and the SMS length." },
      { icon: Send, title: "Publish & send", text: "One click. Safe against double-clicks: it is only ever sent once." },
    ],
    visual: <DailyWorkVisual />,
  },
  {
    id: "delivery",
    nav: "Delivery",
    role: "system",
    title: "Messages go out automatically",
    lead: "SchoolConnect works out who should be messaged, sends it, and keeps trying if a phone network has a problem.",
    steps: [
      { icon: UserCheck, title: "Checks every parent", text: "Only parents who gave consent, on channels that are switched on." },
      { icon: Ban, title: "Skips with a clear reason", text: "No consent, opted out, or a sibling's parent already messaged on that number." },
      { icon: RefreshCw, title: "Retries automatically", text: "After 1 min, 5 min, 15 min and 1 hour if a network fails." },
      { icon: CheckCheck, title: "Tracks delivery live", text: "Sent → Delivered → Read, per student, on the work's detail page." },
    ],
    visual: <DeliveryVisual />,
  },
  {
    id: "parent",
    nav: "Parent",
    role: "parent",
    title: "The parent receives it",
    lead: "Nothing to install. A normal SMS or WhatsApp message arrives on the parent's phone, signed with the school's name.",
    steps: [
      { icon: MessageCircle, title: "SMS or WhatsApp", text: "Sent to the parent's number, and the alternate number if chosen." },
      { icon: Paperclip, title: "Opens attachments", text: "A secure link opens the worksheet in the browser. It expires automatically." },
      { icon: ShieldCheck, title: "Stays in control", text: "Parents can withdraw consent at any time; messages stop immediately." },
    ],
    visual: <ParentVisual />,
  },
  {
    id: "track",
    nav: "Follow up",
    role: "admin",
    title: "The school follows up",
    lead: "Admins see everything at a glance and fix problems in a click, without anyone getting the same message twice.",
    steps: [
      { icon: BarChart3, title: "Dashboard", text: "Today's work, messages sent and failures, with a 7-day trend." },
      { icon: History, title: "Message history", text: "Search by class, date, channel or status. Numbers are masked." },
      { icon: RefreshCw, title: "Resend failed", text: "Only failed messages are resent; delivered parents aren't disturbed." },
      { icon: Download, title: "Export & audit", text: "Download a CSV report. Every action is recorded in the activity log." },
    ],
    visual: <TrackVisual />,
  },
  {
    id: "fees",
    nav: "Fees",
    role: "admin",
    title: "Fees are collected and tracked",
    lead: "Every student's fee for the year sits next to their profile. The office records payments as they come in and always knows who still owes what.",
    steps: [
      { icon: IndianRupee, title: "Set each student's fee", text: "School fee items plus optional activities like dance or swimming, with a discount if needed." },
      { icon: Receipt, title: "Record payments", text: "Cash, UPI, card, bank transfer or cheque, with a reference. Never more than what is pending." },
      { icon: Undo2, title: "Cancel, never delete", text: "A wrong entry is cancelled with a reason, so the payment history always stays complete." },
      { icon: Tag, title: "See who is pending", text: "Totals for fees, paid and pending, filtered by class and by Fully paid, Partly paid or Not paid." },
    ],
    visual: <FeesVisual />,
  },
  {
    id: "backup",
    nav: "Backup",
    role: "system",
    also: "admin",
    title: "Data is backed up every day",
    lead: "SchoolConnect takes an encrypted backup of the whole school every 24 hours. Admins can keep copies in Google Drive or by email, and restore in a few clicks.",
    steps: [
      { icon: DatabaseBackup, title: "Automatic daily backup", text: "Students, parents, fees, daily work, messages and files. The last 7 are kept." },
      { icon: FileLock2, title: "Encrypted, with a recovery key", text: "AES-256 encryption. The school's recovery key opens its backups even on a new server." },
      { icon: CloudUpload, title: "Copies off the platform", text: "Upload to the school's own Google Drive, or send to an email address, automatically." },
      { icon: RotateCcw, title: "Safe restore", text: "Checks the backup first and saves a safety copy of today's data. Old messages are never re-sent." },
    ],
    visual: <BackupVisual />,
  },
];

const whoDoesWhat: Array<{ role: RoleKey; items: string[] }> = [
  { role: "platform", items: ["Approves or rejects new schools", "Creates each school's first admin", "Suspends or reactivates a school", "Sees platform-wide totals"] },
  { role: "admin", items: ["Sets up classes, subjects and teachers", "Manages students, parents and consent", "Records fees and payments", "Configures SMS & WhatsApp", "Reviews history, resends and exports", "Downloads and restores backups"] },
  { role: "teacher", items: ["Posts daily work for assigned classes", "Previews and publishes messages", "Tracks delivery for their own work", "Sees students, with numbers masked"] },
  { role: "parent", items: ["Receives the day's work by SMS/WhatsApp", "Opens attachments without an app", "Gives or withdraws consent", "No account or password needed"] },
];

const safeguards: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Building2, title: "Each school's data is separate", text: "One school can never see another school's students, work or messages." },
  { icon: UserCheck, title: "Consent first", text: "Parents are only messaged after their consent is recorded." },
  { icon: Lock, title: "Phone numbers protected", text: "Teachers, history and exports show masked numbers like +91 98XXXXX123." },
  { icon: CheckCheck, title: "Never a duplicate", text: "Double-clicks, resends and siblings sharing a number never repeat a message." },
  { icon: ShieldCheck, title: "Right people, right screens", text: "Teachers only post for their own classes and subjects. Admin tools stay with admins." },
  { icon: History, title: "Full activity log", text: "Sign-ins, changes, consent updates, publishing, payments and exports are all recorded." },
  { icon: Receipt, title: "Payment history can't be erased", text: "Payments are cancelled with a reason, never deleted. Teachers never see fee amounts." },
  { icon: DatabaseBackup, title: "Encrypted daily backups", text: "Every school is backed up each day, encrypted, with copies to Google Drive or email if wanted." },
  { icon: KeyRound, title: "Sessions end on password change", text: "Changing or resetting a password signs that account out everywhere else, at once." },
];

/* ─── Page ─────────────────────────────────────────────────────────────── */

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200/60 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="SchoolConnect home">
            <Logo markClassName="shadow-lg shadow-brand-600/25 rounded-xl" />
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-slate-600 xl:flex">
            {phases.map((p, i) => (
              <a key={p.id} href={`#${p.id}`} className="hover:text-slate-900">
                <span className="mr-1 text-slate-400 tabular-nums">{i + 1}.</span>
                {p.nav}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:px-4">
              Sign in
            </Link>
            <Link href="/register" className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 sm:px-4">
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 via-white to-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(99_102_241/0.12)_1px,transparent_0)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pt-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">How it works</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            From the classroom to every parent&apos;s phone,{" "}
            <span className="bg-gradient-to-r from-brand-600 to-violet-600 bg-clip-text text-transparent">step by step.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
            The whole SchoolConnect journey on one page: who does what, in what order, and what happens automatically in between, from daily homework to fee collection and backups.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {(Object.keys(ROLES) as RoleKey[]).map((r) => (
              <RoleChip key={r} role={r} />
            ))}
          </div>

          {/* Overview strip */}
          <ol className="mx-auto mt-14 grid max-w-5xl gap-4 sm:grid-cols-5">
            {overview.map((s, i) => {
              const r = ROLES[s.role];
              return (
                <li key={s.title} className="relative">
                  {i < overview.length - 1 && (
                    <div className="absolute left-[calc(50%+2.25rem)] right-[calc(-50%+2.25rem)] top-7 hidden h-px bg-gradient-to-r from-slate-300 to-slate-200 sm:block" />
                  )}
                  <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm sm:flex-col sm:border-0 sm:bg-transparent sm:p-0 sm:text-center sm:shadow-none">
                    <div className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${r.soft}`}>
                      <s.icon className="h-6 w-6" />
                      <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-slate-900 shadow ring-1 ring-slate-200">
                        {i + 1}
                      </span>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{s.title}</p>
                      <p className="mt-0.5 text-sm text-slate-500">{s.text}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Phases */}
      <section className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <div className="relative">
          <div className="absolute bottom-0 left-5 top-0 hidden w-px bg-gradient-to-b from-slate-200 via-slate-200 to-transparent md:block" />
          {phases.map((p, i) => {
            const r = ROLES[p.role];
            return (
              <article key={p.id} id={p.id} className="relative scroll-mt-24 py-12 md:pl-20">
                <div className={`absolute left-0 top-12 hidden h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white shadow-lg ring-4 ring-white md:flex ${r.soft}`}>
                  {i + 1}
                </div>
                <div className="grid items-start gap-10 lg:grid-cols-[1fr_minmax(0,26rem)]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 md:hidden">Step {i + 1}</span>
                      <RoleChip role={p.role} />
                      {p.also && <RoleChip role={p.also} />}
                    </div>
                    <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{p.title}</h2>
                    <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">{p.lead}</p>
                    <ol className="mt-7 grid gap-3 sm:grid-cols-2">
                      {p.steps.map((s, j) => (
                        <li key={s.title} className="group flex gap-3.5 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 ring-1 ring-inset ring-slate-200">
                            <s.icon className={`h-[18px] w-[18px] ${r.text}`} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              <span className="mr-1.5 text-slate-400 tabular-nums">{i + 1}.{j + 1}</span>
                              {s.title}
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-500">{s.text}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="lg:sticky lg:top-24">{p.visual}</div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Who does what */}
      <section className="bg-slate-950 py-24 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">Who does what</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Four people, one smooth flow</h2>
            <p className="mt-4 text-slate-400">Everyone sees only what they need. Parents don&apos;t need an account at all.</p>
          </div>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {whoDoesWhat.map((w) => {
              const r = ROLES[w.role];
              return (
                <div key={w.role} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${r.soft}`}>
                    <r.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-semibold">{r.label}</h3>
                  <ul className="mt-4 space-y-2.5 text-sm">
                    {w.items.map((t) => (
                      <li key={t} className="flex gap-2.5 text-slate-300">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Message journey */}
      <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">The life of one message</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">What every status means</h2>
          <p className="mt-4 text-slate-600">Each parent&apos;s message has a status you can see on the daily work page and in the message history.</p>
        </div>
        <div className="mt-14 rounded-3xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-6 sm:p-10">
          <div className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center">
            {[
              { label: "Queued", icon: Clock, cls: "bg-slate-100 text-slate-700 ring-slate-200", text: "Waiting to be sent" },
              { label: "Sent", icon: Send, cls: "bg-sky-50 text-sky-700 ring-sky-200", text: "Handed to SMS/WhatsApp" },
              { label: "Delivered", icon: CheckCheck, cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", text: "Reached the phone" },
              { label: "Read", icon: Eye, cls: "bg-brand-50 text-brand-700 ring-brand-200", text: "Opened (WhatsApp)" },
            ].map((s, i, a) => (
              <div key={s.label} className="flex flex-1 items-center gap-3">
                <div className={`flex flex-1 items-center gap-3 rounded-xl px-4 py-3 ring-1 ring-inset ${s.cls}`}>
                  <s.icon className="h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">{s.label}</p>
                    <p className="text-xs opacity-80">{s.text}</p>
                  </div>
                </div>
                {i < a.length - 1 && <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-300 lg:block" />}
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                <RefreshCw className="h-4 w-4" /> Network problem? Retried automatically
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                {["1 min", "5 min", "15 min", "1 hour"].map((t, i) => (
                  <span key={t} className="flex items-center gap-2">
                    <span className="rounded-full bg-white px-2.5 py-1 font-medium text-amber-800 ring-1 ring-amber-200">Try {i + 2} · {t}</span>
                    {i < 3 && <span className="text-amber-300">→</span>}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-sm text-amber-900/70">If every attempt fails, it&apos;s marked <b>Failed</b> with the reason, and an admin can resend it.</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Ban className="h-4 w-4 text-slate-500" /> Skipped, on purpose
              </p>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                {[
                  "The parent hasn't given consent yet, or has withdrawn it",
                  "SMS or WhatsApp is switched off for the school or the parent",
                  "A brother or sister's message already went to the same number",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Safeguards */}
      <section className="border-y border-slate-100 bg-slate-50/60 py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Built-in safeguards</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Safe by default, at every step</h2>
          </div>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {safeguards.map((s) => (
              <div key={s.title} className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-violet-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                  <s.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-20 sm:px-6">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-slate-950 px-6 py-14 text-center sm:px-12">
          <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-brand-600/40 blur-3xl" />
          <div className="absolute -bottom-24 -right-10 h-72 w-72 rounded-full bg-violet-600/30 blur-3xl" />
          <div className="relative">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Ready to see it in action?</h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-300">Register your school, or sign in to post today&apos;s homework and watch it reach parents.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-100">
                Register your school <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="rounded-xl border border-white/20 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <Link href="/" aria-label="SchoolConnect home">
            <Logo />
          </Link>
          <p>© {new Date().getFullYear()} SchoolConnect. Daily homework, delivered.</p>
          <div className="flex gap-5">
            <Link href="/" className="hover:text-slate-900">Home</Link>
            <Link href="/login" className="hover:text-slate-900">Sign in</Link>
            <Link href="/register" className="hover:text-slate-900">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ─── Illustrations (static mock-ups of the real screens) ──────────────── */

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-tr from-brand-100/60 via-violet-100/40 to-sky-100/50 blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
        <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          <span className="ml-2 text-xs font-medium text-slate-500">{title}</span>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function OnboardingVisual() {
  return (
    <Frame title="Platform · Schools">
      <div className="space-y-3">
        {[
          { name: "Green Valley High School", city: "Hyderabad", status: "Pending", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
          { name: "ABC School", city: "Vijayawada", status: "Active", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
        ].map((s) => (
          <div key={s.name} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">
                {s.name.split(" ").slice(0, 2).map((w) => w[0]).join("")}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900">{s.name}</p>
                <p className="text-xs text-slate-500">{s.city}</p>
              </div>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${s.cls}`}>{s.status}</span>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <span className="flex-1 rounded-lg bg-emerald-600 py-2 text-center text-xs font-semibold text-white">Approve</span>
          <span className="flex-1 rounded-lg border border-slate-200 py-2 text-center text-xs font-semibold text-slate-600">Reject</span>
        </div>
        <div className="rounded-xl border border-dashed border-violet-200 bg-violet-50/50 p-3">
          <p className="text-xs font-medium text-violet-700">Admin created · one-time password</p>
          <p className="mt-1 font-mono text-sm font-semibold tracking-wide text-slate-900">Kite-4827-mopa</p>
          <p className="mt-1 text-xs text-slate-500">Must be changed at first sign-in</p>
        </div>
      </div>
    </Frame>
  );
}

function SetupVisual() {
  const items: Array<[string, boolean]> = [
    ["Academic year 2026-2027", true],
    ["13 classes · 26 sections", true],
    ["10 subjects", true],
    ["8 teachers assigned", true],
    ["412 students imported", true],
    ["SMS & WhatsApp switched on", false],
  ];
  const done = items.filter(([, d]) => d).length;
  return (
    <Frame title="School · Setup checklist">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-900">Getting started</p>
        <p className="text-xs font-medium text-slate-500 tabular-nums">
          {done} of {items.length} done
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="mt-4 space-y-2">
        {items.map(([t, d]) => (
          <li key={t} className="flex items-center gap-3 rounded-lg px-1 py-1.5 text-sm">
            {d ? <CircleCheck className="h-5 w-5 shrink-0 text-emerald-500" /> : <span className="h-5 w-5 shrink-0 rounded-full border-2 border-dashed border-slate-300" />}
            <span className={d ? "text-slate-500 line-through decoration-slate-300" : "font-medium text-slate-900"}>{t}</span>
            {!d && <span className="ml-auto rounded-md bg-brand-600 px-2 py-1 text-[11px] font-semibold text-white">Set up</span>}
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function DailyWorkVisual() {
  return (
    <Frame title="Add daily work">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-slate-200 px-3 py-2">
          <p className="text-slate-400">Date</p>
          <p className="font-medium text-slate-900">Sat, 5 Dec 2026</p>
        </div>
        <div className="rounded-lg border border-slate-200 px-3 py-2">
          <p className="text-slate-400">Class</p>
          <p className="font-medium text-slate-900">1st Class</p>
        </div>
      </div>
      <div className="mt-2 flex gap-1.5">
        {["A", "B", "C"].map((s, i) => (
          <span key={s} className={`rounded-full px-3 py-1 text-xs font-medium ${i < 2 ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-500"}`}>
            Section {s}
          </span>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {[
          ["Telugu", "Homework", "అ to అః, write 2 times."],
          ["English", "Homework", "Write A to Z, 2 times."],
          ["Maths", "Classwork", "Textbook page 25."],
        ].map(([sub, type, text]) => (
          <div key={sub} className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900">{sub}</p>
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{type}</span>
            </div>
            <p className="mt-0.5 font-indic text-xs text-slate-600">{text}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-500">
        <Paperclip className="h-3.5 w-3.5" /> worksheet-page25.pdf
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-sky-50 px-3 py-2.5 text-xs text-sky-800">
        <span>
          <b>62</b> students · <b>58</b> parents opted in
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white">
          <MousePointerClick className="h-3.5 w-3.5" /> Publish &amp; send
        </span>
      </div>
    </Frame>
  );
}

function DeliveryVisual() {
  const rows = [
    { name: "Aarav Reddy", ph: "214", ch: "WhatsApp", st: "Read", cls: "bg-brand-50 text-brand-700", icon: Eye },
    { name: "Diya Sharma", ph: "587", ch: "SMS", st: "Delivered", cls: "bg-emerald-50 text-emerald-700", icon: CheckCheck },
    { name: "Kabir Khan", ph: "999", ch: "SMS", st: "Retrying", cls: "bg-amber-50 text-amber-700", icon: RefreshCw },
    { name: "Ishita Rao", ph: "342", ch: "SMS", st: "Skipped · no consent", cls: "bg-slate-100 text-slate-600", icon: Ban },
    { name: "Vihaan Das", ph: "000", ch: "SMS", st: "Failed", cls: "bg-rose-50 text-rose-700", icon: XCircle },
  ];
  return (
    <Frame title="Delivery · 1st Class A">
      <div className="mb-4 grid grid-cols-4 gap-2 text-center">
        {[
          ["54", "Delivered", "text-emerald-600"],
          ["2", "Retrying", "text-amber-600"],
          ["4", "Skipped", "text-slate-500"],
          ["1", "Failed", "text-rose-600"],
        ].map(([v, l, c]) => (
          <div key={l} className="rounded-lg border border-slate-100 py-2">
            <p className={`text-lg font-bold tabular-nums ${c}`}>{v}</p>
            <p className="text-[10px] text-slate-500">{l}</p>
          </div>
        ))}
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center justify-between py-2.5">
            <div>
              <p className="text-sm font-medium text-slate-900">{r.name}</p>
              <p className="text-xs text-slate-400">{r.ch} · +91 98XXXXX{r.ph}</p>
            </div>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${r.cls}`}>
              <r.icon className="h-3 w-3" /> {r.st}
            </span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function ParentVisual() {
  return (
    <div className="relative mx-auto w-72">
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-tr from-emerald-100/70 via-teal-50 to-sky-100/60 blur-2xl" />
      <div className="rounded-[2.25rem] border-[7px] border-slate-900 bg-slate-900 shadow-2xl">
        <div className="overflow-hidden rounded-[1.75rem] bg-[#e9e3da]">
          <div className="flex items-center gap-2 bg-emerald-700 px-3 py-3 text-white">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-[10px] font-semibold">ABC</div>
            <div>
              <p className="text-xs font-semibold">ABC School</p>
              <p className="text-[10px] text-white/70">Business account</p>
            </div>
          </div>
          <div className="space-y-2 p-3 pb-6">
            <p className="mx-auto w-fit rounded-md bg-white/70 px-2 py-0.5 text-[10px] text-slate-500">Today</p>
            <div className="rounded-lg rounded-tl-none bg-white p-3 text-[11.5px] leading-relaxed text-slate-700 shadow-sm">
              <p>Dear Parent,</p>
              <p className="mt-1">
                Today&apos;s homework for <b>1st Class - Section A</b> (05-12-2026):
              </p>
              <p className="mt-1 font-indic">Telugu: అ to అః, write 2 times.</p>
              <p>English: Write A to Z, 2 times.</p>
              <p>Maths: Textbook page 25.</p>
              <p className="mt-1.5 truncate text-sky-600 underline">schoolconnect.in/f/x7Kp…</p>
              <p className="mt-1">Regards, ABC School.</p>
              <p className="mt-1 flex items-center justify-end gap-1 text-[9px] text-slate-400">
                4:05 pm <CheckCheck className="h-3 w-3 text-sky-500" />
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-white p-2 shadow-sm">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-rose-50 text-rose-600">
                <BookOpenCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-900">worksheet-page25.pdf</p>
                <p className="text-[10px] text-slate-500">Opens in the browser · no app</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TrackVisual() {
  const bars = [62, 80, 45, 90, 72, 30, 85];
  return (
    <Frame title="School · Dashboard">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Published today", "18", "text-sky-600"],
          ["Messages sent", "2,391", "text-emerald-600"],
          ["Failed", "4", "text-rose-600"],
        ].map(([l, v, c]) => (
          <div key={l} className="rounded-lg border border-slate-100 p-2.5">
            <p className="text-[10px] text-slate-500">{l}</p>
            <p className={`text-base font-bold tabular-nums ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-lg border border-slate-100 p-3">
        <p className="mb-2 text-[11px] font-medium text-slate-600">Parent messages · last 7 days</p>
        <div className="flex h-20 items-end gap-2">
          {bars.map((h, i) => (
            <div key={i} className="flex h-full flex-1 flex-col justify-end gap-0.5">
              <div className="rounded-t bg-amber-300" style={{ height: `${h * 0.08}%` }} />
              <div className="rounded-b bg-emerald-500" style={{ height: `${h * 0.9}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white">
          <RefreshCw className="h-3.5 w-3.5" /> Resend 4 failed
        </span>
        <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700">
          <Download className="h-3.5 w-3.5" /> Export CSV
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
        <Users className="h-3.5 w-3.5" /> Lakshmi Devi published 1st Class A · 4:04 pm
      </div>
    </Frame>
  );
}

function FeesVisual() {
  const rows = [
    { name: "Aarav Reddy", cls: "1st A", paid: "₹24,000", pending: "—", st: "Fully paid", tone: "bg-emerald-50 text-emerald-700" },
    { name: "Diya Sharma", cls: "1st A", paid: "₹12,000", pending: "₹12,500", st: "Partly paid", tone: "bg-amber-50 text-amber-700" },
    { name: "Kabir Khan", cls: "2nd B", paid: "₹0", pending: "₹22,000", st: "Not paid", tone: "bg-rose-50 text-rose-700" },
  ];
  return (
    <Frame title="School · Fees">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Total fees", "₹38.6L", "text-slate-900"],
          ["Paid", "₹29.1L", "text-emerald-600"],
          ["Pending", "₹9.5L", "text-amber-600"],
        ].map(([l, v, c]) => (
          <div key={l} className="rounded-lg border border-slate-100 p-2.5">
            <p className="text-[10px] text-slate-500">{l}</p>
            <p className={`text-base font-bold tabular-nums ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center justify-between py-2.5">
            <div>
              <p className="text-sm font-medium text-slate-900">{r.name}</p>
              <p className="text-xs text-slate-400">
                {r.cls} · paid {r.paid} · pending {r.pending}
              </p>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${r.tone}`}>{r.st}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl border border-dashed border-brand-200 bg-brand-50/50 p-3 text-xs">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-brand-800">Record payment · Diya Sharma</p>
          <p className="font-semibold tabular-nums text-slate-900">₹6,000</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {["Cash", "UPI", "Card", "Bank transfer", "Cheque"].map((m, i) => (
            <span key={m} className={`rounded-full px-2.5 py-0.5 font-medium ${i === 1 ? "bg-brand-600 text-white" : "bg-white text-slate-500 ring-1 ring-slate-200"}`}>
              {m}
            </span>
          ))}
        </div>
        <p className="mt-2 text-slate-500">Ref. UPI 4827 3391 · Recorded by Office</p>
      </div>
    </Frame>
  );
}

function BackupVisual() {
  const rows: Array<{ when: string; kind: string; size: string; dest: LucideIcon[] }> = [
    { when: "Today, 2:10 am", kind: "Automatic · full", size: "48 MB", dest: [CloudUpload, Mail] },
    { when: "Yesterday, 2:09 am", kind: "Automatic · full", size: "47 MB", dest: [CloudUpload] },
    { when: "16 Dec, 5:42 pm", kind: "Manual · data only", size: "3 MB", dest: [] },
  ];
  return (
    <Frame title="School · Backup & Restore">
      <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
        <ShieldCheck className="h-5 w-5 shrink-0" />
        <div>
          <p className="font-semibold">Automatic backup is on</p>
          <p className="opacity-80">Every 24 hours · last 7 kept · AES-256 encrypted</p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.when} className="flex items-center justify-between py-2.5">
            <div>
              <p className="text-sm font-medium text-slate-900">{r.when}</p>
              <p className="text-xs text-slate-400">
                {r.kind} · {r.size}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-slate-400">
              {r.dest.map((I, i) => (
                <I key={i} className="h-4 w-4" />
              ))}
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Verified</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-semibold">
        <span className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2 text-white">
          <DatabaseBackup className="h-3.5 w-3.5" /> Back up now
        </span>
        <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-slate-700">
          <ArchiveRestore className="h-3.5 w-3.5" /> Restore
        </span>
        <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-slate-700">
          <KeyRound className="h-3.5 w-3.5" /> Recovery key
        </span>
      </div>
    </Frame>
  );
}
