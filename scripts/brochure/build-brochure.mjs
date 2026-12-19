/**
 * Builds the client-facing SchoolConnect product brochure.
 *
 *   node scripts/brochure/build-brochure.mjs
 *
 * Writes docs/brochure/SchoolConnect-Brochure.html and prints it to
 * docs/brochure/SchoolConnect-Brochure.pdf with headless Edge or Chrome.
 * Edit CONTACT below before sending it to a client.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as L from "lucide-react";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CONTACT = {
  name: "SchoolConnect Sales",
  phone: "+91 XXXXX XXXXX",
  email: "sales@your-domain.in",
  web: "your-domain.in",
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "docs/brochure");
const htmlPath = resolve(outDir, "SchoolConnect-Brochure.html");
const pdfPath = resolve(outDir, "SchoolConnect-Brochure.pdf");

/** Lucide icon as inline SVG. */
const i = (name, size = 18, extra = {}) => renderToStaticMarkup(createElement(L[name], { size, strokeWidth: 2, ...extra }));

let logoN = 0;
const logo = (size = 40) => { const id = `lg${++logoN}`; return `
<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
  <rect width="64" height="64" rx="16" fill="url(#${id})"/>
  <path d="M22 15h20a8 8 0 0 1 8 8v11a8 8 0 0 1-8 8H30l-8 7v-7a8 8 0 0 1-8-8V23a8 8 0 0 1 8-8Z" fill="#fff"/>
  <path d="M31.25 24.2c-2.9-1.9-6.6-2.4-9.75-1.5v11.2c3.15-.9 6.85-.4 9.75 1.5Z" fill="#4f46e5"/>
  <path d="M32.75 24.2c2.9-1.9 6.6-2.4 9.75-1.5v11.2c-3.15-.9-6.85-.4-9.75 1.5Z" fill="#7c3aed"/>
</svg>`; };

const wordmark = (dark = false) => `<span class="wm ${dark ? "dark" : ""}">${logo(34)}<span>School<b>Connect</b></span></span>`;

const ROLE = {
  platform: { label: "Platform team", icon: "ShieldCheck", c: "#7c3aed", bg: "#f5f3ff" },
  admin: { label: "School admin", icon: "Building2", c: "#4f46e5", bg: "#eef2ff" },
  teacher: { label: "Teacher", icon: "GraduationCap", c: "#0284c7", bg: "#f0f9ff" },
  parent: { label: "Parent", icon: "Smartphone", c: "#059669", bg: "#ecfdf5" },
  system: { label: "Automatic", icon: "RefreshCw", c: "#d97706", bg: "#fffbeb" },
};
const chip = (r) => `<span class="chip" style="color:${ROLE[r].c};background:${ROLE[r].bg};border-color:${ROLE[r].c}33">${i(ROLE[r].icon, 11)}${ROLE[r].label}</span>`;

let pageNo = 0;
const footer = () => `<div class="foot"><span>${wordmark()}</span><span>${CONTACT.web} · ${CONTACT.email}</span><span class="pn">${String(++pageNo).padStart(2, "0")}</span></div>`;

const frame = (title, body) => `<div class="frame"><div class="fbar"><i style="background:#fda4af"></i><i style="background:#fcd34d"></i><i style="background:#6ee7b7"></i><span>${title}</span></div><div class="fbody">${body}</div></div>`;

const phone = () => `
<div class="phone"><div class="screen">
  <div class="wa-top"><div class="av">ABC</div><div><b>ABC School</b><small>Business account</small></div></div>
  <div class="wa-body">
    <p class="today">Today</p>
    <div class="bubble">
      <p>Dear Parent,</p>
      <p>Today's homework for <b>1st Class – Section A</b> (05-12-2026):</p>
      <p class="te">Telugu: అ to అః, write 2 times.</p>
      <p>English: Write A to Z, 2 times.</p>
      <p>Maths: Textbook page 25.</p>
      <p class="lnk">schoolconnect.in/f/x7Kp…</p>
      <p>Regards, ABC School.</p>
      <p class="tick">4:05 pm ${i("CheckCheck", 11, { color: "#0ea5e9" })}</p>
    </div>
    <div class="att"><span>${i("FileText", 14, { color: "#e11d48" })}</span><div><b>worksheet-page25.pdf</b><small>Opens in the browser · no app</small></div></div>
  </div>
</div></div>`;

const card = (icon, title, text, color = "#4f46e5", badge = "") => `
<div class="card"><div class="ci" style="color:${color};background:${color}14">${i(icon, 18)}</div><div><h4>${title}${badge}</h4><p>${text}</p></div></div>`;

const NEW = `<span class="new">NEW</span>`;

/* ─── Pages ───────────────────────────────────────────────────────────── */

const cover = `
<section class="page cover">
  <div class="glow g1"></div><div class="glow g2"></div>
  <div class="cv-top">${wordmark(true)}<span class="eyebrow-d">Product brochure · 2026–27</span></div>
  <div class="cv-main">
    <div class="cv-text">
      <p class="eyebrow-d">The school-to-parent platform</p>
      <h1>Every parent informed.<br/>Every rupee tracked.<br/><span>Every record safe.</span></h1>
      <p class="lead-d">SchoolConnect sends each day's homework to parents by SMS and WhatsApp, keeps the school's fee accounts, and backs up all school data automatically, from one simple web app.</p>
      <div class="pills">
        <span>${i("MessageCircle", 14)} Daily work to parents</span>
        <span>${i("IndianRupee", 14)} Fee management</span>
        <span>${i("DatabaseBackup", 14)} Encrypted backups</span>
      </div>
    </div>
    <div class="cv-phone">${phone()}</div>
  </div>
  <div class="cv-strip">
    ${[
      ["Smartphone", "No app for parents", "Plain SMS or WhatsApp"],
      ["Languages", "Telugu · Hindi · English", "Unicode, counted for you"],
      ["BadgeCheck", "DLT & WhatsApp ready", "Official, compliant channels"],
      ["Rocket", "Live in days", "Excel import & quick setup"],
    ]
      .map(([ic, t, s]) => `<div>${i(ic, 20)}<b>${t}</b><small>${s}</small></div>`)
      .join("")}
  </div>
</section>`;

