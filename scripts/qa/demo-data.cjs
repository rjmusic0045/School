/* eslint-disable */
// Adds demo fees + 2 weeks of daily work history to ABC School in the DB from .env.
// INSERT ONLY. Every document is tagged demoSeed: TAG so it can be removed:
//   node scripts/qa/demo-data.cjs --remove   (also: --dry-run)
// No "pending" notifications are created, so no live SMS/WhatsApp can ever be sent.
const { MongoClient, ObjectId } = require("module").createRequire(require("path").resolve(__dirname, "../../package.json"))("mongodb");
const fs = require("fs");
const TAG = "2026-12-19";
const DRY = process.argv.includes("--dry-run");
const REMOVE = process.argv.includes("--remove");
const line = fs.readFileSync(require("path").resolve(__dirname, "../../.env"), "utf8").split(/\r?\n/).find((l) => l.startsWith("MONGODB_URI="));
const uri = line.slice(12).replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");

let seed = 20261219;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const shuffle = (a) => a.map((x) => [rnd(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const ist = (date, hh, mm) => new Date(`${date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+05:30`);
const ddmmyyyy = (d) => d.split("-").reverse().join("-");

const WORK = {
  Telugu: ["Write letters from అ to అః, 2 times", "Read lesson 3 aloud", "Write 5 words with ఆ", "Learn the poem 'చిట్టి చిలకమ్మ'", "Copy page 12 neatly"],
  English: ["Write A to Z, 2 times", "Learn spellings of 10 fruits", "Read lesson 4 aloud", "Write 5 sentences about your family", "Learn the poem 'Twinkle Twinkle'"],
  Hindi: ["Write अ to अः, 2 times", "Read lesson 2", "Learn 5 new words", "Write your name in Hindi 5 times"],
  Mathematics: ["Complete textbook page 25", "Write numbers 1 to 100", "Tables 2 to 5, write 3 times", "Solve exercise 3.2 (Q1–Q5)", "Practice addition worksheet"],
  Science: ["Draw and label a plant", "Read 'Living and non-living things'", "Write 5 sources of water", "Learn parts of the body"],
  "Social Studies": ["Read lesson 2", "Draw the Indian flag", "Learn names of 5 states", "Write about your neighbourhood"],
  EVS: ["Collect 5 different leaves", "Draw your house", "Name 5 domestic animals", "Write 3 good habits"],
  Computers: ["Draw a computer and label parts", "Learn uses of a mouse", "Read chapter 2"],
  "General Knowledge": ["Learn 5 national symbols", "Name 5 fruits and vegetables", "Learn days of the week"],
  Drawing: ["Colour the mango picture", "Draw a rainbow", "Draw your favourite animal"],
};

(async () => {
  const c = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = c.db();
  const col = (n) => db.collection(n);

  if (REMOVE) {
    for (const n of ["notifications", "dailyassignments", "studentfees", "notificationpreferences", "guardians", "students"]) {
      const r = await col(n).deleteMany({ demoSeed: TAG });
      console.log(`removed ${r.deletedCount} from ${n}`);
    }
    return c.close();
  }

  const school = await col("schools").findOne({ code: "abc-school-hyderabad" });
  if (!school) throw new Error("ABC School not found");
  const schoolId = school._id;
  const year = await col("academicyears").findOne({ schoolId, isCurrent: true });
  const already = await col("dailyassignments").countDocuments({ schoolId, demoSeed: TAG });
  if (already) throw new Error(`Demo data already added (${already} daily work tagged ${TAG}). Run --remove first.`);

  const admin = await col("schoolusers").findOne({ schoolId, role: "school_admin" });
  const teacherUsers = await col("schoolusers").find({ schoolId, role: "teacher" }).toArray();
  const classes = await col("classes").find({ schoolId }).sort({ displayOrder: 1 }).toArray();
  const sections = await col("sections").find({ schoolId }).toArray();
  const subjects = await col("subjects").find({ schoolId, isActive: { $ne: false } }).toArray();
  const subjByName = new Map(subjects.map((s) => [s.name, s]));
  const students = await col("students").find({ schoolId, academicYearId: year._id, status: "active" }).toArray();
  const guardians = await col("guardians").find({ schoolId }).toArray();
  const prefs = new Map((await col("notificationpreferences").find({ schoolId }).toArray()).map((p) => [String(p.guardianId), p]));
  const clsName = new Map(classes.map((x) => [String(x._id), x.name]));
  const secById = new Map(sections.map((s) => [String(s._id), s]));
  const schoolChannels = ["sms", "whatsapp"].filter((ch) => school.settings?.[ch]?.enabled);
  const signature = school.settings?.messageSignature || school.name;

  // ---------------- STUDENTS for empty sections (each with a parent + consent)
  const FIRST_M = ["Aditya", "Rahul", "Karthik", "Varun", "Nikhil", "Rohit", "Sai", "Pranav", "Harsha", "Akhil", "Manoj", "Teja", "Charan", "Abhinav", "Dhruv", "Ishaan", "Kabir", "Yash"];
  const FIRST_F = ["Sneha", "Pooja", "Keerthi", "Divya", "Lavanya", "Sravani", "Bhavya", "Anjali", "Nikitha", "Harika", "Swathi", "Meera", "Tanvi", "Riya", "Kavya", "Aishwarya", "Sahithi", "Navya"];
  const LAST = ["Reddy", "Rao", "Naidu", "Sharma", "Varma", "Chowdary", "Goud", "Patel", "Gupta", "Kumar", "Iyer", "Shetty", "Yadav", "Mehta", "Khan", "Das"];
  const FATHER = ["Ramesh", "Suresh", "Mahesh", "Venkat", "Srinivas", "Prasad", "Ravi", "Krishna", "Anil", "Vijay", "Kiran", "Naresh", "Imran", "Rajesh"];
  const MOTHER = ["Lakshmi", "Padma", "Sunitha", "Radha", "Swapna", "Madhavi", "Anitha", "Rekha", "Sujatha", "Kavitha", "Shabana", "Jyothi"];
  const usedAdm = new Set(students.map((s) => s.admissionNo));
  const usedPhones = new Set(guardians.flatMap((g) => [g.phone, g.alternatePhone]).filter(Boolean));
  let admSeq = 2001, phoneSeq = 1;
  const nextPhone = () => { let p; do { p = `+9198481${String(phoneSeq++).padStart(5, "0")}`; } while (usedPhones.has(p)); usedPhones.add(p); return p; };
  const occupied = new Set(students.map((s) => String(s.sectionId)));
  const newStudents = [], newGuardians = [], newPrefs = [];
  const created = new Date();
  for (const cls of classes) {
    const ci = classes.indexOf(cls);
    for (const sec of sections.filter((s) => String(s.classId) === String(cls._id)).sort((a, b) => a.name.localeCompare(b.name))) {
      if (occupied.has(String(sec._id))) continue;
      const count = 5 + Math.floor(rnd() * 4);
      for (let r = 1; r <= count; r++) {
        const female = rnd() > 0.5, last = pick(LAST);
        let adm; do { adm = `ADM${admSeq++}`; } while (usedAdm.has(adm)); usedAdm.add(adm);
        const age = 3 + ci; // Nursery ~3 years old
        const st = { _id: new ObjectId(), schoolId, academicYearId: year._id, classId: cls._id, sectionId: sec._id, name: `${pick(female ? FIRST_F : FIRST_M)} ${last}`, admissionNo: adm, rollNo: String(r),
          dateOfBirth: new Date(Date.UTC(2026 - age, Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 27), 18, 30)), gender: female ? "female" : "male", address: pick(["Hyderabad", "Secunderabad", "Kukatpally", "Madhapur", "Ameerpet", "LB Nagar"]), status: "active",
          createdAt: created, updatedAt: created, __v: 0, demoSeed: TAG };
        newStudents.push(st);
        const parents = rnd() > 0.7 ? ["father", "mother"] : [rnd() > 0.35 ? "father" : "mother"];
        parents.forEach((rel, gi) => {
          const g = { _id: new ObjectId(), schoolId, studentId: st._id, name: `${pick(rel === "father" ? FATHER : MOTHER)} ${last}`, relation: rel, phone: nextPhone(), isPrimary: gi === 0, createdAt: created, updatedAt: created, __v: 0, demoSeed: TAG };
          newGuardians.push(g);
          const roll = rnd();
          const consentStatus = roll < 0.86 ? "granted" : roll < 0.95 ? "pending" : "withdrawn";
          const ch = rnd();
          newPrefs.push({ _id: new ObjectId(), schoolId, guardianId: g._id, studentId: st._id, consentStatus, ...(consentStatus !== "pending" ? { consentSource: pick(["admission_form", "written", "whatsapp_optin"]), consentAt: created, consentRecordedBy: admin._id } : {}),
            ...(consentStatus === "withdrawn" ? { withdrawnAt: created } : {}), channels: { sms: ch < 0.75, whatsapp: ch > 0.35 }, includeAlternatePhone: false, createdAt: created, updatedAt: created, __v: 0, demoSeed: TAG });
        });
      }
    }
  }
  students.push(...newStudents);
  guardians.push(...newGuardians);
  for (const p of newPrefs) prefs.set(String(p.guardianId), p);

  // ---------------- FEES (same mix as src/server/db/seed.ts)
  const haveFee = new Set((await col("studentfees").find({ schoolId, academicYearId: year._id }).project({ studentId: 1 }).toArray()).map((f) => String(f.studentId)));
  const METHODS = ["upi", "cash", "bank_transfer", "card", "cheque"];
  const payment = (amount, date, n, cancelled = false) => ({
    _id: new ObjectId(), amount, date, method: METHODS[n % METHODS.length],
    ...(n % METHODS.length === 1 ? {} : { reference: `REF${70000 + n * 37}` }),
    recordedBy: admin._id, recordedByName: admin.name, recordedAt: ist(date, 10, 30),
    ...(cancelled ? { cancelledAt: ist(date, 11, 0), cancelledByName: admin.name, cancelReason: "Entered twice by mistake" } : {}),
  });
  const sorted = [...students].sort((a, b) => clsOrder(a) - clsOrder(b) || a.name.localeCompare(b.name));
  function clsOrder(s) { return classes.findIndex((x) => String(x._id) === String(s.classId)); }
  const fees = [];
  sorted.forEach((s, n) => {
    if (haveFee.has(String(s._id))) return;
    const classIndex = clsOrder(s);
    const items = [
      { kind: "school", name: "Tuition fee", amount: 18000 + classIndex * 1500 },
      { kind: "school", name: "Books & uniform", amount: 4500 },
      ...(n % 4 === 0 ? [{ kind: "activity", name: "Dance", amount: 3000 }] : []),
      ...(n % 5 === 2 ? [{ kind: "activity", name: "Swimming", amount: 4500 }] : []),
      ...(n % 3 === 1 ? [{ kind: "activity", name: "Transport", amount: 9000 }] : []),
    ];
    const discount = n % 7 === 0 ? 2000 : 0;
    const total = items.reduce((t, i) => t + i.amount, 0) - discount;
    const half = Math.round(total / 2 / 100) * 100;
    const payments =
      n % 5 === 0 ? [payment(half, "2026-06-12", n), payment(total - half, "2026-10-08", n + 1)]
      : n % 5 === 1 ? [payment(half, "2026-06-15", n)]
      : n % 5 === 2 ? [payment(Math.round(total / 4 / 100) * 100, "2026-07-03", n), payment(5000, "2026-11-21", n + 2)]
      : n % 5 === 4 ? [payment(half, "2026-06-20", n), payment(half, "2026-06-20", n, true)]
      : [];
    const paid = payments.filter((p) => !p.cancelledAt).reduce((t, p) => t + p.amount, 0);
    if (paid > total) throw new Error("bad fee math");
    const now = new Date();
    fees.push({ schoolId, studentId: s._id, academicYearId: year._id, items, discount, total, paid, payments, createdAt: now, updatedAt: now, __v: 0, demoSeed: TAG });
  });

  // ---------------- DAILY WORK + DELIVERY HISTORY
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const days = [];
  for (let i = 14; i >= 0; i--) {
    const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - i);
    if (d.getUTCDay() === 0) continue; // Sunday
    days.push(d.toISOString().slice(0, 10));
  }
  const sectionsByClass = new Map(classes.map((x) => [String(x._id), sections.filter((s) => String(s.classId) === String(x._id)).sort((a, b) => a.name.localeCompare(b.name))]));
  const studentsBySection = new Map();
  for (const s of students) { const k = String(s.sectionId); if (!studentsBySection.has(k)) studentsBySection.set(k, []); studentsBySection.get(k).push(s); }
  const guardiansByStudent = new Map();
  for (const g of guardians) { const k = String(g.studentId); if (!guardiansByStudent.has(k)) guardiansByStudent.set(k, []); guardiansByStudent.get(k).push(g); }
  const subjectsFor = (cname) => (/Nursery|LKG|UKG/.test(cname) ? ["English", "Telugu", "Mathematics", "EVS", "Drawing"] : /1st|2nd|3rd|4th|5th/.test(cname) ? ["Telugu", "English", "Hindi", "Mathematics", "EVS", "General Knowledge"] : ["Telugu", "English", "Hindi", "Mathematics", "Science", "Social Studies", "Computers"]).filter((n) => subjByName.has(n));
  const nowMs = Date.now();

  const assignments = [], notes = [];
  for (const date of days) {
    const isToday = date === today;
    // Today: most classes covered. Other days: a busy-but-realistic subset, always the classes that have students.
    const withKids = classes.filter((x) => sectionsByClass.get(String(x._id)).some((s) => studentsBySection.has(String(s._id))));
    const others = classes.filter((x) => !withKids.includes(x));
    const chosen = isToday ? [...shuffle(withKids).slice(0, Math.max(1, withKids.length - 3)), ...shuffle(others).slice(0, 4)] : [...shuffle(withKids).slice(0, Math.max(2, withKids.length - 1)), ...shuffle(others).slice(0, 2 + Math.floor(rnd() * 3))];
    let minute = 0;
    for (const cls of chosen) {
      const secs = sectionsByClass.get(String(cls._id));
      const useSecs = isToday ? secs : secs.filter(() => rnd() > 0.25);
      if (!useSecs.length) continue;
      const subjNames = shuffle(subjectsFor(cls.name)).slice(0, 2 + Math.floor(rnd() * 3));
      const subjectsDoc = subjNames.map((nm) => ({ _id: new ObjectId(), subjectId: subjByName.get(nm)._id, subjectName: nm, workType: rnd() > 0.8 ? "classwork" : "homework", description: pick(WORK[nm] || ["Revise today's lesson"]), attachments: [] }));
      const by = rnd() > 0.45 && teacherUsers.length ? pick(teacherUsers) : admin;
      let publishedAt = isToday ? ist(date, 8, 15 + (minute += 4)) : ist(date, 15, 5 + (minute += 3));
      if (publishedAt.getTime() > nowMs) publishedAt = new Date(nowMs - 60_000 * (60 - minute));
      const aId = new ObjectId();
      const channels = schoolChannels.length ? schoolChannels : ["sms"];
      assignments.push({
        _id: aId, schoolId, academicYearId: year._id, date, classId: cls._id, sectionIds: useSecs.map((s) => s._id), subjects: subjectsDoc, attachments: [], channels,
        status: "published", createdBy: by._id, createdByName: by.name, publishedBy: by._id, publishedAt, createdAt: new Date(publishedAt.getTime() - 600_000), updatedAt: publishedAt, __v: 0, demoSeed: TAG,
      });
      const workType = subjectsDoc.every((x) => x.workType === "classwork") ? "classwork" : "homework";
      const lines = subjectsDoc.map((x) => `${x.subjectName}: ${x.description}.`).join("\n");
      const seen = new Set();
      for (const sec of useSecs) {
        for (const st of studentsBySection.get(String(sec._id)) || []) {
          for (const g of guardiansByStudent.get(String(st._id)) || []) {
            const pref = prefs.get(String(g._id));
            for (const ch of channels) {
              const body = `Dear Parent,\nToday's ${workType} for ${cls.name} - Section ${sec.name} (${ddmmyyyy(date)}):\n${lines}\nRegards,\n${signature}.`;
              const base = {
                _id: new ObjectId(), schoolId, dailyAssignmentId: aId, studentId: st._id, guardianId: g._id, classId: cls._id, sectionId: sec._id,
                studentName: st.name, guardianName: g.name, className: cls.name, sectionName: sec.name, workDate: date, channel: ch, recipient: g.phone,
                body, params: [workType, cls.name, sec.name, ddmmyyyy(date), lines, signature], attempts: 0, maxAttempts: 4, nextAttemptAt: publishedAt,
                createdAt: publishedAt, updatedAt: publishedAt, __v: 0, demoSeed: TAG,
              };
              let skip = null;
              if (!pref || pref.consentStatus === "pending") skip = "Parent consent not recorded";
              else if (pref.consentStatus === "withdrawn") skip = "Parent opted out";
              else if (pref.channels && pref.channels[ch] === false) skip = `Parent turned off ${ch.toUpperCase()}`;
              else if (seen.has(`${ch}:${g.phone}`)) skip = "Same number already notified (sibling)";
              if (skip) { notes.push({ ...base, status: "skipped", skipReason: skip }); continue; }
              seen.add(`${ch}:${g.phone}`);
              const sentAt = new Date(publishedAt.getTime() + 2000 + Math.floor(rnd() * 20000));
              const ok = { ...base, dedupeKey: `${aId}:${ch}:${g.phone}`, provider: `mock-${ch}`, providerMessageId: `demo_${base._id}`, attempts: 1, lockedAt: null };
              if (g.phone.endsWith("0000")) notes.push({ ...ok, status: "failed", failureReason: "Invalid mobile number (simulated)", updatedAt: sentAt });
              else if (g.phone.endsWith("9999")) notes.push({ ...ok, attempts: 4, status: "failed", failureReason: "Gateway timeout (simulated)", updatedAt: new Date(sentAt.getTime() + 3600_000) });
              else {
                const deliveredAt = new Date(sentAt.getTime() + 1500 + Math.floor(rnd() * 8000));
                const read = ch === "whatsapp" && rnd() > 0.4;
                notes.push({ ...ok, status: read ? "read" : "delivered", sentAt, deliveredAt, ...(read ? { readAt: new Date(deliveredAt.getTime() + 600_000 * rnd()) } : {}), failureReason: null, updatedAt: deliveredAt });
              }
            }
          }
        }
      }
    }
  }

  const byStatus = notes.reduce((m, x) => ((m[x.status] = (m[x.status] || 0) + 1), m), {});
  const todaySecs = new Set(assignments.filter((a) => a.date === today).flatMap((a) => a.sectionIds.map(String)));
  console.log(`Target: ${school.name} · year ${year.name} · today ${today}`);
  console.log(`Students to add: ${newStudents.length} in ${new Set(newStudents.map((x) => String(x.sectionId))).size} empty sections, parents: ${newGuardians.length}`);
  console.log(`Fee accounts to add: ${fees.length} (students without fees). Payments: ${fees.reduce((t, f) => t + f.payments.length, 0)}`);
  console.log(`  total ₹${fees.reduce((t, f) => t + f.total, 0).toLocaleString("en-IN")}, paid ₹${fees.reduce((t, f) => t + f.paid, 0).toLocaleString("en-IN")}`);
  console.log(`Daily work to add: ${assignments.length} published, over ${days.length} school days (${days[0]} → ${today}); today covers ${todaySecs.size}/${sections.length} sections`);
  console.log(`Notifications to add: ${notes.length}`, byStatus, "(none pending)");
  if (notes.some((n) => n.status === "pending" || n.status === "processing")) throw new Error("refusing: pending rows");
  if (DRY) { console.log("\nDRY RUN — nothing written."); return c.close(); }

  if (newStudents.length) { await col("students").insertMany(newStudents); await col("guardians").insertMany(newGuardians); await col("notificationpreferences").insertMany(newPrefs); }
  if (fees.length) await col("studentfees").insertMany(fees, { ordered: true });
  await col("dailyassignments").insertMany(assignments, { ordered: true });
  for (let i = 0; i < notes.length; i += 1000) await col("notifications").insertMany(notes.slice(i, i + 1000), { ordered: true });
  console.log("\nWRITTEN. To undo: node demo-data.cjs --remove");
  await c.close();
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
