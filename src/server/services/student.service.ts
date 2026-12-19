import { z } from "zod";
import { Types } from "mongoose";
import { Guardian, Notification, NotificationPreference, SchoolClass, Section, Student, StudentFee, RELATIONS, STUDENT_STATUSES, CONSENT_STATUSES, CONSENT_SOURCES } from "../models";
import { badRequest, conflict, forbidden, notFound } from "../http/errors";
import { escapeRegex, paged, type Pagination } from "../utils/common";
import { maskPhone, normalizeIndianMobile } from "../utils/phone";
import { audit } from "./audit.service";
import { createFeeAccount, feePlanSchema, getActivityNames } from "./fee.service";
import { getCurrentYear } from "./school.service";
import { assertClassTeacherOf, getTeacherScope } from "./teacher.service";
import type { SchoolAuthContext } from "../http/handler";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeIndianMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: `"${v}" is not a valid 10-digit Indian mobile number` });
      return z.NEVER;
    }
    return n;
  });
const optionalPhone = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const n = normalizeIndianMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: `"${v}" is not a valid 10-digit Indian mobile number` });
      return z.NEVER;
    }
    return n;
  });

export const preferenceSchema = z.object({
  consentStatus: z.enum(CONSENT_STATUSES),
  consentSource: z.enum(CONSENT_SOURCES).optional(),
  channels: z.object({ sms: z.boolean(), whatsapp: z.boolean() }).optional(),
  includeAlternatePhone: z.boolean().optional(),
});

export const guardianSchema = z.object({
  name: z.string().trim().min(2).max(120),
  relation: z.enum(RELATIONS).default("father"),
  phone,
  alternatePhone: optionalPhone,
  email: z.string().trim().toLowerCase().email().optional().or(z.literal("").transform(() => undefined)),
  isPrimary: z.boolean().optional(),
  preference: preferenceSchema.optional(),
});

export const studentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  admissionNo: z.string().trim().min(1).max(30),
  rollNo: z.string().trim().max(10).optional(),
  classId: objectId,
  sectionId: objectId,
  dateOfBirth: z.coerce
    .date()
    .refine((d) => d.getTime() <= Date.now(), "Date of birth cannot be in the future")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  gender: z.enum(["male", "female", "other"]).optional().or(z.literal("").transform(() => undefined)),
  address: z.string().trim().max(300).optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
});

export const createStudentSchema = studentSchema.extend({
  guardians: z.array(guardianSchema).min(1, "Add at least one parent/guardian").max(4),
  fees: feePlanSchema.optional(),
});

export const listStudentsQuery = z.object({
  q: z.string().trim().max(80).optional(),
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
  consent: z.enum(CONSENT_STATUSES).optional(),
});

async function assertClassSection(schoolId: Types.ObjectId, classId: string, sectionId: string) {
  const sec = await Section.findOne({ _id: sectionId, schoolId, classId }).lean();
  if (!sec) throw badRequest("Selected section does not belong to the selected class");
}

async function teacherSectionFilter(auth: SchoolAuthContext): Promise<Types.ObjectId[] | null> {
  if (auth.role !== "teacher") return null;
  const scope = await getTeacherScope(auth);
  return [...new Set(scope.map((s) => s.sectionId))].map((id) => new Types.ObjectId(id));
}

