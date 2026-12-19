import { Types } from "mongoose";
import {
  AcademicYear,
  DailyAssignment,
  Guardian,
  NotificationPreference,
  PlatformAdmin,
  School,
  SchoolClass,
  SchoolUser,
  Section,
  Student,
  StudentFee,
  Subject,
  Teacher,
  TeacherAssignment,
} from "../models";
import { hashPassword } from "../auth/password";
import { DEFAULT_CLASSES, DEFAULT_SUBJECTS } from "../services/academic.service";
import { queueAssignmentNotifications } from "../notifications/dispatcher";
import { todayIn } from "../utils/common";

export const DEMO_ACCOUNTS = {
  superAdmin: { email: "superadmin@schoolconnect.test", password: "Admin@1234" },
  schoolAdmin: { email: "admin@abcschool.test", password: "School@1234" },
  teacher: { email: "lakshmi@abcschool.test", password: "Teacher@1234" },
};

const FIRST = ["Aarav", "Diya", "Vihaan", "Ananya", "Arjun", "Saanvi", "Reyansh", "Aadhya", "Krishna", "Ishaan", "Meghana", "Sai", "Harini", "Rohan", "Keerthi", "Nikhil", "Sravya", "Varun", "Pranavi", "Tejas", "Lasya", "Charan", "Bhavya", "Karthik"];
const LAST = ["Reddy", "Rao", "Sharma", "Naidu", "Varma", "Kumar", "Chowdary", "Gupta", "Patel", "Goud"];
const PARENT_M = ["Srinivas", "Ramesh", "Venkat", "Suresh", "Mahesh", "Prasad", "Rajesh", "Kiran", "Ravi", "Naresh"];
const PARENT_F = ["Lakshmi", "Padma", "Swathi", "Radha", "Sunitha", "Kavitha", "Anitha", "Madhavi"];