const why = `
<section class="page">
  <p class="eyebrow">Why SchoolConnect</p>
  <h2>One place for the three jobs every school office does daily</h2>
  <p class="lead">Telling parents what was taught, collecting fees, and keeping records safe. Most schools still juggle diaries, WhatsApp groups, paper registers and one office computer. SchoolConnect replaces all of it.</p>

  <table class="ps">
    <thead><tr><th>Today, without SchoolConnect</th><th></th><th>With SchoolConnect</th></tr></thead>
    <tbody>
      ${[
        ["Homework diaries get lost or are never checked by parents.", "Homework reaches every parent's phone the same afternoon, per subject, with worksheets attached."],
        ["Class WhatsApp groups are noisy and expose every parent's number.", "One-to-one messages from the school's official sender. Numbers are masked, even for teachers."],
        ["Nobody knows which parents actually received a message.", "Live status per student: Sent, Delivered, Read, Failed, with automatic retries."],
        ["Fee registers on paper; pending dues found at year-end.", "Every student's fee, payments and dues on screen, filterable by class and status."],
        ["All data sits on one office PC with no copy.", "Encrypted backup every day, with copies to Google Drive or email."],
      ]
        .map(([a, b]) => `<tr><td><span class="x">${i("X", 13)}</span>${a}</td><td class="arr">${i("ArrowRight", 16)}</td><td><span class="ok">${i("Check", 13)}</span>${b}</td></tr>`)
        .join("")}
    </tbody>
  </table>

  <h3 class="sec">What's included</h3>
  <div class="grid3">
    ${card("BookOpenCheck", "Daily work", "Homework and classwork for every subject in one form, with attachments and a preview of the exact message.", "#0284c7")}
    ${card("BellRing", "Parent notifications", "SMS (TRAI DLT) and WhatsApp Business. Consent-based, never duplicated, retried automatically.", "#059669")}
    ${card("Users", "Students & parents", "Add one by one or import from Excel with row-by-row checks. Guardians, consent and alternate numbers.", "#4f46e5")}
    ${card("IndianRupee", "Fee management", "Fee items, activities, discounts, payments by cash, UPI, card, transfer or cheque, and pending dues.", "#7c3aed", NEW)}
    ${card("DatabaseBackup", "Backup & restore", "Automatic encrypted daily backup, Google Drive and email copies, safe one-click restore.", "#d97706", NEW)}
    ${card("BarChart3", "Dashboard & reports", "Today's work, messages and failures, a 7-day trend, message history, CSV export and activity log.", "#e11d48")}
  </div>
  ${footer()}
</section>`;

const phases = [
  ["platform", "UserPlus", "The school joins", "The school registers online. Our team verifies it, switches it on and issues the first admin login, who sets a new password at first sign-in.", "admin"],
  ["admin", "Settings", "The school is set up", "Academic year, Nursery–10th with sections and common subjects in one click, teachers with their classes and subjects, students from Excel, SMS/WhatsApp settings."],
  ["teacher", "PenLine", "A teacher posts the day's work", "Date, class and one or more sections; homework or classwork per subject in any language; worksheets attached; exact message previewed; one-click publish."],
  ["system", "Send", "Messages go out automatically", "Only to consenting parents on enabled channels. Skips are recorded with a reason; network failures are retried after 1, 5, 15 and 60 minutes."],
  ["parent", "Smartphone", "The parent receives it", "A normal SMS or WhatsApp signed with the school's name. Attachments open from a secure, expiring link. No app or password."],
  ["admin", "BarChart3", "The school follows up", "Dashboard and live delivery per student. Resend only the failed messages, export a CSV report, review the activity log."],
  ["admin", "IndianRupee", "Fees are collected and tracked", "Fee items, activities and discounts per student; payments recorded with method and reference; dues visible by class.", null, true],
  ["system", "DatabaseBackup", "Data is backed up every day", "An encrypted full backup every 24 hours, with optional copies to Google Drive or email, and a safe restore whenever needed.", "admin", true],
];

const workflow = `
<section class="page">
  <p class="eyebrow">How it works</p>
  <h2>From the classroom to every parent's phone, and the office behind it</h2>
  <p class="lead">Five people, one smooth flow. Each step shows who does it; steps marked Automatic need nobody at all.</p>
  <div class="legend">${Object.keys(ROLE).map(chip).join("")}</div>
  <ol class="tl">
    ${phases
      .map(
        ([r, ic, t, d, also, isNew], n) => `
      <li>
        <div class="tn" style="background:linear-gradient(135deg, ${ROLE[r].c}, ${ROLE[r].c}cc)">${i(ic, 18, { color: "#fff" })}<span>${n + 1}</span></div>
        <div class="tc">
          <div class="th"><h4>${t}${isNew ? NEW : ""}</h4><div>${chip(r)}${also ? chip(also) : ""}</div></div>
          <p>${d}</p>
        </div>
      </li>`,
      )
      .join("")}
  </ol>
  ${footer()}
</section>`;