export async function listStudents(auth: SchoolAuthContext, f: z.infer<typeof listStudentsQuery>, p: Pagination) {
  const year = await getCurrentYear(auth.schoolOid);
  const filter: Record<string, unknown> = { schoolId: auth.schoolOid, academicYearId: year._id };
  if (f.classId) filter.classId = new Types.ObjectId(f.classId);
  if (f.sectionId) filter.sectionId = new Types.ObjectId(f.sectionId);
  filter.status = f.status ?? "active";

  const teacherSections = await teacherSectionFilter(auth);
  if (teacherSections) {
    const allowed = f.sectionId ? teacherSections.filter((s) => String(s) === f.sectionId) : teacherSections;
    filter.sectionId = { $in: allowed };
  }

  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), "i");
    const digits = f.q.replace(/\D/g, "");
    const or: Record<string, unknown>[] = [{ name: rx }, { admissionNo: rx }];
    if (digits.length >= 4) {
      const gs = await Guardian.find({ schoolId: auth.schoolOid, phone: new RegExp(escapeRegex(digits)) }).select("studentId").limit(200).lean();
      or.push({ _id: { $in: gs.map((g) => g.studentId) } });
    }
    filter.$or = or;
  }
  if (f.consent) {
    const prefs = await NotificationPreference.find({ schoolId: auth.schoolOid, consentStatus: f.consent }).select("studentId").lean();
    filter._id = { $in: prefs.map((x) => x.studentId) };
  }

  const [students, total] = await Promise.all([
    Student.find(filter).sort({ classId: 1, sectionId: 1, rollNo: 1, name: 1 }).skip(p.skip).limit(p.limit).lean(),
    Student.countDocuments(filter),
  ]);
  const ids = students.map((s) => s._id);
  const [guardians, prefs, classes, sections] = await Promise.all([
    Guardian.find({ schoolId: auth.schoolOid, studentId: { $in: ids } }).sort({ isPrimary: -1, createdAt: 1 }).lean(),
    NotificationPreference.find({ schoolId: auth.schoolOid, studentId: { $in: ids } }).lean(),
    SchoolClass.find({ schoolId: auth.schoolOid }).select("name").lean(),
    Section.find({ schoolId: auth.schoolOid }).select("name").lean(),
  ]);
  const clsName = new Map(classes.map((c) => [String(c._id), c.name]));
  const secName = new Map(sections.map((s) => [String(s._id), s.name]));
  const prefMap = new Map(prefs.map((x) => [String(x.guardianId), x]));
  const mask = auth.role === "teacher";

  return paged(
    students.map((s) => {
      const gs = guardians.filter((g) => String(g.studentId) === String(s._id));
      const primary = gs[0];
      return {
        ...s,
        className: clsName.get(String(s.classId)),
        sectionName: secName.get(String(s.sectionId)),
        guardianCount: gs.length,
        primaryGuardian: primary
          ? {
              name: primary.name,
              relation: primary.relation,
              phone: mask ? maskPhone(primary.phone) : primary.phone,
              consentStatus: prefMap.get(String(primary._id))?.consentStatus ?? "pending",
            }
          : null,
      };
    }),
    total,
    p,
  );
}

