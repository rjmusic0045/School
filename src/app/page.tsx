import Link from "next/link";
import { Logo as BrandLogo } from "@/components/brand/Logo";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpenCheck,
  Building2,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  DatabaseBackup,
  FileSpreadsheet,
  IndianRupee,
  Languages,
  LayoutDashboard,
  MessageSquareText,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";

const features = [
  { icon: BookOpenCheck, title: "Daily work in one screen", text: "Homework and classwork for every subject in one form. Attach worksheets that parents open without an app." },
  { icon: BellRing, title: "Parents notified automatically", text: "One click sends SMS or WhatsApp to every parent, with live delivery tracking and automatic retries." },
  { icon: ShieldCheck, title: "Consent built in", text: "Messages only go to parents who have opted in. Opt-outs are respected instantly." },
  { icon: IndianRupee, title: "Fee management", text: "Fee items, activities and discounts per student. Record cash, UPI, card or cheque payments and see every due." },
  { icon: Languages, title: "Telugu, Hindi & English", text: "Write homework in any language. Unicode SMS parts are counted for you before sending." },
  { icon: FileSpreadsheet, title: "Excel import", text: "Bring every student and parent in from a spreadsheet, with row-by-row validation." },
  { icon: DatabaseBackup, title: "Encrypted daily backups", text: "Automatic backup every day, with copies to Google Drive or email and a safe one-click restore." },
  { icon: Building2, title: "Made for many schools", text: "Each school's data is fully isolated. Run one school or a whole group on one platform." },
];

const steps = [
  { icon: Users, title: "Set up your school", text: "Add classes, teachers and students, or import them from Excel in minutes." },
  { icon: BookOpenCheck, title: "Teachers post the day's work", text: "Pick the class and sections, write the work per subject, attach worksheets." },
  { icon: Send, title: "Parents get it instantly", text: "SMS or WhatsApp goes out to every consenting parent. Track delivery live." },
];

const plans = [
  {
    name: "Pilot",
    price: "Free",
    period: "for 30 days",
    text: "Try SchoolConnect with one school and see parents respond.",
    features: ["All features included", "Mock messaging for testing", "Email support"],
    cta: "Start free pilot",
  },
  {
    name: "School",
    price: "Per student",
    period: "billed yearly",
    text: "Everything a single school needs to keep every parent informed.",
    features: ["Unlimited teachers & classes", "SMS (DLT) & WhatsApp", "Fee management & daily backups", "Delivery reports & CSV export", "Priority support"],
    cta: "Register your school",
    featured: true,
  },
  {
    name: "Group",
    price: "Custom",
    period: "for school chains",
    text: "Run many campuses with central oversight and onboarding help.",
    features: ["Multiple schools, one platform", "Dedicated onboarding", "Custom message templates", "SLA & account manager"],
    cta: "Talk to us",
  },
];

const faqs = [
  { q: "Do parents need to install an app?", a: "No. Parents receive a normal SMS or WhatsApp message. Attachments open in the browser from a secure link." },
  { q: "Is it compliant with Indian SMS (DLT) rules?", a: "Yes. You add your DLT Entity ID, sender ID and approved template IDs in Settings, and every SMS uses the approved template." },
  { q: "What if a message fails?", a: "SchoolConnect retries automatically with backoff. Admins see every failure with its reason and can resend failed messages without duplicating delivered ones." },
  { q: "Can teachers see parents' phone numbers?", a: "No. Teachers only see their own sections, and phone numbers are masked for them and in exports." },
  { q: "Can we try it before going live?", a: "Yes. Messaging runs in a safe mock mode until you connect your SMS gateway or WhatsApp Business account." },
];

function Logo() {
  return (
    <Link href="/" aria-label="SchoolConnect home">
      <BrandLogo markClassName="shadow-lg shadow-brand-600/25 rounded-xl" />
    </Link>
  );
}