const dailyWork = `
<section class="page">
  <p class="eyebrow">Core module · Daily work to parents</p>
  <h2>Post once. Every parent knows by evening.</h2>
  <p class="lead">One short form covers every subject. Teachers only see the classes and subjects they are assigned to, and every message can be checked before it goes.</p>
  <div class="split">
    <div>
      ${card("CalendarDays", "Several sections at once", "Pick the date, class and one or more sections. Add a row for each subject.", "#0284c7")}
      ${card("Languages", "Any language", "Write in English, Telugu or Hindi. Unicode SMS parts are counted before sending.", "#0284c7")}
      ${card("Paperclip", "Worksheets & photos", "PDF, image or Word files up to 10 MB. Parents open them from a secure link.", "#0284c7")}
      ${card("Eye", "Preview the exact message", "See the SMS/WhatsApp text, how many parents get it, and the SMS length.", "#0284c7")}
      ${card("ShieldCheck", "Sent exactly once", "Double-clicks, resends and siblings sharing one number never repeat a message.", "#0284c7")}
    </div>
    <div>
      ${frame(
        "Add daily work",
        `<div class="row2"><div class="fld"><small>Date</small><b>Sat, 5 Dec 2026</b></div><div class="fld"><small>Class</small><b>1st Class</b></div></div>
         <div class="secs"><span class="on">Section A</span><span class="on">Section B</span><span>Section C</span></div>
         ${[
           ["Telugu", "Homework", "అ to అః, write 2 times."],
           ["English", "Homework", "Write A to Z, 2 times."],
           ["Maths", "Classwork", "Textbook page 25."],
         ]
           .map(([s, t, x]) => `<div class="subj"><div><b>${s}</b><small>${t}</small></div><p class="te">${x}</p></div>`)
           .join("")}
         <div class="pub"><span><b>62</b> students · <b>58</b> parents opted in</span><span class="btn">${i("MousePointerClick", 12)} Publish &amp; send</span></div>`,
      )}
    </div>
  </div>
  <h3 class="sec">The life of every message</h3>
  <div class="flow">
    ${[
      ["Clock", "Queued", "Waiting to be sent", "#475569", "#f1f5f9"],
      ["Send", "Sent", "Handed to the network", "#0369a1", "#f0f9ff"],
      ["CheckCheck", "Delivered", "Reached the phone", "#047857", "#ecfdf5"],
      ["Eye", "Read", "Opened (WhatsApp)", "#4338ca", "#eef2ff"],
    ]
      .map(([ic, t, s, c, bg], n, a) => `<div class="st" style="color:${c};background:${bg}">${i(ic, 16)}<div><b>${t}</b><small>${s}</small></div></div>${n < a.length - 1 ? `<span class="fa">${i("ChevronRight", 16)}</span>` : ""}`)
      .join("")}
  </div>
  <div class="row2 gap">
    <div class="note amber"><b>${i("RefreshCw", 14)} Network problem? Retried automatically</b><p>After 1 min, 5 min, 15 min and 1 hour. If every try fails it is marked Failed with the reason, and the admin can resend only those.</p></div>
    <div class="note"><b>${i("Ban", 14)} Skipped on purpose, with a reason</b><p>No consent yet or withdrawn · channel switched off for the school or parent · a sibling's message already went to the same number.</p></div>
  </div>
  ${footer()}
</section>`;

const fees = `
<section class="page">
  <p class="eyebrow">New module · Fee management ${NEW}</p>
  <h2>Know who has paid, who hasn't, and why, at a glance</h2>
  <p class="lead">Every student's fee for the year sits right next to their profile. The office records payments as they come in, and the totals and dues update instantly.</p>
  <div class="split">
    <div>
      ${card("ListChecks", "Fee items & activities", "School fee items plus optional activities a student opts into, such as dance, swimming or transport.", "#7c3aed")}
      ${card("BadgePercent", "Discounts", "A discount per student, for siblings, staff wards or scholarships. Totals recalculate automatically.", "#7c3aed")}
      ${card("Wallet", "Every payment method", "Cash, UPI, card, bank transfer or cheque, with date, reference number and note.", "#7c3aed")}
      ${card("ShieldAlert", "No over-collection", "A payment can never be more than what is still pending for that student.", "#7c3aed")}
      ${card("Undo2", "Cancel, never delete", "A wrong entry is cancelled with a reason and who did it, so the history stays complete for audits.", "#7c3aed")}
      ${card("Filter", "Dues by class & status", "Totals for fees, paid and pending. Filter by class, section and Fully paid, Partly paid or Not paid.", "#7c3aed")}
    </div>
    <div>
      ${frame(
        "School · Fees",
        `<div class="kpis"><div><small>Total fees</small><b>₹38.6L</b></div><div><small>Paid</small><b class="g">₹29.1L</b></div><div><small>Pending</small><b class="a">₹9.5L</b><small>84 students</small></div></div>
         <ul class="list">
           ${[
             ["Aarav Reddy", "1st A", "₹24,000", "—", "Fully paid", "g"],
             ["Diya Sharma", "1st A", "₹12,000", "₹12,500", "Partly paid", "a"],
             ["Kabir Khan", "2nd B", "₹0", "₹22,000", "Not paid", "r"],
             ["Ishita Rao", "3rd A", "₹18,000", "₹4,000", "Partly paid", "a"],
           ]
             .map(([n, c, p, d, s, t]) => `<li><div><b>${n}</b><small>${c} · paid ${p} · pending ${d}</small></div><span class="tag ${t}">${s}</span></li>`)
             .join("")}
         </ul>
         <div class="pay"><div class="ph"><b>Record payment · Diya Sharma</b><b>₹6,000</b></div>
           <div class="secs sm">${["Cash", "UPI", "Card", "Bank transfer", "Cheque"].map((m, n) => `<span class="${n === 1 ? "on v" : ""}">${m}</span>`).join("")}</div>
           <small>Ref. UPI 4827 3391 · Recorded by Office · 18 Dec 2026</small></div>`,
      )}
      <div class="note v">
        <b>${i("Lock", 14)} The right people see the right numbers</b>
        <p>Only school admins see amounts and payment history. Teachers see a student's activities, never the money. Every payment and cancellation is written to the activity log.</p>
      </div>
    </div>
  </div>
  <h3 class="sec">How a payment flows</h3>
  <div class="steps4 v">
    ${[
      ["IndianRupee", "Fee is set", "Items, activities and discount give the year's total when the student is added or later."],
      ["Receipt", "Payment recorded", "Amount, date, method and reference. The office sees the new balance at once."],
      ["Tag", "Status updates", "Not paid, Partly paid or Fully paid, on the student page and the fees list."],
      ["History", "Logged for audit", "Who recorded or cancelled it and when, in the payment history and activity log."],
    ]
      .map(([ic, t, d], n) => `<div><span class="sn">${n + 1}</span>${i(ic, 18, { color: "#7c3aed" })}<b>${t}</b><p>${d}</p></div>`)
      .join("")}
  </div>
  ${footer()}
</section>`;