export async function getStudent(auth: SchoolAuthContext, id: string) {
  const student = await Student.findOne({ _id: id, schoolId: auth.schoolOid }).lean();
  if (!student) throw notFound("Student");
  const teacherSections = await teacherSectionFilter(auth);
  if (teacherSections && !teacherSections.some((s) => String(s) === String(student.sectionId))) throw forbidden();

  const [guardians, prefs, cls, sec, recent, activities] = await Promise.all([
    Guardian.find({ schoolId: auth.schoolOid, studentId: student._id }).sort({ isPrimary: -1, createdAt: 1 }).lean(),
    NotificationPreference.find({ schoolId: auth.schoolOid, studentId: student._id }).lean(),
    SchoolClass.findOne({ _id: student.classId, schoolId: auth.schoolOid }).select("name").lean(),
    Section.findOne({ _id: student.sectionId, schoolId: auth.schoolOid }).select("name").lean(),
    Notification.find({ schoolId: auth.schoolOid, studentId: student._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("workDate channel recipient status skipReason failureReason createdAt dailyAssignmentId")
      .lean(),
    getActivityNames(auth, student),
  ]);
  const prefMap = new Map(prefs.map((x) => [String(x.guardianId), x]));
  const mask = auth.role === "teacher";
  return {
    ...student,
    className: cls?.name,
    sectionName: sec?.name,
    activities,
    guardians: guardians.map((g) => ({
      ...g,
      phone: mask ? maskPhone(g.phone) : g.phone,
      alternatePhone: mask ? maskPhone(g.alternatePhone) : g.alternatePhone,
      preference: prefMap.get(String(g._id)) ?? null,
    })),
    recentNotifications: recent.map((n) => ({ ...n, recipient: maskPhone(n.recipient) })),
  };
}

async function upsertPreference(
  auth: SchoolAuthContext,
  guardianId: Types.ObjectId,
  studentId: Types.ObjectId,
  pref: z.infer<typeof preferenceSchema> | undefined,
) {
  const p = pref ?? { consentStatus: "pending" as const };
  const now = new Date();
  await NotificationPreference.updateOne(
    { schoolId: auth.schoolOid, guardianId },
    {
      $set: {
        studentId,
        consentStatus: p.consentStatus,
        ...(p.consentSource ? { consentSource: p.consentSource } : {}),
        ...(p.channels ? { channels: p.channels } : {}),
        ...(p.includeAlternatePhone !== undefined ? { includeAlternatePhone: p.includeAlternatePhone } : {}),
        ...(p.consentStatus === "granted" ? { consentAt: now, consentRecordedBy: new Types.ObjectId(auth.userId), withdrawnAt: null } : {}),
        ...(p.consentStatus === "withdrawn" ? { withdrawnAt: now } : {}),
      },
      $setOnInsert: { schoolId: auth.schoolOid, guardianId },
    },
    { upsert: true },
  );
}

export async function createStudent(auth: SchoolAuthContext, input: z.infer<typeof createStudentSchema>, opts: { silent?: boolean } = {}) {
  const year = await getCurrentYear(auth.schoolOid);
  await assertClassSection(auth.schoolOid, input.classId, input.sectionId);
  await assertClassTeacherOf(auth, input.sectionId);
  const { guardians, fees, ...data } = input;
  const student = await Student.create({ ...data, schoolId: auth.schoolOid, academicYearId: year._id });
  try {
    const hasPrimary = guardians.some((g) => g.isPrimary);
    for (const [i, g] of guardians.entries()) {
      const { preference, ...gd } = g;
      const doc = await Guardian.create({ ...gd, isPrimary: hasPrimary ? Boolean(g.isPrimary) : i === 0, schoolId: auth.schoolOid, studentId: student._id });
      await upsertPreference(auth, doc._id, student._id, preference);
    }
    if (fees) await createFeeAccount(auth, student, fees);
  } catch (e) {
    await Promise.all([
      Student.deleteOne({ _id: student._id, schoolId: auth.schoolOid }),
      Guardian.deleteMany({ schoolId: auth.schoolOid, studentId: student._id }),
      NotificationPreference.deleteMany({ schoolId: auth.schoolOid, studentId: student._id }),
    ]);
    throw e;
  }
  if (!opts.silent) audit(auth, "student.create", { entityType: "Student", entityId: student._id, metadata: { name: input.name, admissionNo: input.admissionNo } });
  return student.toObject();
}

export async function updateStudent(auth: SchoolAuthContext, id: string, input: Partial<z.infer<typeof studentSchema>>) {
  const student = await Student.findOne({ _id: id, schoolId: auth.schoolOid });
  if (!student) throw notFound("Student");
  const classId = input.classId ?? String(student.classId);
  const sectionId = input.sectionId ?? String(student.sectionId);
  await assertClassTeacherOf(auth, String(student.sectionId));
  if (input.classId || input.sectionId) {
    await assertClassSection(auth.schoolOid, classId, sectionId);
    await assertClassTeacherOf(auth, sectionId);
  }
  student.set(input);
  await student.save();
  audit(auth, "student.update", { entityType: "Student", entityId: id, metadata: { fields: Object.keys(input) } });
  return student.toObject();
}

export async function deleteStudent(auth: SchoolAuthContext, id: string) {
  const sid = new Types.ObjectId(id);
  if (await StudentFee.exists({ schoolId: auth.schoolOid, studentId: sid, "payments.0": { $exists: true } })) {
    throw conflict("This student has fee payments on record. Change the status to Inactive or Transferred instead");
  }
  const student = await Student.findOneAndDelete({ _id: sid, schoolId: auth.schoolOid }).lean();
  if (!student) throw notFound("Student");
  await Promise.all([
    Guardian.deleteMany({ schoolId: auth.schoolOid, studentId: sid }),
    NotificationPreference.deleteMany({ schoolId: auth.schoolOid, studentId: sid }),
    StudentFee.deleteMany({ schoolId: auth.schoolOid, studentId: sid }),
  ]);
  // Notification history is retained (it holds name snapshots) for audit purposes.
  audit(auth, "student.delete", { entityType: "Student", entityId: id, metadata: { name: student.name, admissionNo: student.admissionNo } });
}

/* ---------------- Guardians ---------------- */

export async function addGuardian(auth: SchoolAuthContext, studentId: string, input: z.infer<typeof guardianSchema>) {
  const student = await Student.findOne({ _id: studentId, schoolId: auth.schoolOid }).select("_id").lean();
  if (!student) throw notFound("Student");
  const count = await Guardian.countDocuments({ schoolId: auth.schoolOid, studentId: student._id });
  if (count >= 4) throw badRequest("A student can have at most 4 guardians");
  const { preference, ...gd } = input;
  if (gd.isPrimary) await Guardian.updateMany({ schoolId: auth.schoolOid, studentId: student._id }, { isPrimary: false });
  const g = await Guardian.create({ ...gd, isPrimary: gd.isPrimary || count === 0, schoolId: auth.schoolOid, studentId: student._id });
  await upsertPreference(auth, g._id, student._id, preference);
  audit(auth, "guardian.create", { entityType: "Guardian", entityId: g._id, metadata: { studentId } });
  return g.toObject();
}

export async function updateGuardian(auth: SchoolAuthContext, id: string, input: Partial<z.infer<typeof guardianSchema>>) {
  const g = await Guardian.findOne({ _id: id, schoolId: auth.schoolOid });
  if (!g) throw notFound("Guardian");
  const { preference, ...gd } = input;
  if (gd.isPrimary) await Guardian.updateMany({ schoolId: auth.schoolOid, studentId: g.studentId, _id: { $ne: g._id } }, { isPrimary: false });
  g.set(gd);
  if (input.alternatePhone === undefined && "alternatePhone" in input) g.set("alternatePhone", undefined);
  await g.save();
  if (preference) await upsertPreference(auth, g._id, g.studentId, preference);
  audit(auth, "guardian.update", { entityType: "Guardian", entityId: id, metadata: { fields: Object.keys(input) } });
  return g.toObject();
}

export async function deleteGuardian(auth: SchoolAuthContext, id: string) {
  const g = await Guardian.findOne({ _id: id, schoolId: auth.schoolOid }).lean();
  if (!g) throw notFound("Guardian");
  const count = await Guardian.countDocuments({ schoolId: auth.schoolOid, studentId: g.studentId });
  if (count <= 1) throw badRequest("A student must have at least one parent/guardian");
  await Guardian.deleteOne({ _id: g._id, schoolId: auth.schoolOid });
  await NotificationPreference.deleteOne({ schoolId: auth.schoolOid, guardianId: g._id });
  if (g.isPrimary) {
    const next = await Guardian.findOne({ schoolId: auth.schoolOid, studentId: g.studentId }).sort({ createdAt: 1 });
    if (next) {
      next.isPrimary = true;
      await next.save();
    }
  }
  audit(auth, "guardian.delete", { entityType: "Guardian", entityId: id });
}

export async function setPreference(auth: SchoolAuthContext, guardianId: string, input: z.infer<typeof preferenceSchema>) {
  const g = await Guardian.findOne({ _id: guardianId, schoolId: auth.schoolOid }).select("studentId").lean();
  if (!g) throw notFound("Guardian");
  await upsertPreference(auth, g._id, g.studentId, input);
  audit(auth, `consent.${input.consentStatus}`, { entityType: "Guardian", entityId: guardianId, metadata: { source: input.consentSource, channels: input.channels } });
  return NotificationPreference.findOne({ schoolId: auth.schoolOid, guardianId: g._id }).lean();
}