/** Static product preview for the hero: a slice of the dashboard plus the parent's phone. */
function ProductPreview() {
  const bars = [62, 80, 45, 90, 72, 30, 85];
  return (
    <div className="relative mx-auto mt-16 max-w-5xl">
      <div className="absolute -inset-x-10 -top-10 -bottom-10 -z-10 rounded-[3rem] bg-gradient-to-tr from-brand-200/50 via-violet-200/40 to-sky-200/40 blur-3xl" />
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10">
        <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <span className="h-3 w-3 rounded-full bg-rose-300" />
          <span className="h-3 w-3 rounded-full bg-amber-300" />
          <span className="h-3 w-3 rounded-full bg-emerald-300" />
          <span className="ml-3 rounded-md bg-white px-3 py-1 text-xs text-slate-400 ring-1 ring-slate-200">app.schoolconnect.in/school</span>
        </div>
        <div className="flex">
          <div className="hidden w-48 shrink-0 space-y-1 bg-slate-950 p-3 sm:block">
            {[
              [LayoutDashboard, "Dashboard", true],
              [BookOpenCheck, "Daily Work"],
              [Users, "Students"],
              [MessageSquareText, "Parent Messages"],
              [IndianRupee, "Fees"],
              [BarChart3, "Reports"],
            ].map(([Icon, label, active]) => {
              const I = Icon as typeof LayoutDashboard;
              return (
                <div key={label as string} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${active ? "bg-white/10 text-white" : "text-slate-400"}`}>
                  <I className="h-4 w-4" /> {label as string}
                </div>
              );
            })}
          </div>
          <div className="flex-1 p-5 text-left">
            <p className="text-sm font-semibold text-slate-900">Good morning, Lakshmi</p>
            <p className="text-xs text-slate-500">Wednesday, 2 Dec 2026</p>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { l: "Students", v: "1,248", c: "text-brand-600 bg-brand-50", Icon: Users },
                { l: "Published today", v: "18", c: "text-sky-600 bg-sky-50", Icon: BookOpenCheck },
                { l: "Messages sent", v: "2,391", c: "text-emerald-600 bg-emerald-50", Icon: Send },
                { l: "Failed", v: "4", c: "text-rose-600 bg-rose-50", Icon: CircleAlert },
              ].map(({ l, v, c, Icon }) => (
                <div key={l} className="rounded-xl border border-slate-100 p-3">
                  <div className={`mb-2 grid h-6 w-6 place-items-center rounded-lg ${c}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </div>
                  <p className="text-[11px] text-slate-500">{l}</p>
                  <p className="text-lg font-semibold tabular-nums text-slate-900">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-slate-100 p-4">
              <p className="mb-3 text-xs font-medium text-slate-700">Parent notifications · last 7 days</p>
              <div className="flex h-24 items-end gap-3">
                {bars.map((h, i) => (
                  <div key={i} className="flex flex-1 flex-col justify-end gap-0.5" style={{ height: "100%" }}>
                    <div className="rounded-t bg-amber-300" style={{ height: `${h * 0.08}%` }} />
                    <div className="rounded-b bg-emerald-500" style={{ height: `${h * 0.9}%` }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -bottom-10 -right-2 hidden w-64 rounded-[2rem] border-[6px] border-slate-900 bg-slate-900 shadow-2xl md:block lg:-right-10">
        <div className="overflow-hidden rounded-[1.6rem] bg-[#e9e3da]">
          <div className="flex items-center gap-2 bg-emerald-700 px-3 py-2.5 text-white">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-[10px] font-semibold">ABC</div>
            <div>
              <p className="text-xs font-semibold">ABC School</p>
              <p className="text-[10px] text-white/70">Business account</p>
            </div>
          </div>
          <div className="space-y-2 p-3">
            <div className="rounded-lg rounded-tl-none bg-white p-2.5 text-left text-[11px] leading-relaxed text-slate-700 shadow-sm">
              <p className="font-semibold text-slate-900">Today&apos;s homework · 1st Class A</p>
              <p className="mt-1 font-indic">Telugu: అ to అః, 2 times.</p>
              <p>English: Write A to Z, 2 times.</p>
              <p>Maths: Textbook page 25.</p>
              <p className="mt-1.5 flex items-center justify-end gap-1 text-[9px] text-slate-400">
                4:05 pm <CheckCheck className="h-3 w-3 text-sky-500" />
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200/60 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <Link href="/how-it-works" className="hover:text-slate-900">How it works</Link>
            <a href="#pricing" className="hover:text-slate-900">Pricing</a>
            <a href="#faq" className="hover:text-slate-900">FAQ</a>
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

      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 via-white to-white">
        <div className="absolute inset-0 -z-0 bg-[radial-gradient(circle_at_1px_1px,rgb(99_102_241/0.12)_1px,transparent_0)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
        <div className="relative mx-auto max-w-6xl px-4 pb-28 pt-16 text-center sm:px-6 sm:pt-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1 text-xs font-medium text-brand-700 shadow-sm">
            <CheckCircle2 className="h-3.5 w-3.5" /> SMS (DLT-ready) &amp; WhatsApp Business Platform
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
            Tell every parent today&apos;s homework,{" "}
            <span className="bg-gradient-to-r from-brand-600 to-violet-600 bg-clip-text text-transparent">in one click.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
            SchoolConnect helps schools publish daily homework and classwork and automatically notifies parents by SMS or WhatsApp. No more calling or messaging each parent.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="group inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700">
              Register your school <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </Link>
            <Link href="/login" className="rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
              Sign in to your account
            </Link>
          </div>
          <p className="mt-4 text-xs text-slate-500">Free 30-day pilot · No credit card · Set up in an afternoon</p>
          <ProductPreview />
        </div>
      </section>

      <section className="border-y border-slate-100 bg-slate-50/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 lg:grid-cols-4">
          {[
            ["1 click", "to notify a whole class"],
            ["2 channels", "SMS and WhatsApp"],
            ["4 retries", "automatic, with backoff"],
            ["0 duplicates", "even on resend"],
          ].map(([v, l]) => (
            <div key={v} className="text-center">
              <p className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{v}</p>
              <p className="mt-1 text-sm text-slate-500">{l}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Features</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Everything between the classroom and the parent&apos;s phone</h2>
          <p className="mt-4 text-slate-600">Built for Indian schools: regional languages, DLT-compliant SMS, and the official WhatsApp Business Platform.</p>
        </div>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-xl hover:shadow-brand-600/5">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-violet-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="scroll-mt-20 bg-slate-950 py-24 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">How it works</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">From whiteboard to every parent in three steps</h2>
          </div>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.title} className="relative rounded-2xl border border-white/10 bg-white/5 p-6">
                <span className="absolute right-5 top-5 text-5xl font-bold text-white/5">0{i + 1}</span>
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500">
                  <s.icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link href="/how-it-works" className="group inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">
              See the complete workflow <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Pricing</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Simple plans that grow with your school</h2>
          <p className="mt-4 text-slate-600">SMS and WhatsApp charges are billed by your provider at their rates.</p>
        </div>
        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={
                p.featured
                  ? "relative rounded-2xl bg-gradient-to-b from-brand-600 to-violet-700 p-8 text-white shadow-2xl shadow-brand-600/30 lg:-my-4 lg:py-12"
                  : "rounded-2xl border border-slate-200 bg-white p-8"
              }
            >
              {p.featured && <span className="absolute right-6 top-6 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">Most popular</span>}
              <h3 className={p.featured ? "font-semibold" : "font-semibold text-slate-900"}>{p.name}</h3>
              <p className={p.featured ? "mt-1 text-sm text-white/80" : "mt-1 text-sm text-slate-500"}>{p.text}</p>
              <p className="mt-6">
                <span className={p.featured ? "text-4xl font-bold" : "text-4xl font-bold text-slate-900"}>{p.price}</span>
                <span className={p.featured ? "ml-2 text-sm text-white/70" : "ml-2 text-sm text-slate-500"}>{p.period}</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className={p.featured ? "mt-0.5 h-4 w-4 shrink-0 text-white" : "mt-0.5 h-4 w-4 shrink-0 text-brand-600"} />
                    <span className={p.featured ? "text-white/90" : "text-slate-600"}>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className={
                  p.featured
                    ? "mt-8 block rounded-xl bg-white py-3 text-center text-sm font-semibold text-brand-700 hover:bg-brand-50"
                    : "mt-8 block rounded-xl border border-slate-200 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
                }
              >
                {p.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="scroll-mt-20 border-t border-slate-100 bg-slate-50/60 py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">Frequently asked questions</h2>
          <div className="mt-10 space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-xl border border-slate-200 bg-white px-5 py-4 open:shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-slate-900">
                  {f.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-slate-950 px-6 py-14 text-center sm:px-12">
          <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-brand-600/40 blur-3xl" />
          <div className="absolute -bottom-24 -right-10 h-72 w-72 rounded-full bg-violet-600/30 blur-3xl" />
          <div className="relative">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Ready to reach every parent, every day?</h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-300">Register your school today. We&apos;ll approve your account and you can publish your first homework this afternoon.</p>
            <Link href="/register" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-100">
              Register your school <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <Logo />
          <p>© {new Date().getFullYear()} SchoolConnect. Daily homework, delivered.</p>
          <div className="flex gap-5">
            <Link href="/how-it-works" className="hover:text-slate-900">How it works</Link>
            <Link href="/login" className="hover:text-slate-900">Sign in</Link>
            <Link href="/register" className="hover:text-slate-900">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