const backup = `
<section class="page">
  <p class="eyebrow">New module · Backup &amp; restore ${NEW}</p>
  <h2>Your school's data, backed up every day, without anyone remembering to</h2>
  <p class="lead">SchoolConnect takes an encrypted backup of the whole school every 24 hours. Copies can go to the school's own Google Drive or inbox, and a restore takes a few clicks.</p>
  <div class="split">
    <div>
      ${card("DatabaseBackup", "Automatic daily backup", "Students, parents, consent, fees, daily work, parent messages, templates, activity log and uploaded files. The last 7 are kept.", "#d97706")}
      ${card("FileLock2", "AES-256 encrypted", "Each school has its own key. A downloadable recovery key opens the backups even on a new server.", "#d97706")}
      ${card("CloudUpload", "Google Drive copy", "Uploads go to the school's own Drive. The app can only see files it created itself.", "#d97706")}
      ${card("Mail", "Email copy", "Sent through the school's own email (Gmail, Outlook…). Large backups switch to a data-only copy.", "#d97706")}
      ${card("BadgeCheck", "Verify anytime", "One click checks the checksum, decrypts and inspects a backup, so you know it will restore.", "#d97706")}
    </div>
    <div>
      ${frame(
        "School · Backup & Restore",
        `<div class="okbar">${i("ShieldCheck", 18)}<div><b>Automatic backup is on</b><small>Every 24 hours · last 7 kept · AES-256 encrypted</small></div></div>
         <ul class="list">
           ${[
             ["Today, 2:10 am", "Automatic · full · 48 MB", ["CloudUpload", "Mail"]],
             ["Yesterday, 2:09 am", "Automatic · full · 47 MB", ["CloudUpload"]],
             ["16 Dec, 5:42 pm", "Manual · data only · 3 MB", []],
           ]
             .map(([w, k, d]) => `<li><div><b>${w}</b><small>${k}</small></div><span class="ico">${d.map((x) => i(x, 14)).join("")}<span class="tag g">Verified</span></span></li>`)
             .join("")}
         </ul>
         <div class="btns"><span class="dk">${i("DatabaseBackup", 12)} Back up now</span><span>${i("ArchiveRestore", 12)} Restore</span><span>${i("KeyRound", 12)} Recovery key</span></div>`,
      )}
    </div>
  </div>
  <h3 class="sec">A restore that can't make things worse</h3>
  <div class="steps4">
    ${[
      ["SearchCheck", "Checks first", "Only valid tables, and every record must belong to this school. Otherwise nothing changes."],
      ["Save", "Safety copy", "A full backup of today's data is taken before anything is replaced."],
      ["Layers", "All or nothing", "Data is replaced in one step. If anything fails, the safety copy is put back."],
      ["BellOff", "No repeat messages", "Old queued parent messages are never re-sent after a restore."],
    ]
      .map(([ic, t, d], n) => `<div><span class="sn">${n + 1}</span>${i(ic, 18, { color: "#d97706" })}<b>${t}</b><p>${d}</p></div>`)
      .join("")}
  </div>
  ${footer()}
</section>`;

const trust = `
<section class="page">
  <p class="eyebrow">Roles, privacy &amp; compliance</p>
  <h2>Everyone sees only what they need</h2>
  <table class="roles">
    <thead><tr><th>What they can do</th><th>${chip("platform")}</th><th>${chip("admin")}</th><th>${chip("teacher")}</th><th>${chip("parent")}</th></tr></thead>
    <tbody>
      ${[
        ["Approve, suspend or reactivate schools", 1, 0, 0, 0],
        ["Classes, subjects, teachers and assignments", 0, 1, "view", 0],
        ["Students, parents, consent, Excel import", 0, 1, "own classes, masked numbers", 0],
        ["Post and publish daily work", 0, 1, "own classes & subjects", 0],
        ["Fees, payments and dues", 0, 1, "activities only", 0],
        ["Message history, resend failed, CSV export", 0, 1, "own work", 0],
        ["Backup, restore, recovery key", 0, 1, 0, 0],
        ["Receive work and attachments, give or withdraw consent", 0, 0, 0, 1],
      ]
        .map(([t, ...c]) => `<tr><td>${t}</td>${c.map((v) => `<td>${v === 1 ? `<span class="yes">${i("Check", 13)}</span>` : v ? `<small>${v}</small>` : `<span class="no">–</span>`}</td>`).join("")}</tr>`)
        .join("")}
    </tbody>
  </table>
  <h3 class="sec">Safe by default</h3>
  <div class="grid3 tight">
    ${[
      ["Building2", "Each school's data is separate", "Checked at three layers: login, every query, and every stored file."],
      ["UserCheck", "Consent first", "Parents are only messaged after their consent is recorded; withdrawal stops messages at once."],
      ["Lock", "Phone numbers protected", "Teachers, history and exports show masked numbers like +91 98XXXXX123."],
      ["CheckCheck", "Never a duplicate", "Publish and resend are built so the same parent never gets the same message twice."],
      ["History", "Full activity log", "Sign-ins, changes, consent, publishing, payments, backups and exports are recorded."],
      ["KeyRound", "Strong sign-in", "Hashed passwords, sign-in rate limits, and a password change signs out every other session."],
    ]
      .map(([ic, t, d]) => card(ic, t, d, "#4f46e5"))
      .join("")}
  </div>
  <h3 class="sec">Official, compliant channels</h3>
  <div class="row3">
    <div class="note"><b>${i("MessageSquareText", 14)} SMS under TRAI DLT</b><p>Your Entity ID, 6-letter Sender ID and approved templates are entered once; every SMS uses the approved template. Works with MSG91, Gupshup, Kaleyra and other gateways.</p></div>
    <div class="note"><b>${i("MessageCircle", 14)} WhatsApp Business Platform</b><p>Meta's official Cloud API with an approved Utility template, delivery and read receipts, and the school's own verified number.</p></div>
    <div class="note"><b>${i("FlaskConical", 14)} Safe trial mode</b><p>Until your SMS gateway or WhatsApp account is connected, messaging runs in a test mode where nothing is ever sent.</p></div>
  </div>
  ${footer()}
</section>`;