/** Idempotent: does nothing if a platform admin already exists. */
export async function seedDemoData() {
  if (await PlatformAdmin.exists({})) return;
  console.log("[seed] Creating demo data…");

  await PlatformAdmin.create({
    name: "Platform Admin",
    email: DEMO_ACCOUNTS.superAdmin.email,
    passwordHash: await hashPassword(DEMO_ACCOUNTS.superAdmin.password),
  });

  // A second school awaiting approval, to demo the super-admin workflow
  // (approve, then create its admin from the platform console).
  await School.create({
    name: "Sunrise Public School",
    code: "sunrise-public-school-vijayawada",
    email: "office@sunrise.test",
    phone: "+919000011111",
    contactPerson: "K. Prasad",
    contactEmail: "admin@sunrise.test",
    contactPhone: "+919000011112",
    address: { city: "Vijayawada", state: "Andhra Pradesh" },
    status: "pending",
  });

  const school = await School.create({
    name: "ABC School",
    code: "abc-school-hyderabad",
    email: "office@abcschool.test",
    phone: "+919876500001",
    contactPerson: "Mrs. Sujatha",
    address: { line1: "Road No. 5, Banjara Hills", city: "Hyderabad", state: "Telangana", pincode: "500034" },
    status: "active",
    approvedAt: new Date(),
    settings: {
      messageSignature: "ABC School",
      sms: { enabled: true, senderId: "ABCSCH", dltEntityId: "1101234567890123456" },
      whatsapp: { enabled: true },
    },
  });
  const schoolId = school._id;

  const year = await AcademicYear.create({
    schoolId,
    name: "2026-2027",
    startDate: new Date("2026-06-01"),
    endDate: new Date("2027-04-30"),
    isCurrent: true,
  });
  await School.updateOne({ _id: schoolId }, { currentAcademicYearId: year._id });

  const adminUser = await SchoolUser.create({
    schoolId,
    name: "Sujatha (Admin)",
    email: DEMO_ACCOUNTS.schoolAdmin.email,
    passwordHash: await hashPassword(DEMO_ACCOUNTS.schoolAdmin.password),
    role: "school_admin",
  });

  const classes = await SchoolClass.insertMany(DEFAULT_CLASSES.map((name, i) => ({ schoolId, name, displayOrder: i + 1 })));
  const sectionDocs = await Section.insertMany(
    classes.flatMap((c) => (c.name === "1st Class" ? ["A", "B", "C"] : ["A", "B"]).map((name) => ({ schoolId, classId: c._id, name }))),
  );
  const subjects = await Subject.insertMany(DEFAULT_SUBJECTS.map((name) => ({ schoolId, name })));
  const subj = (n: string) => subjects.find((s) => s.name === n)!;
  const cls = (n: string) => classes.find((c) => c.name === n)!;
  const sec = (c: string, s: string) => sectionDocs.find((x) => String(x.classId) === String(cls(c)._id) && x.name === s)!;

  // Teachers
  const teacherDefs = [
    { name: "Lakshmi Devi", email: DEMO_ACCOUNTS.teacher.email, employeeId: "T001", phone: "+919876500101" },
    { name: "Ramana Murthy", email: "ramana@abcschool.test", employeeId: "T002", phone: "+919876500102" },
    { name: "Fatima Begum", email: "fatima@abcschool.test", employeeId: "T003", phone: "+919876500103" },
  ];
  const teachers: Array<{ _id: Types.ObjectId; userId: Types.ObjectId; name: string }> = [];
  for (const t of teacherDefs) {
    const u = await SchoolUser.create({
      schoolId,
      name: t.name,
      email: t.email,
      phone: t.phone,
      passwordHash: await hashPassword(DEMO_ACCOUNTS.teacher.password),
      role: "teacher",
    });
    teachers.push(await Teacher.create({ schoolId, userId: u._id, name: t.name, email: t.email, phone: t.phone, employeeId: t.employeeId }));
  }
  const ta = (t: number, c: string, s: string, subject: string | null) => ({
    schoolId,
    academicYearId: year._id,
    teacherId: teachers[t]._id,
    classId: cls(c)._id,
    sectionId: sec(c, s)._id,
    subjectId: subject ? subj(subject)._id : null,
  });
  await TeacherAssignment.insertMany([
    ta(0, "1st Class", "A", null), // Lakshmi: class teacher of 1-A, all subjects
    ta(0, "1st Class", "B", "Telugu"),
    ta(1, "2nd Class", "A", "Mathematics"),
    ta(1, "2nd Class", "B", "Mathematics"),
    ta(2, "2nd Class", "A", "English"),
    ta(2, "2nd Class", "B", "English"),
  ]);
  await Section.updateOne({ _id: sec("1st Class", "A")._id, schoolId }, { classTeacherId: teachers[0]._id });

  // Students + guardians + consent
  let adm = 1001;
  let phoneSeq = 1000;
  const plan: Array<[string, string, number]> = [
    ["1st Class", "A", 14],
    ["1st Class", "B", 10],
    ["1st Class", "C", 6],
    ["2nd Class", "A", 10],
    ["2nd Class", "B", 8],
    ["UKG", "A", 6],
    ["5th Class", "A", 6],
  ];
  let k = 0;
  let siblingPhone: string | null = null;
  const feeStudents: Array<{ id: Types.ObjectId; classIndex: number; k: number }> = [];
  for (const [c, s, count] of plan) {
    for (let i = 0; i < count; i++, k++) {
      const last = LAST[k % LAST.length];
      const student = await Student.create({
        schoolId,
        academicYearId: year._id,
        classId: cls(c)._id,
        sectionId: sec(c, s)._id,
        name: `${FIRST[k % FIRST.length]} ${last}`,
        admissionNo: `ADM${adm++}`,
        rollNo: String(i + 1),
        gender: k % 2 ? "female" : "male",
        dateOfBirth: new Date(2019 - (classes.indexOf(cls(c)) - 3), k % 12, (k % 27) + 1),
        address: "Hyderabad",
      });
      feeStudents.push({ id: student._id, classIndex: classes.indexOf(cls(c)), k });
      // Special numbers exercise the mock provider: ...0000 = invalid, ...9999 = transient failure.
      let phone = `+9198480${String(phoneSeq++).padStart(5, "0")}`;
      if (c === "1st Class" && s === "A" && i === 3) phone = "+919848000000";
      if (c === "1st Class" && s === "A" && i === 7) phone = "+919848099999";
      if (c === "1st Class" && s === "A" && i === 10) siblingPhone = phone;
      if (c === "1st Class" && s === "A" && i === 11 && siblingPhone) phone = siblingPhone; // sibling: same parent number

      const father = await Guardian.create({
        schoolId,
        studentId: student._id,
        name: `${PARENT_M[k % PARENT_M.length]} ${last}`,
        relation: "father",
        phone,
        alternatePhone: i % 4 === 0 ? `+9197010${String(phoneSeq).padStart(5, "0")}` : undefined,
        isPrimary: true,
      });
      const consent = i === 5 ? "pending" : i === 9 ? "withdrawn" : "granted";
      await NotificationPreference.create({
        schoolId,
        guardianId: father._id,
        studentId: student._id,
        consentStatus: consent,
        consentSource: "admission_form",
        consentAt: consent === "granted" ? new Date() : undefined,
        withdrawnAt: consent === "withdrawn" ? new Date() : undefined,
        channels: { sms: true, whatsapp: i % 3 !== 0 },
      });
      if (i % 5 === 1) {
        const mother = await Guardian.create({
          schoolId,
          studentId: student._id,
          name: `${PARENT_F[k % PARENT_F.length]} ${last}`,
          relation: "mother",
          phone: `+9196660${String(phoneSeq++).padStart(5, "0")}`,
        });
        await NotificationPreference.create({
          schoolId,
          guardianId: mother._id,
          studentId: student._id,
          consentStatus: "granted",
          consentSource: "admission_form",
          consentAt: new Date(),
          channels: { sms: false, whatsapp: true },
        });
      }
    }
  }

  // Fees: a realistic mix of fully paid, partly paid and unpaid students,
  // with activities, sibling discounts and one cancelled payment.
  const METHODS = ["upi", "cash", "bank_transfer", "card", "cheque"] as const;
  const payment = (amount: number, date: string, n: number, cancelled = false) => ({
    amount,
    date,
    method: METHODS[n % METHODS.length],
    reference: n % METHODS.length === 1 ? undefined : `REF${70000 + n * 37}`,
    recordedBy: adminUser._id,
    recordedByName: adminUser.name,
    recordedAt: new Date(`${date}T10:30:00+05:30`),
    ...(cancelled ? { cancelledAt: new Date(`${date}T11:00:00+05:30`), cancelledByName: adminUser.name, cancelReason: "Entered twice by mistake" } : {}),
  });
  await StudentFee.insertMany(
    feeStudents.map(({ id, classIndex, k: n }) => {
      const items = [
        { kind: "school" as const, name: "Tuition fee", amount: 18000 + classIndex * 1500 },
        { kind: "school" as const, name: "Books & uniform", amount: 4500 },
        ...(n % 4 === 0 ? [{ kind: "activity" as const, name: "Dance", amount: 3000 }] : []),
        ...(n % 5 === 2 ? [{ kind: "activity" as const, name: "Swimming", amount: 4500 }] : []),
        ...(n % 3 === 1 ? [{ kind: "activity" as const, name: "Transport", amount: 9000 }] : []),
      ];
      const discount = n % 7 === 0 ? 2000 : 0;
      const total = items.reduce((s, i) => s + i.amount, 0) - discount;
      const half = Math.round(total / 2 / 100) * 100;
      const payments =
        n % 5 === 0 ? [payment(half, "2026-06-12", n), payment(total - half, "2026-10-08", n + 1)]
        : n % 5 === 1 ? [payment(half, "2026-06-15", n)]
        : n % 5 === 2 ? [payment(Math.round(total / 4 / 100) * 100, "2026-07-03", n), payment(5000, "2026-11-21", n + 2)]
        : n % 5 === 4 ? [payment(half, "2026-06-20", n), payment(half, "2026-06-20", n, true)]
        : [];
      const paid = payments.filter((p) => !("cancelledAt" in p)).reduce((s, p) => s + p.amount, 0);
      return { schoolId, studentId: id, academicYearId: year._id, items, discount, total, paid, payments };
    }),
  );

  // Daily work history for the last few days + a draft for today.
  const today = todayIn("Asia/Kolkata");
  const dayOffset = (n: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const work = (lines: Array<[string, string]>) =>
    lines.map(([s, description]) => ({ subjectId: subj(s)._id, subjectName: s, workType: "homework", description }));
  const history: Array<{ ago: number; c: string; s: string[]; lines: Array<[string, string]>; by: Types.ObjectId; byName: string }> = [
    { ago: 1, c: "1st Class", s: ["A"], lines: [["Telugu", "Write letters from అ to అః, 2 times"], ["English", "Write A to Z, 2 times"], ["Mathematics", "Complete textbook page 25"], ["Social Studies", "Read lesson 2"]], by: adminUser._id, byName: adminUser.name },
    { ago: 2, c: "1st Class", s: ["A", "B"], lines: [["English", "Learn the poem 'Twinkle Twinkle'"], ["Mathematics", "Write numbers 1 to 50"]], by: adminUser._id, byName: adminUser.name },
    { ago: 3, c: "2nd Class", s: ["A", "B"], lines: [["Mathematics", "Tables 2 to 5, write 3 times"], ["English", "Read lesson 4 aloud"]], by: adminUser._id, byName: adminUser.name },
  ];
  for (const h of history) {
    const a = await DailyAssignment.create({
      schoolId,
      academicYearId: year._id,
      date: dayOffset(h.ago),
      classId: cls(h.c)._id,
      sectionIds: h.s.map((x) => sec(h.c, x)._id),
      subjects: work(h.lines),
      channels: ["sms", "whatsapp"],
      status: "published",
      createdBy: h.by,
      createdByName: h.byName,
      publishedBy: h.by,
      publishedAt: new Date(),
    });
    await queueAssignmentNotifications(a._id, schoolId);
  }
  await DailyAssignment.create({
    schoolId,
    academicYearId: year._id,
    date: today,
    classId: cls("1st Class")._id,
    sectionIds: [sec("1st Class", "A")._id],
    subjects: work([
      ["Telugu", "Write letters from అ to అః, 2 times"],
      ["English", "Write A to Z, 2 times"],
      ["Mathematics", "Complete textbook page 25"],
      ["Social Studies", "Read lesson 2"],
    ]),
    channels: ["sms", "whatsapp"],
    status: "draft",
    createdBy: teachers[0].userId,
    createdByName: teachers[0].name,
  });

  console.log("[seed] Demo data ready. Logins:");
  for (const [role, a] of Object.entries(DEMO_ACCOUNTS)) console.log(`        ${role.padEnd(12)} ${a.email} / ${a.password}`);
}