const start = `
<section class="page">
  <p class="eyebrow">Getting started</p>
  <h2>From sign-up to parents' phones in days, not months</h2>
  <div class="onb">
    ${[
      ["Day 1", "Register & approve", "The school registers online; we verify and switch it on. The admin signs in and sets a password."],
      ["Day 1–2", "Set up & import", "Quick setup creates classes, sections and subjects. Teachers are added; students and parents come in from Excel."],
      ["Day 2–3", "Try it safely", "Teachers post real homework in trial mode. Preview every message; nothing reaches parents yet."],
      ["Go live", "Connect channels", "Add DLT details and the WhatsApp template once approved by the operator and Meta, then switch on."],
    ]
      .map(([d, t, x]) => `<div><span class="day">${d}</span><b>${t}</b><p>${x}</p></div>`)
      .join("")}
  </div>
  <h3 class="sec">Plans</h3>
  <div class="plans">
    <div class="plan"><h4>Pilot</h4><p class="price">Free</p><small>for 30 days</small><p>Try SchoolConnect with one school and see parents respond.</p><ul><li>All features included</li><li>Trial messaging mode</li><li>Email support</li></ul></div>
    <div class="plan feat"><span class="pop">Most popular</span><h4>School</h4><p class="price">Per student</p><small>billed yearly</small><p>Everything one school needs to keep every parent informed.</p><ul><li>Unlimited teachers &amp; classes</li><li>SMS (DLT) &amp; WhatsApp</li><li>Fees and daily backups</li><li>Delivery reports &amp; CSV export</li><li>Priority support</li></ul></div>
    <div class="plan"><h4>Group</h4><p class="price">Custom</p><small>for school chains</small><p>Run many campuses with central oversight and onboarding help.</p><ul><li>Multiple schools, one platform</li><li>Dedicated onboarding</li><li>Custom message templates</li><li>SLA &amp; account manager</li></ul></div>
  </div>
  <p class="fine">SMS and WhatsApp message charges are billed by the gateway and Meta at their rates.</p>
  <h3 class="sec">Common questions</h3>
  <div class="faq">
    ${[
      ["Do parents need an app?", "No. They receive a normal SMS or WhatsApp message, and attachments open in the browser."],
      ["Can teachers see parents' numbers?", "No. Teachers see only their own sections, with numbers masked."],
      ["What if a message fails?", "It is retried automatically; admins can resend just the failed ones."],
      ["What happens to our data if a server is lost?", "Your encrypted daily backups and recovery key restore everything on a new server."],
    ]
      .map(([q, a]) => `<div><b>${q}</b><p>${a}</p></div>`)
      .join("")}
  </div>
  <div class="cta">
    <div><h3>Book a 20-minute live demo</h3><p>See a teacher post today's homework and watch it arrive on a phone, then record a fee payment and take a backup.</p></div>
    <div class="ct">
      <b>${CONTACT.name}</b>
      <span>${i("Phone", 13)} ${CONTACT.phone}</span>
      <span>${i("Mail", 13)} ${CONTACT.email}</span>
      <span>${i("Globe", 13)} ${CONTACT.web}</span>
    </div>
  </div>
  ${footer()}
</section>`;

const css = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: "Segoe UI", "Nirmala UI", system-ui, sans-serif; color: #0f172a; font-size: 9.6pt; line-height: 1.45; background: #e2e8f0; }
svg { flex-shrink: 0; vertical-align: middle; }
.te { font-family: "Nirmala UI", "Segoe UI", sans-serif; }
.page { width: 210mm; height: 297mm; padding: 15mm 15mm 0; position: relative; overflow: hidden; background: #fff; page-break-after: always; margin: 0 auto; }
.page:last-child { page-break-after: auto; }
.foot { position: absolute; left: 15mm; right: 15mm; bottom: 8mm; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 3mm; font-size: 8pt; color: #94a3b8; }
.foot .wm { font-size: 9pt; } .foot .wm svg { width: 18px; height: 18px; }
.pn { font-weight: 700; color: #475569; }
.wm { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15pt; letter-spacing: -.01em; color: #0f172a; }
.wm b { color: #4f46e5; font-weight: 600; } .wm.dark { color: #fff; } .wm.dark b { color: #a5b4fc; }
.eyebrow { font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: .09em; color: #4f46e5; display: flex; align-items: center; gap: 6px; }
h2 { font-size: 21pt; line-height: 1.15; letter-spacing: -.02em; margin-top: 2mm; max-width: 165mm; }
.lead { color: #475569; font-size: 10.5pt; margin-top: 3mm; max-width: 165mm; }
h3.sec { font-size: 12pt; margin: 6mm 0 3mm; letter-spacing: -.01em; }
.new { display: inline-block; margin-left: 6px; font-size: 6.5pt; font-weight: 700; letter-spacing: .08em; color: #fff; background: linear-gradient(90deg,#7c3aed,#db2777); padding: 1px 6px; border-radius: 99px; vertical-align: middle; }
.chip { display: inline-flex; align-items: center; gap: 4px; font-size: 7.5pt; font-weight: 600; border: 1px solid; padding: 1.5px 7px; border-radius: 99px; white-space: nowrap; margin: 1px; }

/* cover */
.cover { background: linear-gradient(160deg,#0b1024 0%,#1e1b4b 55%,#312e81 100%); color: #fff; padding: 16mm; }
.glow { position: absolute; border-radius: 50%; filter: blur(60px); }
.g1 { width: 120mm; height: 120mm; background: #6366f155; top: -30mm; left: -30mm; }
.g2 { width: 110mm; height: 110mm; background: #a855f740; bottom: 10mm; right: -30mm; }
.cv-top { position: relative; display: flex; justify-content: space-between; align-items: center; }
.eyebrow-d { font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: #a5b4fc; }
.cv-main { position: relative; display: grid; grid-template-columns: 1fr 66mm; gap: 8mm; margin-top: 42mm; align-items: center; }
.cover h1 { font-size: 31pt; line-height: 1.1; letter-spacing: -.025em; margin-top: 4mm; }
.cover h1 span { background: linear-gradient(90deg,#a5b4fc,#f0abfc); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lead-d { color: #cbd5e1; font-size: 11pt; margin-top: 6mm; }
.pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7mm; }
.pills span { display: inline-flex; align-items: center; gap: 6px; background: #ffffff14; border: 1px solid #ffffff26; padding: 5px 11px; border-radius: 99px; font-size: 8.8pt; font-weight: 600; }
.cv-strip { position: absolute; left: 16mm; right: 16mm; bottom: 16mm; display: grid; grid-template-columns: repeat(4,1fr); gap: 4mm; border-top: 1px solid #ffffff22; padding-top: 7mm; }
.cv-strip div { display: flex; flex-direction: column; gap: 2px; color: #c7d2fe; }
.cv-strip b { color: #fff; font-size: 9.5pt; margin-top: 4px; } .cv-strip small { color: #94a3b8; font-size: 8pt; }

/* phone */
.phone { width: 64mm; border: 6px solid #0f172a; background: #0f172a; border-radius: 30px; box-shadow: 0 30px 60px #00000080; }
.screen { border-radius: 24px; overflow: hidden; background: #e9e3da; color: #334155; }
.wa-top { display: flex; align-items: center; gap: 7px; background: #047857; color: #fff; padding: 9px 10px; font-size: 8pt; }
.wa-top small { display: block; font-size: 6.5pt; opacity: .7; }
.av { width: 24px; height: 24px; border-radius: 50%; background: #ffffff33; display: flex; align-items: center; justify-content: center; font-size: 6pt; font-weight: 700; }
.wa-body { padding: 8px 8px 14px; }
.today { margin: 0 auto 6px; width: fit-content; background: #ffffffb0; font-size: 6.5pt; padding: 1px 6px; border-radius: 4px; color: #64748b; }
.bubble { background: #fff; border-radius: 0 8px 8px 8px; padding: 8px 9px; font-size: 7.6pt; line-height: 1.45; box-shadow: 0 1px 1px #0000001a; }
.bubble p + p { margin-top: 2px; } .lnk { color: #0284c7; text-decoration: underline; }
.tick { text-align: right; font-size: 6pt; color: #94a3b8; }
.att { margin-top: 6px; display: flex; gap: 6px; align-items: center; background: #fff; border-radius: 8px; padding: 6px; font-size: 7pt; }
.att > span { width: 24px; height: 24px; border-radius: 5px; background: #fff1f2; display: flex; align-items: center; justify-content: center; }
.att small { display: block; color: #64748b; font-size: 6.3pt; }

/* problem/solution */
.ps { width: 100%; border-collapse: separate; border-spacing: 0 2.2mm; margin-top: 5mm; font-size: 9pt; }
.ps th { text-align: left; font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; color: #94a3b8; padding: 0 3mm; }
.ps td { padding: 2.6mm 3mm; vertical-align: middle; }
.ps td:first-child { background: #fff1f2; color: #881337; border-radius: 8px; width: 46%; }
.ps td:last-child { background: #ecfdf5; color: #064e3b; border-radius: 8px; width: 48%; }
.ps .arr { color: #cbd5e1; text-align: center; width: 6%; padding: 0; }
.x, .ok { display: inline-flex; width: 17px; height: 17px; border-radius: 50%; align-items: center; justify-content: center; margin-right: 6px; vertical-align: -3px; }
.x { background: #fecdd3; color: #be123c; } .ok { background: #a7f3d0; color: #047857; }

/* cards */
.grid3 { display: grid; grid-template-columns: repeat(3,1fr); gap: 3mm; }
.card { display: flex; gap: 3mm; border: 1px solid #e2e8f0; border-radius: 10px; padding: 3.2mm; background: #fff; }
.split .card { margin-bottom: 2.6mm; }
.ci { width: 30px; height: 30px; border-radius: 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.card h4 { font-size: 9.6pt; line-height: 1.25; } .card p { font-size: 8.4pt; color: #64748b; margin-top: 1mm; line-height: 1.4; }
.grid3.tight .card { padding: 2.8mm; }

/* timeline */
.legend { margin-top: 4mm; }
.tl { list-style: none; margin-top: 5mm; position: relative; }
.tl::before { content: ""; position: absolute; left: 18px; top: 10px; bottom: 10px; width: 2px; background: linear-gradient(#e2e8f0,#e2e8f0 85%,transparent); }
.tl li { display: flex; gap: 5mm; margin-bottom: 3.4mm; position: relative; }
.tn { width: 38px; height: 38px; border-radius: 12px; display: flex; align-items: center; justify-content: center; position: relative; flex-shrink: 0; box-shadow: 0 0 0 4px #fff, 0 4px 10px #0f172a26; }
.tn span { position: absolute; top: -6px; right: -6px; width: 16px; height: 16px; background: #fff; border-radius: 50%; font-size: 7.5pt; font-weight: 700; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 1px #e2e8f0; color: #0f172a; }
.tc { flex: 1; border: 1px solid #e2e8f0; border-radius: 10px; padding: 3mm 4mm; }
.th { display: flex; justify-content: space-between; align-items: center; gap: 3mm; }
.th h4 { font-size: 10.5pt; } .tc p { color: #64748b; font-size: 8.8pt; margin-top: 1mm; }

/* split + frames */
.split { display: grid; grid-template-columns: 1fr 86mm; gap: 6mm; margin-top: 5mm; align-items: start; }
.frame { border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 12px 30px #0f172a14; background: #fff; }
.fbar { display: flex; gap: 5px; align-items: center; background: #f8fafc; border-bottom: 1px solid #f1f5f9; padding: 6px 10px; }
.fbar i { width: 8px; height: 8px; border-radius: 50%; display: block; } .fbar span { margin-left: 6px; font-size: 7.5pt; color: #64748b; font-weight: 600; }
.fbody { padding: 4mm; font-size: 8.4pt; }
.row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 2.5mm; } .row2.gap { margin-top: 3mm; gap: 3mm; }
.row3 { display: grid; grid-template-columns: repeat(3,1fr); gap: 3mm; }
.fld { border: 1px solid #e2e8f0; border-radius: 7px; padding: 4px 8px; } .fld small { display: block; color: #94a3b8; font-size: 7pt; }
.secs { display: flex; gap: 4px; margin: 2.5mm 0; flex-wrap: wrap; }
.secs span { font-size: 7.5pt; padding: 2px 9px; border-radius: 99px; background: #f1f5f9; color: #64748b; font-weight: 600; }
.secs span.on { background: #0284c7; color: #fff; } .secs span.on.v { background: #4f46e5; } .secs.sm span { font-size: 7pt; padding: 1px 7px; background: #fff; box-shadow: inset 0 0 0 1px #e2e8f0; }
.subj { background: #f8fafc; border: 1px solid #f1f5f9; border-radius: 7px; padding: 5px 8px; margin-bottom: 2mm; }
.subj > div { display: flex; justify-content: space-between; } .subj small { font-size: 6.5pt; text-transform: uppercase; letter-spacing: .06em; color: #94a3b8; font-weight: 600; } .subj p { color: #475569; }
.pub { display: flex; justify-content: space-between; align-items: center; background: #f0f9ff; color: #075985; border-radius: 9px; padding: 6px 8px; margin-top: 2mm; font-size: 7.8pt; }
.btn { background: #0284c7; color: #fff; border-radius: 6px; padding: 4px 8px; font-weight: 600; display: inline-flex; gap: 4px; align-items: center; }
.flow { display: flex; align-items: center; gap: 2mm; }
.st { flex: 1; display: flex; align-items: center; gap: 2.5mm; border-radius: 9px; padding: 2.6mm 3mm; } .st small { display: block; font-size: 7.5pt; opacity: .8; }
.fa { color: #cbd5e1; }
.note { border: 1px solid #e2e8f0; border-radius: 10px; padding: 3mm 3.5mm; background: #f8fafc; }
.note b { display: flex; gap: 6px; align-items: center; font-size: 9.2pt; } .note p { font-size: 8.4pt; color: #475569; margin-top: 1.2mm; }
.note.amber { background: #fffbeb; border-color: #fde68a; } .note.amber b { color: #92400e; }
.note.v { background: #f5f3ff; border-color: #ddd6fe; margin-top: 4mm; } .note.v b { color: #5b21b6; }
.kpis { display: grid; grid-template-columns: repeat(3,1fr); gap: 2mm; } .kpis > div { border: 1px solid #f1f5f9; border-radius: 7px; padding: 5px 7px; }
.kpis small { display: block; color: #64748b; font-size: 7pt; } .kpis b { font-size: 12pt; } .kpis .g { color: #059669; } .kpis .a { color: #d97706; }
.list { list-style: none; margin-top: 2mm; } .list li { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid #f1f5f9; }
.list small { display: block; color: #94a3b8; font-size: 7.3pt; }
.tag { font-size: 7pt; font-weight: 600; padding: 1px 7px; border-radius: 99px; white-space: nowrap; }
.tag.g { background: #ecfdf5; color: #047857; } .tag.a { background: #fffbeb; color: #b45309; } .tag.r { background: #fff1f2; color: #be123c; }
.ico { display: inline-flex; gap: 5px; align-items: center; color: #94a3b8; }
.pay { margin-top: 3mm; border: 1px dashed #c7d2fe; background: #eef2ff80; border-radius: 9px; padding: 6px 8px; }
.pay .ph { display: flex; justify-content: space-between; color: #3730a3; } .pay > small { color: #64748b; font-size: 7.2pt; }
.okbar { display: flex; gap: 8px; align-items: center; background: #ecfdf5; color: #065f46; border-radius: 9px; padding: 6px 9px; } .okbar small { display: block; font-size: 7.3pt; opacity: .85; }
.btns { display: grid; grid-template-columns: repeat(3,1fr); gap: 2mm; margin-top: 3mm; }
.btns span { display: inline-flex; gap: 4px; align-items: center; justify-content: center; border: 1px solid #e2e8f0; border-radius: 7px; padding: 5px 0; font-weight: 600; font-size: 7.5pt; }
.btns .dk { background: #0f172a; color: #fff; border-color: #0f172a; }
.steps4 { display: grid; grid-template-columns: repeat(4,1fr); gap: 3mm; }
.steps4 > div { position: relative; border: 1px solid #fde68a; background: #fffbeb; border-radius: 10px; padding: 3.5mm; }
.steps4 b { display: block; margin-top: 2mm; font-size: 9.5pt; } .steps4 p { font-size: 8.2pt; color: #78350f; margin-top: 1mm; }
.steps4.v > div { border-color: #ddd6fe; background: #f5f3ff; } .steps4.v p { color: #4c1d95; } .steps4.v .sn { color: #c4b5fd; }
.sn { position: absolute; right: 3mm; top: 3mm; font-weight: 700; color: #fcd34d; font-size: 14pt; }

/* roles */
.roles { width: 100%; border-collapse: collapse; margin-top: 5mm; font-size: 8.6pt; }
.roles th { padding: 2mm 1.5mm; border-bottom: 1px solid #e2e8f0; text-align: center; } .roles th:first-child { text-align: left; font-size: 8pt; color: #94a3b8; text-transform: uppercase; letter-spacing: .06em; }
.roles td { padding: 2mm 1.5mm; border-bottom: 1px solid #f1f5f9; text-align: center; } .roles td:first-child { text-align: left; font-weight: 500; }
.roles small { color: #64748b; font-size: 7.4pt; } .roles .no { color: #cbd5e1; }
.yes { display: inline-flex; width: 18px; height: 18px; border-radius: 50%; background: #d1fae5; color: #047857; align-items: center; justify-content: center; }

/* getting started */
.onb { display: grid; grid-template-columns: repeat(4,1fr); gap: 3mm; margin-top: 5mm; position: relative; }
.onb > div { border: 1px solid #e2e8f0; border-radius: 10px; padding: 3.5mm; border-top: 3px solid #6366f1; }
.onb > div:last-child { border-top-color: #059669; }
.day { font-size: 7.5pt; font-weight: 700; color: #4f46e5; text-transform: uppercase; letter-spacing: .06em; } .onb b { display: block; margin-top: 1mm; font-size: 10pt; } .onb p { font-size: 8.3pt; color: #64748b; margin-top: 1mm; }
.plans { display: grid; grid-template-columns: repeat(3,1fr); gap: 3.5mm; }
.plan { border: 1px solid #e2e8f0; border-radius: 12px; padding: 4mm; position: relative; }
.plan.feat { background: #0f172a; color: #fff; border-color: #0f172a; box-shadow: 0 12px 30px #4f46e540; }
.plan h4 { font-size: 10.5pt; } .price { font-size: 19pt; font-weight: 700; letter-spacing: -.02em; margin-top: 1mm; } .plan > small { color: #94a3b8; font-size: 8pt; }
.plan > p:not(.price) { font-size: 8.4pt; color: #64748b; margin-top: 2mm; } .plan.feat > p:not(.price) { color: #cbd5e1; }
.plan ul { list-style: none; margin-top: 2.5mm; font-size: 8.4pt; } .plan li { padding-left: 14px; position: relative; margin-top: 1mm; }
.plan li::before { content: "✓"; position: absolute; left: 0; color: #10b981; font-weight: 700; }
.pop { position: absolute; top: -9px; right: 10px; background: linear-gradient(90deg,#6366f1,#a855f7); color: #fff; font-size: 7pt; font-weight: 700; padding: 2px 8px; border-radius: 99px; }
.fine { font-size: 7.6pt; color: #94a3b8; margin-top: 2mm; }
.faq { display: grid; grid-template-columns: 1fr 1fr; gap: 2.5mm 6mm; } .faq b { font-size: 9pt; } .faq p { font-size: 8.4pt; color: #64748b; }
.cta { margin-top: 6mm; display: grid; grid-template-columns: 1fr 64mm; gap: 6mm; align-items: center; background: linear-gradient(135deg,#1e1b4b,#4338ca); color: #fff; border-radius: 14px; padding: 6mm; }
.cta h3 { font-size: 14pt; } .cta p { color: #c7d2fe; font-size: 9pt; margin-top: 1.5mm; }
.ct { display: flex; flex-direction: column; gap: 1.6mm; background: #ffffff14; border: 1px solid #ffffff26; border-radius: 10px; padding: 3.5mm 4mm; font-size: 8.8pt; }
.ct span { display: flex; gap: 6px; align-items: center; color: #e0e7ff; }
@media screen { .page { margin: 10mm auto; box-shadow: 0 10px 40px #0f172a33; } }
`;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>SchoolConnect · Product Brochure</title><style>${css}</style></head>
<body>${cover}${why}${workflow}${dailyWork}${fees}${backup}${trust}${start}</body></html>`;

mkdirSync(outDir, { recursive: true });
writeFileSync(htmlPath, html, "utf8");
console.log("HTML:", htmlPath);

const browsers = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const browser = browsers.find((b) => existsSync(b));
if (!browser) {
  console.log("No Edge/Chrome found: open the HTML and print it to PDF (A4, no margins, background graphics on).");
  process.exit(0);
}
execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], { stdio: "ignore" });
console.log("PDF: ", pdfPath);
